import {
  createAppSessionToken,
  createHostingerSessionToken,
  hostingerBearerToken,
  hostingerSessionCookieName,
  hostingerSessionMaxAge,
  isReservedHostingerAdminEmail,
  isHostingerRuntime,
  revokeHostingerSessionToken,
} from "@/app/chatgpt-auth";
import type { ChatGPTUser } from "@/app/chatgpt-auth";
import {
  AccountAuthError,
  authenticateMemberAccount,
  bootstrapMemberAccount,
  clearLoginFailures,
  loginRateStatus,
  memberAccountExists,
  recordLoginFailure,
  registerMemberAccount,
} from "@/lib/account-auth";
import {
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  accountDisplayName,
  displayNameError,
  namePartError,
} from "@/app/components/accountAccess";
import { readLimitedText } from "@/lib/request-body";
import { allowedMethods, methodNotAllowed } from "@/lib/api-errors";
import { waitPhrase } from "@/lib/wait-phrase";
import { isAdministrationPath } from "@/app/login/destination";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const QA_EMAIL = /^[a-z0-9._%+-]+@(demo\.)?example\.com$/iu;
const LEGACY_QA_MEMBER_EMAIL = "member01@demo.example.com";
const MAX_BODY_BYTES = 8_192;
const UNKNOWN_CLIENT = "unknown-client";

type AuthBody = {
  action?: unknown;
  email?: unknown;
  password?: unknown;
  displayName?: unknown;
  /** The two parts of the name the landing card asks for, when it is sent without script. */
  firstName?: unknown;
  lastName?: unknown;
  mode?: unknown;
  returnTo?: unknown;
  /** "card" when the landing card sent the form, so a refusal returns to the card. */
  origin?: unknown;
} | null;

// Sign-in, registration and sign-out are all writes; nothing here is read.
const refuseMethod = methodNotAllowed(["POST"], "për hyrjen, regjistrimin dhe daljen");
export const GET = refuseMethod;
export const PUT = refuseMethod;
export const PATCH = refuseMethod;
export const DELETE = refuseMethod;
export const OPTIONS = allowedMethods(["POST"]);

export async function POST(request: NextRequest) {
  if (!isHostingerRuntime()) {
    return NextResponse.json(
      { error: "Hyrja me fjalëkalim nuk është aktive në këtë mjedis." },
      { status: 404 },
    );
  }

  // Signing in, registering and signing out all change the visitor's session,
  // so each must come from this site's own pages. A cross-site form cannot send
  // JSON, and a cross-site script cannot pass the origin check. The member app
  // is the one other client: it is not a browser, so it carries no session a
  // page could ride on, and it gets its session back as a token, never a cookie.
  const app = memberAppRequest(request);
  if (!app && !sameOriginRequest(request)) {
    return NextResponse.json(
      { error: "Kërkesa nuk u pranua sepse nuk erdhi nga kjo faqe." },
      { status: 403 },
    );
  }
  const kind = bodyKind(request);
  if (!kind) {
    return NextResponse.json(
      { error: "Kërkesa duhet të dërgohet si JSON ose si formular.", code: "unsupported_media_type" },
      { status: 415 },
    );
  }
  // The limit counts the bytes as they arrive: a chunked upload announces no
  // length, and nothing larger than a sign-in form is ever read or parsed.
  const read = await readLimitedText(request, MAX_BODY_BYTES);
  if ("tooLarge" in read) {
    return NextResponse.json(
      { error: "Kërkesa është shumë e madhe për një formular hyrjeje.", code: "payload_too_large" },
      { status: 413 },
    );
  }

  // Pages send JSON from script. A browser without script sends the same form
  // fields as a plain form post and gets a redirect instead of JSON.
  if (kind === "json") {
    const body = jsonBody(read.text);
    if (!body)
      return NextResponse.json(
        { error: "Kërkesa nuk përmban të dhëna të vlefshme.", code: "invalid_json" },
        { status: 400 },
      );
    return answer(request, body, app);
  }
  if (app)
    return NextResponse.json(
      { error: "Aplikacioni i dërgon të dhënat si JSON.", code: "unsupported_media_type" },
      { status: 415 },
    );
  const body = formBody(read.text);
  return browserRedirect(await answer(request, body), body);
}

