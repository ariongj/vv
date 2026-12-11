import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("member accounts use salted PBKDF2 hashes and durable account records", async () => {
  const [auth, runtime] = await Promise.all([read("lib/account-auth.ts"), read("lib/demo-db.ts")]);
  assert.match(auth, /PASSWORD_ITERATIONS = 310_000/);
  assert.match(auth, /PBKDF2/);
  assert.match(auth, /SHA-256/);
  assert.match(auth, /randomBase64Url\(18\)/);
  assert.match(auth, /difference \|=/);
  assert.match(runtime, /CREATE TABLE IF NOT EXISTS demo_auth_accounts/);
  assert.match(runtime, /email TEXT NOT NULL COLLATE NOCASE UNIQUE/);
});

test("authentication separates registration, member login, and server-assigned admin access", async () => {
  const [route, form] = await Promise.all([
    read("app/api/hostinger-auth/route.ts"),
    read("app/hostinger-login/HostingerLoginForm.tsx"),
  ]);
  assert.match(route, /action === "register"/);
  assert.match(route, /mode === "admin"/);
  assert.match(route, /Llogaritë administrative caktohen vetëm nga serveri/);
  assert.match(route, /VV_QA_ADMIN_PASSWORD/);
  assert.match(route, /registerMemberAccount/);
  assert.match(route, /authenticateMemberAccount/);
  assert.match(form, /Hyr si anëtar/);
  assert.match(form, /Krijo llogari/);
  assert.match(form, /Administrata/);
});

test("login protections include strict session cookies and per-account throttling", async () => {
  const [route, auth, session] = await Promise.all([
    read("app/api/hostinger-auth/route.ts"),
    read("lib/account-auth.ts"),
    read("app/chatgpt-auth.ts"),
  ]);
  assert.match(route, /sameSite: "strict"/);
  assert.match(route, /httpOnly: true/);
  assert.match(route, /secure: true/);
  assert.match(session, /__Host-vv_session/);
  assert.match(auth, /MAX_LOGIN_ATTEMPTS = 7/);
  assert.match(auth, /LOGIN_BLOCK_MS = 20 \* 60 \* 1000/);
  assert.match(auth, /demo_auth_rate_limits/);
});

test("Hostinger administrator roles require the reserved administrator principal", async () => {
  const [route, session] = await Promise.all([
    read("app/api/hostinger-auth/route.ts"),
    read("app/chatgpt-auth.ts"),
  ]);
  assert.match(route, /isReservedHostingerAdminEmail\(email\)/);
  assert.match(session, /user\.userId === "hostinger-admin" && user\.authMethod === "hostinger-admin"/);
  assert.match(session, /assignmentPrincipalAllowed/);
  assert.match(session, /isReservedHostingerAdminEmail/);
});

test("registration and login abuse controls execute atomically before expensive work", async () => {
  const auth = await read("lib/account-auth.ts");
  assert.match(auth, /reserveRegistrationCapacity\(input\.clientMarker/);
  assert.match(auth, /MAX_REGISTRATIONS_PER_CLIENT/);
  assert.match(auth, /MAX_REGISTRATIONS_GLOBAL/);
  assert.match(auth, /MAX_QA_ACCOUNTS/);
  assert.ok(
    auth.indexOf("reserveRegistrationCapacity(input.clientMarker") <
      auth.indexOf("derivePasswordHash(input.password"),
  );
  assert.match(auth, /ON CONFLICT\(auth_key\) DO UPDATE SET[\s\S]*demo_auth_rate_limits\.attempts \+ 1/);
});

test("Hostinger sessions are server-revocable and logout rejects GET", async () => {
  const [route, session, runtime] = await Promise.all([
    read("app/api/hostinger-auth/route.ts"),
    read("app/chatgpt-auth.ts"),
    read("lib/demo-db.ts"),
  ]);
  assert.match(route, /status: 405/);
  assert.match(route, /action === "logout"/);
  assert.match(route, /sameOriginRequest/);
  assert.match(session, /createAuthSession/);
  assert.match(session, /authSessionIsActive/);
  assert.match(session, /revokeHostingerSessionToken/);
  assert.match(runtime, /CREATE TABLE IF NOT EXISTS demo_auth_sessions/);
});

test("application drafts and prefill are bound to the authenticated account", async () => {
  const [wizard, login, logout] = await Promise.all([
    read("app/apliko/ApplicationWizard.tsx"),
    read("app/hostinger-login/HostingerLoginForm.tsx"),
    read("app/components/LogoutControl.tsx"),
  ]);
  assert.match(wizard, /DRAFT_KEY.*session\.userId/);
  assert.match(wizard, /saved\.owner === session\.userId/);
  assert.match(login, /transferEnrollmentPrefill/);
  assert.match(logout, /vv-qa-application-draft-v2/);
  assert.match(logout, /vv-enrollment-prefill-v2/);
});
