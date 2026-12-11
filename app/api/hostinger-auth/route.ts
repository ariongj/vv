import {
  createHostingerSessionToken,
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
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const QA_EMAIL = /^[a-z0-9._%+-]+@(demo\.)?example\.com$/iu;
const DISPLAY_NAME = /^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]{1,79}$/u;
const LEGACY_QA_MEMBER_EMAIL = "member01@demo.example.com";

export async function GET(request: NextRequest) {
  void request;
  return NextResponse.json(
    { error: "Përdor kërkesë POST për të dalë nga llogaria." },
    { status: 405, headers: { allow: "POST" } },
  );
}

export async function POST(request: NextRequest) {
  if (!isHostingerRuntime()) {
    return NextResponse.json({ error: "Unavailable" }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as {
    action?: unknown;
    email?: unknown;
    password?: unknown;
    displayName?: unknown;
    mode?: unknown;
    returnTo?: unknown;
  } | null;
  const action = body?.action === "register" ? "register" : body?.action === "logout" ? "logout" : "login";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const displayName = typeof body?.displayName === "string" ? body.displayName.trim() : "";
  const mode = body?.mode === "admin" ? "admin" : "member";
  const returnTo = safeReturnTo(typeof body?.returnTo === "string" ? body.returnTo : "/login");

  if (action === "logout") {
    if (!sameOriginRequest(request)) {
      return NextResponse.json({ error: "Kërkesa për dalje nuk u pranua." }, { status: 403 });
    }
    const token = request.cookies.get(hostingerSessionCookieName())?.value;
    if (token) await revokeHostingerSessionToken(token);
    const response = NextResponse.json({ redirectTo: returnTo });
    expireSessionCookies(response);
    return response;
  }

  if (!email || email.length > 254 || !password || password.length > 128) {
    return NextResponse.json({ error: "Plotëso emailin dhe fjalëkalimin." }, { status: 422 });
  }

  if (action === "register") {
    if (mode === "admin")
      return NextResponse.json(
        { error: "Llogaritë administrative caktohen vetëm nga serveri." },
        { status: 403 },
      );
    if (!QA_EMAIL.test(email))
      return NextResponse.json(
        { error: "Për QA përdor një adresë që mbaron me @example.com ose @demo.example.com." },
        { status: 422 },
      );
    if (isReservedHostingerAdminEmail(email))
      return NextResponse.json({ error: "Kjo adresë është e rezervuar për administratën." }, { status: 403 });
    if (!DISPLAY_NAME.test(displayName))
      return NextResponse.json({ error: "Shkruaj emrin e testuesit me 2–80 karaktere." }, { status: 422 });
    if (!strongPassword(password))
      return NextResponse.json(
        {
          error:
            "Fjalëkalimi duhet të ketë të paktën 12 karaktere, shkronjë të madhe, shkronjë të vogël, numër dhe simbol.",
        },
        { status: 422 },
      );
    try {
      const account = await registerMemberAccount({
        email,
        displayName,
        password,
        clientMarker: registrationClientMarker(request),
      });
      await clearLoginFailures(email);
      return sessionResponse(
        {
          userId: account.id,
          displayName: account.displayName,
          email: account.email,
          fullName: account.displayName,
          authMethod: "hostinger-member",
        },
        returnTo === "/login" ? "/apliko" : returnTo,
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
          { error: error.message },
          { status, headers: status === 429 ? { "retry-after": "3600" } : undefined },
        );
      }
      throw error;
    }
  }

  const rate = await loginRateStatus(email);
  if (rate.blocked) {
    return NextResponse.json(
      { error: "Shumë tentime hyrjeje. Provo përsëri pas pak minutash." },
      { status: 429, headers: { "retry-after": String(rate.retryAfterSeconds) } },
    );
  }

  const adminEmail = (process.env.VV_QA_ADMIN_EMAIL || "").trim().toLowerCase();
  if (mode === "admin") {
    const expectedPassword = process.env.VV_QA_ADMIN_PASSWORD;
    if (
      !adminEmail ||
      email !== adminEmail ||
      !expectedPassword ||
      !(await equalSecret(password, expectedPassword))
    ) {
      await recordLoginFailure(email);
      return NextResponse.json({ error: "Emaili ose fjalëkalimi nuk është i saktë." }, { status: 401 });
    }
    await clearLoginFailures(email);
    return sessionResponse(
      {
        userId: "hostinger-admin",
        displayName: "Administratori",
        email,
        fullName: "Administratori",
        authMethod: "hostinger-admin",
      },
      "/admin",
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
    await recordLoginFailure(email);
    return NextResponse.json({ error: "Emaili ose fjalëkalimi nuk është i saktë." }, { status: 401 });
  }
  await clearLoginFailures(email);
  return sessionResponse(
    {
      userId: account.id,
      displayName: account.displayName,
      email: account.email,
      fullName: account.displayName,
      authMethod: "hostinger-member",
    },
    returnTo === "/login" ? "/portal" : returnTo,
  );
}

async function sessionResponse(user: ChatGPTUser, redirectTo: string) {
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

function sameOriginRequest(request: NextRequest) {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  const expectedOrigin = process.env.PUBLIC_APP_URL
    ? new URL(process.env.PUBLIC_APP_URL).origin
    : request.nextUrl.origin;
  return origin === expectedOrigin && (!fetchSite || fetchSite === "same-origin");
}

function registrationClientMarker(request: NextRequest) {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown-client"
  );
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
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/login";
  try {
    const parsed = new URL(value, "https://app.local");
    if (parsed.origin !== "https://app.local") return "/login";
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