/** The fields of a JSON request; anything other than one object is refused. */
function jsonBody(text: string): AuthBody {
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as AuthBody) : null;
  } catch {
    return null;
  }
}

/** The code of a refusal for an answer left empty, as opposed to one filled in against its rule. */
const EMPTY_FIELD = "field_empty";

/**
 * A refusal that belongs to one field. An answer left empty also carries a fixed code, so a
 * page sent without script can say "fill it in" instead of repeating the rule of the field.
 */
function fieldRefusal(error: string, field: string, empty: boolean) {
  return empty ? { error, field, code: EMPTY_FIELD } : { error, field };
}

// Each refusal names what is wrong with the field it belongs to: an answer
// that is filled in but too long is told its limit, not to fill it in.
function credentialFieldProblem(email: string, password: string) {
  if (!email && !password) return fieldRefusal("Plotëso emailin dhe fjalëkalimin.", "email", true);
  if (!email) return fieldRefusal("Shkruaj emailin.", "email", true);
  if (email.length > EMAIL_MAX_LENGTH)
    return fieldRefusal(`Emaili mund të ketë më së shumti ${EMAIL_MAX_LENGTH} shenja.`, "email", false);
  if (!password) return fieldRefusal("Shkruaj fjalëkalimin.", "password", true);
  if (password.length > PASSWORD_MAX_LENGTH)
    return fieldRefusal(
      `Fjalëkalimi mund të ketë më së shumti ${PASSWORD_MAX_LENGTH} shenja.`,
      "password",
      false,
    );
  return null;
}

