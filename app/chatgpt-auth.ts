import { env } from "cloudflare:workers";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { authSessionIsActive, createAuthSession, revokeAuthSession } from "@/lib/account-auth";
import { adminSessionPrefix } from "@/lib/admin-credential";
import { DEMO_CENTERS } from "@/lib/organization";

export type AuthMethod = "sites" | "local-qa" | "hostinger-member" | "hostinger-admin";

export type ChatGPTUser = {
  userId: string;
  displayName: string;
  email: string;
  fullName: string | null;
  authMethod: AuthMethod;
  sessionId?: string;
};

export type AdminRole = "coordinator" | "finance" | "privacy" | "auditor";

export type AdminAccess = {
  roles: AdminRole[];
  centerIds: string[];
};

const ADMIN_ROLES: AdminRole[] = ["coordinator", "finance", "privacy", "auditor"];

const USER_ID_HEADER = "oai-authenticated-user-id";
const USER_EMAIL_HEADER = "oai-authenticated-user-email";
const USER_FULL_NAME_HEADER = "oai-authenticated-user-full-name";
const USER_FULL_NAME_ENCODING_HEADER = "oai-authenticated-user-full-name-encoding";
const PERCENT_ENCODED_UTF8 = "percent-encoded-utf-8";
const SIGN_IN_PATH = "/signin-with-chatgpt";
const SIGN_OUT_PATH = "/signout-with-chatgpt";
const CALLBACK_PATH = "/callback";
const HOSTINGER_LOGIN_PATH = "/login";
const HOSTINGER_SESSION_COOKIE = "__Host-vv_session";
const HOSTINGER_SESSION_SECONDS = 60 * 60 * 12;
/**
 * The member app keeps its session in the phone's secure storage and sends it as a bearer token. A phone is
 * personal and has its own lock, so the app stays signed in longer than a browser tab; signing out ends the
 * session on the server at once.
 */
const APP_SESSION_SECONDS = 60 * 60 * 24 * 30;
/** A session token is two base64url parts joined by a dot; anything else is not read. */
const SESSION_TOKEN_SHAPE = /^[A-Za-z0-9_-]{16,4000}\.[A-Za-z0-9_-]{16,200}$/;

type HostingerSessionPayload = ChatGPTUser & {
  expiresAt: number;
  sessionId: string;
  credentialVersion?: string;
};

export async function getChatGPTUser(): Promise<ChatGPTUser | null> {
  if (isHostingerRuntime()) {
    // The member app sends its session as a bearer token. A browser cannot attach one to another site's
    // request without that site's consent, which this one never gives, so it rides on no visitor's session.
    const bearer = hostingerBearerToken((await headers()).get("authorization"));
    if (bearer) return verifyHostingerSessionToken(bearer);
    const cookieStore = await cookies();
    const token = cookieStore.get(HOSTINGER_SESSION_COOKIE)?.value;
    return token ? verifyHostingerSessionToken(token) : null;
  }

  const requestHeaders = await headers();
  const userId = requestHeaders.get(USER_ID_HEADER);
  const email = requestHeaders.get(USER_EMAIL_HEADER);
  if (!userId || !email) {
    if (process.env.NODE_ENV !== "production") {
      return {
        userId: "local-qa-owner",
        displayName: "QA Owner",
        email: "admin@demo.example.com",
        fullName: "QA Owner",
        authMethod: "local-qa",
      };
    }
    return null;
  }

  const encodedFullName = requestHeaders.get(USER_FULL_NAME_HEADER);
  const fullName =
    encodedFullName && requestHeaders.get(USER_FULL_NAME_ENCODING_HEADER) === PERCENT_ENCODED_UTF8
      ? safeDecodeURIComponent(encodedFullName)
      : null;

  return {
    userId,
    displayName: fullName ?? email,
    email,
    fullName,
    authMethod: "sites",
  };
}

export function isAdminUser(user: ChatGPTUser): boolean {
  return getAdminAccess(user).roles.length > 0;
}