async function answer(request: NextRequest, body: AuthBody, app = false): Promise<NextResponse> {
  const action = body?.action === "register" ? "register" : body?.action === "logout" ? "logout" : "login";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const displayName = typeof body?.displayName === "string" ? accountDisplayName(body.displayName) : "";
  const mode = body?.mode === "admin" ? "admin" : "member";
  const returnTo = safeReturnTo(typeof body?.returnTo === "string" ? body.returnTo : "/login");

  const clientMarker = requestClientMarker(request);

  if (action === "logout") {
    const token = app
      ? hostingerBearerToken(request.headers.get("authorization"))
      : request.cookies.get(hostingerSessionCookieName())?.value;
    if (token) await revokeHostingerSessionToken(token);
    const response = NextResponse.json({ redirectTo: returnTo });
    if (!app) expireSessionCookies(response);
    return response;
  }

  // The staff console works in the browser only, where a session lasts a working day.
  if (app && mode === "admin")
    return NextResponse.json(
      {
        error: "Llogaritë e ekipit hyjnë në konsolën e administratës nga shfletuesi, jo nga aplikacioni.",
        code: "staff_in_browser",
      },
      { status: 403 },
    );

  // The name comes first on both registration forms, so it is answered first. It follows the rule
  // of every person's name in the platform, so the account and the application agree.
  if (action === "register" && mode === "member") {
    const nameProblem = namePartsProblem(body) ?? displayNameProblem(displayName);
    if (nameProblem) return NextResponse.json(nameProblem, { status: 422 });
  }

  const fieldProblem = credentialFieldProblem(email, password);
  if (fieldProblem) return NextResponse.json(fieldProblem, { status: 422 });

  if (action === "register") {
    if (mode === "admin")
      return NextResponse.json(
        { error: "Llogaritë administrative caktohen vetëm nga serveri." },
        { status: 403 },
      );
    if (!QA_EMAIL.test(email))
      return NextResponse.json(
        { error: "Llogaritë e testimit përdorin vetëm adresa që mbarojnë me @example.com.", field: "email" },
        { status: 422 },
      );
    if (isReservedHostingerAdminEmail(email))
      return NextResponse.json(
        { error: "Kjo adresë është e rezervuar për administratën.", field: "email" },
        { status: 403 },
      );
    if (!strongPassword(password))
      return NextResponse.json(
        {
          error:
            "Fjalëkalimi duhet të ketë së paku 12 shenja, një shkronjë të madhe, një të vogël, një shifër dhe një simbol.",
          field: "password",
        },
        { status: 422 },
      );
    try {
      const account = await registerMemberAccount({
        email,
        displayName,
        password,
        clientMarker,
      });
      await clearLoginFailures(email, clientMarker);
      return sessionResponse(
        {
          userId: account.id,
          displayName: account.displayName,
          email: account.email,
          fullName: account.displayName,
          authMethod: "hostinger-member",
        },
        returnTo === "/login" ? "/apliko" : returnTo,
        app,
      );
    } catch (error) {
      if (error instanceof AccountAuthError) {
        const status =
          error.code === "account_exists"
            ? 409
            : error.code === "registration_rate_limited"
              ? 429
              : error.code === "registration_capacity"
                ? 503
                : 422;
        return NextResponse.json(
          // An address that already has an account is the answer of the email field.
          { error: error.message, ...(status === 409 ? { field: "email" } : {}) },
          {
            status,
            headers: error.retryAfterSeconds ? { "retry-after": String(error.retryAfterSeconds) } : undefined,
          },
        );
      }
      throw error;
    }
  }

  const rate = await loginRateStatus(email, clientMarker);
  if (rate.blocked) {
    return NextResponse.json(
      { error: `Shumë tentime hyrjeje. Provo përsëri ${waitPhrase(rate.retryAfterSeconds)}.` },
      { status: 429, headers: { "retry-after": String(rate.retryAfterSeconds) } },
    );
  }

  const adminEmail = (process.env.VV_QA_ADMIN_EMAIL || "").trim().toLowerCase();
  if (mode === "admin") {
    const expectedPassword = process.env.VV_QA_ADMIN_PASSWORD;
    // Both secrets are always compared so the answer takes the same time
    // whichever part is wrong.
    const [emailMatches, passwordMatches] = await Promise.all([
      equalSecret(email, adminEmail),
      equalSecret(password, expectedPassword || ""),
    ]);
    if (!adminEmail || !expectedPassword || !emailMatches || !passwordMatches) {
      await recordLoginFailure(email, clientMarker);
      // The same sentence for every refusal on this tab, so it says nothing about which accounts exist.
      return NextResponse.json(
        {
          error:
            "Emaili ose fjalëkalimi nuk është i saktë për administratën. Llogaritë e anëtarëve hyjnë te skeda “Hyr si anëtar”.",
        },
        { status: 401 },
      );
    }
    await clearLoginFailures(email, clientMarker);
    return sessionResponse(
      {
        userId: "hostinger-admin",
        displayName: "Administratori",
        email,
        fullName: "Administratori",
        authMethod: "hostinger-admin",
      },
      // The administration opens at its own address, with the section a link asked for (/admin#audit).
      isAdministrationPath(returnTo) ? returnTo : "/admin",
    );
  }

  let account: Awaited<ReturnType<typeof authenticateMemberAccount>> = null;
  try {
    account = await authenticateMemberAccount(email, password);
  } catch (error) {
    if (error instanceof AccountAuthError)
      return NextResponse.json({ error: error.message }, { status: 423 });
    throw error;
  }

  if (!account && email === LEGACY_QA_MEMBER_EMAIL && !(await memberAccountExists(email))) {
    const bootstrapPassword = process.env.VV_QA_MEMBER_PASSWORD;
    if (bootstrapPassword && (await equalSecret(password, bootstrapPassword))) {
      account = await bootstrapMemberAccount({ email, displayName: "Anëtari QA", password });
    }
  }

  if (!account) {
    await recordLoginFailure(email, clientMarker);
    return NextResponse.json({ error: "Emaili ose fjalëkalimi nuk është i saktë." }, { status: 401 });
  }
  await clearLoginFailures(email, clientMarker);
  return sessionResponse(
    {
      userId: account.id,
      displayName: account.displayName,
      email: account.email,
      fullName: account.displayName,
      authMethod: "hostinger-member",
    },
    returnTo === "/login" ? "/portal" : returnTo,
    app,
  );
}