export function getAdminAccess(user: ChatGPTUser): AdminAccess {
  if (process.env.NODE_ENV !== "production" && user.email === "admin@demo.example.com") {
    return { roles: [...ADMIN_ROLES], centerIds: ["center-prishtina"] };
  }

  const hostingerRuntime = isHostingerRuntime();
  const assignmentPrincipalAllowed =
    !hostingerRuntime || (user.userId === "hostinger-admin" && user.authMethod === "hostinger-admin");
  const assignments = configuredAssignments();
  if (assignmentPrincipalAllowed && assignments !== undefined) {
    // Invalid assignments fail closed.
    if (assignments === null) return { roles: [], centerIds: [] };
    return assignmentAccess(assignments[user.email.toLowerCase()]);
  }

  // Hostinger's protected QA login has one server-owned administrator identity.
  // Backward-compatible national QA administrator only when no assignment map
  // exists. An explicit but invalid/missing assignment must never reach here.
  const hostingerAdminEmail = (process.env.VV_QA_ADMIN_EMAIL || "").trim().toLowerCase();
  if (
    hostingerRuntime &&
    user.userId === "hostinger-admin" &&
    user.authMethod === "hostinger-admin" &&
    hostingerAdminEmail &&
    user.email.toLowerCase() === hostingerAdminEmail
  ) {
    return { roles: [...ADMIN_ROLES], centerIds: ["*"] };
  }

  return { roles: [], centerIds: [] };
}

/**
 * Whether a staff member other than this person holds the role for the Center
 * (or for the whole country when no Center is named). A two-person rule, such
 * as an auditor other than the poll's author releasing its results, can only
 * be offered when the answer is yes. The Node runtime signs in one
 * administrator principal, so there the answer is always no.
 */
export function anotherStaffMemberHolds(user: ChatGPTUser, role: AdminRole, centerId: string | null) {
  if (isHostingerRuntime()) return false;
  const assignments = configuredAssignments();
  if (!assignments) return false;
  const ownEmail = user.email.toLowerCase();
  return Object.entries(assignments).some(([email, raw]) => {
    if (email.toLowerCase() === ownEmail) return false;
    const access = assignmentAccess(raw);
    if (!access.roles.includes(role)) return false;
    const national = !access.centerIds.length || access.centerIds.includes("*");
    return national || (centerId !== null && access.centerIds.includes(centerId));
  });
}

/**
 * The parsed QA_ADMIN_ROLE_ASSIGNMENTS map: undefined when none is configured,
 * null when what is configured cannot be read.
 */