async function sessionResponse(user: ChatGPTUser, redirectTo: string, app = false) {
  if (app) {
    // The app keeps the token in the phone's secure storage; no cookie is set.
    const session = await createAppSessionToken(user);
    return NextResponse.json(
      {
        token: session.token,
        expiresAt: session.expiresAt,
        userId: user.userId,
        displayName: user.displayName,
        email: user.email,
      },
      // The answer holds a credential: no cache along the way may keep it.
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  const token = await createHostingerSessionToken(user);
  const response = NextResponse.json({ redirectTo, userId: user.userId });
  response.cookies.set(hostingerSessionCookieName(), token, {
    httpOnly: true,
    maxAge: hostingerSessionMaxAge(),
    path: "/",
    sameSite: "strict",
    secure: true,
  });
  return response;
}

function expireSessionCookies(response: NextResponse) {
  for (const name of [hostingerSessionCookieName(), "vv_hostinger_session"]) {
    response.cookies.set(name, "", {
      expires: new Date(0),
      httpOnly: true,
      path: "/",
      sameSite: "strict",
      secure: true,
    });
  }
}

// Requires positive proof that the request was made by one of this site's own
// pages: the browser's Sec-Fetch-Site verdict, or an Origin naming this site.
function sameOriginRequest(request: NextRequest) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite) return fetchSite === "same-origin";
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    // TLS ends at the hosting proxy, so the host identifies the site.
    if (parsed.host === request.headers.get("host")) return true;
    if (parsed.origin === request.nextUrl.origin) return true;
    const publicUrl = process.env.PUBLIC_APP_URL;
    return Boolean(publicUrl) && parsed.origin === new URL(publicUrl || "").origin;
  } catch {
    return false;
  }
}

/** The header the member app sends with every request. */
export const MEMBER_APP_HEADER = "x-anetari-client";

/**
 * The member app names itself with its own header, which a page of another site
 * cannot send without this site's consent, never given here. It is not a
 * browser, so it sends neither Sec-Fetch-Site nor Origin; a request carrying
 * either comes from a browser and takes the browser's checks instead.
 */
function memberAppRequest(request: NextRequest) {
  return (
    request.headers.get(MEMBER_APP_HEADER) === "app" &&
    !request.headers.has("sec-fetch-site") &&
    !request.headers.has("origin")
  );
}

function bodyKind(request: NextRequest): "json" | "form" | null {
  const mediaType = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (mediaType === "application/json") return "json";
  if (mediaType === "application/x-www-form-urlencoded") return "form";
  return null;
}

/** The fields of a plain form post. The landing card asks for first and last name separately. */
function formBody(text: string): AuthBody {
  if (!text) return null;
  const fields = new URLSearchParams(text);
  const field = (name: string) => fields.get(name) ?? undefined;
  const parts = field("displayName") === undefined && (fields.has("firstName") || fields.has("lastName"));
  const fullName = [field("firstName"), field("lastName")]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
  return {
    action: field("action"),
    email: field("email"),
    password: field("password"),
    displayName: field("displayName") ?? (fullName || undefined),
    ...(parts ? { firstName: field("firstName") ?? "", lastName: field("lastName") ?? "" } : {}),
    mode: field("mode"),
    returnTo: field("returnTo"),
    origin: field("origin"),
  };
}

/** A name sent in two parts is checked part by part, so the refusal names the part to correct. */
function namePartsProblem(body: AuthBody) {
  if (typeof body?.firstName !== "string" && typeof body?.lastName !== "string") return null;
  const firstName = typeof body?.firstName === "string" ? body.firstName : "";
  const lastName = typeof body?.lastName === "string" ? body.lastName : "";
  const firstProblem = namePartError(firstName, "Emri");
  if (firstProblem) return fieldRefusal(firstProblem, "firstName", !accountDisplayName(firstName));
  const lastProblem = namePartError(lastName, "Mbiemri");
  if (lastProblem) return fieldRefusal(lastProblem, "lastName", !accountDisplayName(lastName));
  if (accountDisplayName(`${firstName} ${lastName}`).length > NAME_MAX_LENGTH)
    return {
      error: `Emri dhe mbiemri së bashku mund të kenë më së shumti ${NAME_MAX_LENGTH} shenja.`,
      field: "lastName",
    };
  return null;
}

/** The name of the account, refused with the field it belongs to. */
function displayNameProblem(displayName: string) {
  const error = displayNameError(displayName);
  return error ? fieldRefusal(error, "displayName", !accountDisplayName(displayName)) : null;
}

/** The fields a refusal may name in the address of the page that explains it. */
const ADDRESSED_FIELDS = new Set(["displayName", "firstName", "lastName", "email", "password"]);

/** The kind of refusal, named in the address of the sign-in page that explains it. */
const PROBLEM_BY_STATUS: Record<number, string> = {
  401: "credentials",
  403: "refused",
  409: "exists",
  422: "invalid",
  423: "locked",
  429: "limited",
  503: "busy",
};

/**
 * Turns the JSON answer into what a browser without script can follow: the
 * page to open next, with the session cookie, or the form again with the kind
 * of refusal (an empty answer is "empty", one against the rule "invalid") and,
 * when it belongs to one answer, the name of that field. A
 * registration from the landing card returns to the card; every other form to
 * the sign-in page. Nothing the visitor typed is put in the address.
 */
async function browserRedirect(response: NextResponse, body: AuthBody): Promise<NextResponse> {
  let location: string;
  const payload = (await response
    .clone()
    .json()
    .catch(() => null)) as { redirectTo?: unknown; field?: unknown; code?: unknown } | null;
  if (response.ok) {
    location = safeReturnTo(typeof payload?.redirectTo === "string" ? payload.redirectTo : "/login");
  } else {
    const register = body?.action === "register";
    const mode = register ? "register" : body?.mode === "admin" ? "admin" : "login";
    const card = register && body?.origin === "card";
    const query = new URLSearchParams(card ? {} : { mode });
    // An answer left empty is told apart from one that breaks the rule of its field, by a fixed word.
    const empty = response.status === 422 && payload?.code === EMPTY_FIELD;
    query.set("problem", empty ? "empty" : (PROBLEM_BY_STATUS[response.status] ?? "failed"));
    // Only the name of a field, from the fixed set, ever reaches the address.
    if (typeof payload?.field === "string" && ADDRESSED_FIELDS.has(payload.field))
      query.set("field", payload.field);
    const returnTo = safeReturnTo(typeof body?.returnTo === "string" ? body.returnTo : "/login");
    if (returnTo !== "/login" && !card) query.set("return_to", returnTo);
    const wait = Number(response.headers.get("retry-after"));
    if (wait > 0) query.set("wait", String(Math.max(1, Math.ceil(wait / 60))));
    location = card ? `/?${query}#fillo` : `/login?${query}`;
  }
  const redirect = new NextResponse(null, { status: 303, headers: { location } });
  for (const cookie of response.headers.getSetCookie()) redirect.headers.append("set-cookie", cookie);
  return redirect;
}

// The visitor's address is only believed when hostinger-entry.mjs vouches for
// it with the token it minted for this process. Forwarding headers sent by the
// visitor (X-Forwarded-For, X-Real-IP, CF-Connecting-IP) are never read here.
function requestClientMarker(request: NextRequest) {
  const token = process.env.VV_CLIENT_ADDRESS_TOKEN;
  const vouched = request.headers.get("x-vv-client-address");
  if (!token || !vouched || !vouched.startsWith(`${token}:`)) return UNKNOWN_CLIENT;
  return vouched.slice(token.length + 1).trim() || UNKNOWN_CLIENT;
}

function strongPassword(password: string) {
  return (
    password.length >= 12 &&
    /[a-z]/u.test(password) &&
    /[A-Z]/u.test(password) &&
    /\d/u.test(password) &&
    /[^A-Za-z0-9]/u.test(password)
  );
}

function safeReturnTo(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/login";
  try {
    const parsed = new URL(value, "https://app.local");
    if (parsed.origin !== "https://app.local") return "/login";
    // Dot segments can collapse into a leading "//", which a browser reads as
    // another host.
    if (parsed.pathname.startsWith("//")) return "/login";
    if (parsed.pathname === "/hostinger-login" || parsed.pathname === "/api/hostinger-auth") return "/login";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/login";
  }
}

async function equalSecret(actual: string, expected: string): Promise<boolean> {
  const [actualHash, expectedHash] = await Promise.all([sha256Bytes(actual), sha256Bytes(expected)]);
  let difference = actualHash.length ^ expectedHash.length;
  for (let index = 0; index < Math.max(actualHash.length, expectedHash.length); index += 1) {
    difference |= (actualHash[index] ?? 0) ^ (expectedHash[index] ?? 0);
  }
  return difference === 0;
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}