function configuredAssignments(): Record<string, unknown> | null | undefined {
  const configured = isHostingerRuntime()
    ? process.env.QA_ADMIN_ROLE_ASSIGNMENTS
    : (env as unknown as Record<string, unknown>).QA_ADMIN_ROLE_ASSIGNMENTS;
  if (configured === undefined || configured === null || configured === "") return undefined;
  if (typeof configured !== "string") return null;
  try {
    const assignments = JSON.parse(configured) as unknown;
    return assignments && typeof assignments === "object" && !Array.isArray(assignments)
      ? (assignments as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * One person's assignment. When centerIds names Centers, every role of the
 * assignment is limited to them; "*" or no centerIds (allowed only without the
 * coordinator role) means the whole country. Anything malformed grants nothing.
 */
function assignmentAccess(raw: unknown): AdminAccess {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { roles: [], centerIds: [] };
  const record = raw as { roles?: unknown; centerIds?: unknown };
  if (
    !Array.isArray(record.roles) ||
    !record.roles.length ||
    record.roles.some((role) => !ADMIN_ROLES.includes(role as AdminRole))
  )
    return { roles: [], centerIds: [] };
  const rawCenters =
    record.centerIds === undefined && !record.roles.includes("coordinator") ? [] : record.centerIds;
  if (
    !Array.isArray(rawCenters) ||
    rawCenters.some(
      (center) =>
        typeof center !== "string" || (center !== "*" && !DEMO_CENTERS.some((item) => item.id === center)),
    )
  )
    return { roles: [], centerIds: [] };
  const centerIds = [...new Set(rawCenters as string[])];
  // A wildcard is an intentional national assignment, never a fallback
  // for an invalid local unit or a mixed national/local declaration.
  if (centerIds.includes("*") && centerIds.length !== 1) return { roles: [], centerIds: [] };
  const roles = [...new Set(record.roles as AdminRole[])];
  if (roles.includes("coordinator") && !centerIds.length) return { roles: [], centerIds: [] };
  return { roles, centerIds };
}

export async function requireChatGPTUser(returnTo: string): Promise<ChatGPTUser> {
  const user = await getChatGPTUser();
  if (user) return user;

  redirect(chatGPTSignInPath(returnTo));
}

export function chatGPTSignInPath(returnTo: string): string {
  const safeReturnTo = safeRelativeReturnPath(returnTo);
  if (isHostingerRuntime()) {
    const mode = safeReturnTo.startsWith("/apliko")
      ? "register"
      : safeReturnTo.startsWith("/admin")
        ? "admin"
        : "login";
    return `${HOSTINGER_LOGIN_PATH}?mode=${mode}&return_to=${encodeURIComponent(safeReturnTo)}`;
  }
  return `${SIGN_IN_PATH}?return_to=${encodeURIComponent(safeReturnTo)}`;
}

export function chatGPTSignOutPath(returnTo = "/"): string {
  const safeReturnTo = safeRelativeReturnPath(returnTo);
  if (isHostingerRuntime()) {
    // A page, so the link also works without script; see app/dil/page.tsx.
    return `/dil?return_to=${encodeURIComponent(safeReturnTo)}`;
  }
  return `${SIGN_OUT_PATH}?return_to=${encodeURIComponent(safeReturnTo)}`;
}

export function isHostingerRuntime(): boolean {
  return process.env.VV_HOSTINGER_RUNTIME === "1";
}

export function hostingerSessionCookieName(): string {
  return HOSTINGER_SESSION_COOKIE;
}

export function hostingerSessionMaxAge(): number {
  return HOSTINGER_SESSION_SECONDS;
}

export function isReservedHostingerAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  const hostingerAdminEmail = (process.env.VV_QA_ADMIN_EMAIL || "").trim().toLowerCase();
  if (hostingerAdminEmail && normalized === hostingerAdminEmail) return true;
  const configuredAssignments = process.env.QA_ADMIN_ROLE_ASSIGNMENTS;
  if (!configuredAssignments?.trim()) return false;
  try {
    const assignments = JSON.parse(configuredAssignments) as Record<string, unknown>;
    return Object.keys(assignments).some((key) => key.trim().toLowerCase() === normalized);
  } catch {
    return false;
  }
}

/** The token of an `Authorization: Bearer …` header, or null when the header is absent or malformed. */
export function hostingerBearerToken(header: string | null | undefined): string | null {
  const match = /^Bearer (\S+)$/i.exec((header ?? "").trim());
  return match && SESSION_TOKEN_SHAPE.test(match[1]) ? match[1] : null;
}

/** A browser session, carried in the session cookie. */
export async function createHostingerSessionToken(user: ChatGPTUser): Promise<string> {
  return (await issueHostingerSession(user, false)).token;
}

/** A member app session, carried as a bearer token, and when it ends. */
export function createAppSessionToken(user: ChatGPTUser): Promise<{ token: string; expiresAt: number }> {
  return issueHostingerSession(user, true);
}

async function issueHostingerSession(user: ChatGPTUser, app: boolean) {
  if (user.authMethod !== "hostinger-member" && user.authMethod !== "hostinger-admin") {
    throw new Error("Hostinger sessions require an explicit Hostinger authentication method.");
  }
  // Staff work in the browser console only; the member app never holds a staff session.
  if (app && user.authMethod !== "hostinger-member")
    throw new Error("App sessions are for member accounts only.");
  const expiresAt = Date.now() + (app ? APP_SESSION_SECONDS : HOSTINGER_SESSION_SECONDS) * 1000;
  const sessionId = await createAuthSession(
    user.userId,
    user.authMethod,
    expiresAt,
    user.authMethod === "hostinger-admin" ? ((await adminSessionPrefix()) ?? undefined) : undefined,
  );
  const payload: HostingerSessionPayload = {
    ...user,
    sessionId,
    expiresAt,
    credentialVersion:
      user.authMethod === "hostinger-admin"
        ? await signHostingerValue(`admin-credential:${process.env.VV_QA_ADMIN_PASSWORD || ""}`)
        : undefined,
  };
  const encodedPayload = encodeBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await signHostingerValue(encodedPayload);
  return { token: `${encodedPayload}.${signature}`, expiresAt };
}

async function verifyHostingerSessionToken(token: string): Promise<ChatGPTUser | null> {
  const [encodedPayload, signature, extra] = token.split(".");
  if (!encodedPayload || !signature || extra) return null;
  if (!(await verifyHostingerValue(encodedPayload, signature))) return null;

  try {
    const payload = JSON.parse(
      new TextDecoder().decode(decodeBase64Url(encodedPayload)),
    ) as HostingerSessionPayload;
    if (
      !payload.userId ||
      !payload.email ||
      !payload.displayName ||
      !payload.sessionId ||
      (payload.authMethod !== "hostinger-member" && payload.authMethod !== "hostinger-admin") ||
      !Number.isFinite(payload.expiresAt) ||
      payload.expiresAt <= Date.now()
    ) {
      return null;
    }
    if (
      !(await authSessionIsActive(payload.sessionId, payload.userId, payload.authMethod, payload.expiresAt))
    ) {
      return null;
    }
    if (payload.authMethod === "hostinger-admin") {
      const prefix = await adminSessionPrefix();
      if (
        !prefix ||
        !payload.sessionId.startsWith(prefix) ||
        payload.email !== (process.env.VV_QA_ADMIN_EMAIL || "").trim().toLowerCase() ||
        !payload.credentialVersion ||
        !(await verifyHostingerValue(
          `admin-credential:${process.env.VV_QA_ADMIN_PASSWORD || ""}`,
          payload.credentialVersion,
        ))
      ) {
        // Opened under another administrator credential: ended for good, so
        // setting that credential again does not bring the session back.
        await revokeAuthSession(payload.sessionId, payload.userId);
        return null;
      }
    }
    return {
      userId: payload.userId,
      email: payload.email,
      displayName: payload.displayName,
      fullName: payload.fullName ?? null,
      authMethod: payload.authMethod,
      sessionId: payload.sessionId,
    };
  } catch {
    return null;
  }
}

export async function revokeHostingerSessionToken(token: string): Promise<void> {
  const user = await verifyHostingerSessionToken(token);
  if (user?.sessionId) await revokeAuthSession(user.sessionId, user.userId);
}

async function signHostingerValue(value: string): Promise<string> {
  const key = await hostingerSigningKey();
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return encodeBase64Url(new Uint8Array(signature));
}

async function verifyHostingerValue(value: string, signature: string): Promise<boolean> {
  try {
    const key = await hostingerSigningKey();
    return crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64Url(signature) as BufferSource,
      new TextEncoder().encode(value),
    );
  } catch {
    return false;
  }
}

async function hostingerSigningKey(): Promise<CryptoKey> {
  const secret = process.env.VV_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("VV_SESSION_SECRET must contain at least 32 characters.");
  }
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function safeRelativeReturnPath(value: string): string {
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/";

  let url: URL;
  try {
    url = new URL(value, "https://app.local");
  } catch {
    return "/";
  }
  if (url.origin !== "https://app.local") return "/";
  // Dot segments can collapse into a leading "//", which a browser reads as
  // another host.
  if (url.pathname.startsWith("//")) return "/";
  if (isReservedAuthPath(url.pathname)) return "/";

  return `${url.pathname}${url.search}${url.hash}`;
}

function isReservedAuthPath(pathname: string): boolean {
  return (
    pathname === SIGN_IN_PATH ||
    pathname === SIGN_OUT_PATH ||
    pathname === CALLBACK_PATH ||
    pathname === "/hostinger-login" ||
    pathname === "/api/hostinger-auth"
  );
}

function safeDecodeURIComponent(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}
