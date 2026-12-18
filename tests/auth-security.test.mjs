import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("member accounts use salted PBKDF2 hashes and durable account records", async () => {
  const [auth, runtime] = await Promise.all([read("lib/account-auth.ts"), read("lib/demo-db.ts")]);
  assert.match(auth, /PASSWORD_ITERATIONS = 600_000/);
  // Older hashes stay valid and are upgraded when their owner signs in.
  assert.match(auth, /MIN_PASSWORD_ITERATIONS = 210_000/);
  assert.match(auth, /account\.password_iterations < PASSWORD_ITERATIONS/);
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
  assert.match(auth, /MAX_LOGIN_ATTEMPTS_PER_ACCOUNT = 30/);
  assert.match(auth, /MAX_LOGIN_ATTEMPTS_PER_CLIENT = 40/);
  assert.match(auth, /LOGIN_BLOCK_MS = 20 \* 60 \* 1000/);
  assert.match(auth, /demo_auth_rate_limits/);
});

test("unknown accounts cost as much to refuse as wrong passwords", async () => {
  const [auth, route] = await Promise.all([
    read("lib/account-auth.ts"),
    read("app/api/hostinger-auth/route.ts"),
  ]);
  assert.match(
    auth,
    /account\.status !== "active"\) \{\s*await derivePasswordHash\(password, TIMING_DECOY_SALT, PASSWORD_ITERATIONS\)/,
  );
  assert.match(route, /equalSecret\(email, adminEmail\)/);
});

test("every sign-in action requires a same-origin JSON or form request", async () => {
  const route = await read("app/api/hostinger-auth/route.ts");
  // The member app is the only other client, and only a request no browser can send counts as the app:
  // it names itself and carries neither Sec-Fetch-Site nor Origin, which every browser adds to a write.
  const guard = route.indexOf("if (!app && !sameOriginRequest(request))");
  const appRule = route.slice(route.indexOf("function memberAppRequest"));
  assert.match(appRule, /request\.headers\.get\(MEMBER_APP_HEADER\) === "app"/);
  assert.match(appRule, /!request\.headers\.has\("sec-fetch-site"\)/);
  assert.match(appRule, /!request\.headers\.has\("origin"\)/);
  const contentType = route.indexOf("if (!kind)");
  const bodyRead = route.indexOf("await readLimitedText(request, MAX_BODY_BYTES)");
  assert.ok(
    guard > 0 && contentType > guard && bodyRead > contentType,
    "guards must run before the body is read",
  );
  // The body is read only through the counting reader: a chunked upload has no
  // Content-Length, so checking the header alone lets any size through.
  assert.doesNotMatch(route, /request\.(json|text|formData|arrayBuffer)\(\)/);
  // Only the two kinds a page of this site sends: JSON from script, a plain
  // form without it. Text and multipart bodies stay refused.
  const kinds = route.slice(route.indexOf("function bodyKind"), route.indexOf("function formBody("));
  assert.match(kinds, /mediaType === "application\/json"\) return "json"/);
  assert.match(kinds, /mediaType === "application\/x-www-form-urlencoded"\) return "form"/);
  assert.doesNotMatch(kinds, /text\/plain|multipart/);
  assert.match(route, /if \(fetchSite\) return fetchSite === "same-origin"/);
  assert.match(route, /if \(!origin\) return false/);
});

test("the visitor address is only believed when the Node entry vouches for it", async () => {
  const [route, entry] = await Promise.all([
    read("app/api/hostinger-auth/route.ts"),
    read("hostinger-entry.mjs"),
  ]);
  assert.doesNotMatch(route, /headers\.get\("(x-forwarded-for|x-real-ip|cf-connecting-ip)"\)/);
  assert.match(route, /VV_CLIENT_ADDRESS_TOKEN/);
  assert.match(entry, /process\.env\.VV_CLIENT_ADDRESS_TOKEN = clientAddressToken/);
  assert.match(entry, /chain\.at\(-trustedProxyHops\)/);
  assert.match(entry, /if \(name === CLIENT_ADDRESS_HEADER\) continue/);
  // Addresses reach the log only on request, and only for the health probe.
  assert.match(entry, /const forwardingCheck = process\.env\.VV_LOG_FORWARDING === "1"/);
  assert.match(entry, /if \(forwardingCheck && String\(incomingRequest\.url\)\.startsWith\(HEALTH_PATH\)\)/);
});

test("the Node entry refuses oversized uploads before the application reads them", async () => {
  const entry = await read("hostinger-entry.mjs");
  assert.match(entry, /const MAX_REQUEST_BODY_BYTES = 128 \* 1024/);
  // Announced lengths are refused at once; chunked uploads are counted as they arrive.
  assert.match(entry, /incomingRequest\.headers\["content-length"\][^\n]*> MAX_REQUEST_BODY_BYTES/);
  assert.match(entry, /received \+= chunk\.length/);
  assert.match(entry, /incomingRequest\.unpipe\(proxyRequest\)/);
  assert.match(entry, /connection: "close"/);
});

test("the Node entry cannot fall into the identity-header runtime by omission", async () => {
  const entry = await read("hostinger-entry.mjs");
  assert.match(
    entry,
    /if \(process\.env\.VV_HOSTINGER_RUNTIME !== "0"\) process\.env\.VV_HOSTINGER_RUNTIME = "1"/,
  );
  assert.match(entry, /!identityHeadersTrusted && name\.startsWith\(IDENTITY_HEADER_PREFIX\)/);
});

test("the local preview runs the deployed entry on loopback with throwaway secrets", async () => {
  const [preview, entry, manifest] = await Promise.all([
    read("scripts/preview-audit.mjs"),
    read("hostinger-entry.mjs"),
    read("package.json"),
  ]);
  assert.match(preview, /process\.env\.HOST = "127\.0\.0\.1"/);
  assert.match(preview, /process\.env\.VV_TRUSTED_PROXY_HOPS = "0"/);
  assert.match(preview, /VV_SESSION_SECRET = randomBytes\(48\)/);
  assert.match(preview, /import\("\.\.\/hostinger-entry\.mjs"\)/);
  assert.doesNotMatch(preview, /startProdServer/);
  assert.match(entry, /publicServer\.listen\(port, listenAddress/);
  assert.equal(JSON.parse(manifest).scripts.start, "node hostinger-entry.mjs");
});

test("the request proxy issues a nonce policy and refuses cross-site writes", async () => {
  const proxy = await read("proxy.ts");
  const scriptPolicy = proxy.match(/`script-src[^`]*`/)?.[0] || "";
  assert.match(scriptPolicy, /'nonce-\$\{nonce\}' 'strict-dynamic'/);
  assert.doesNotMatch(scriptPolicy, /unsafe-inline/);
  assert.match(proxy, /requestHeaders\.set\("content-security-policy", policy\)/);
  assert.match(proxy, /frame-ancestors 'none'/);
  assert.match(proxy, /!SAFE_METHODS\.has\(request\.method\) && !sameOriginStateChange\(request\)/);
  assert.match(proxy, /headers\.set\("cache-control", "no-store"\)/);
  // Page responses, the not-found page included, are never stored; public files keep their caching.
  assert.match(
    proxy,
    /if \(isDocumentPath\(request\.nextUrl\.pathname\)\)\s*response\.headers\.set\("cache-control", "no-store, must-revalidate"\)/,
  );
  assert.match(proxy, /return !\/\\\.\[a-z0-9\]\+\$\/i\.test\(pathname\)/);
  // /api itself gets the API headers, like every address below it; /apiary would not.
  assert.match(proxy, /const isApi = isApiPath\(request\.nextUrl\.pathname\)/);
  assert.match(proxy, /return pathname === "\/api" \|\| pathname\.startsWith\("\/api\/"\);/);
  // Every powerful feature stays off, and the policy names only features browsers know, so none of them logs
  // "Unrecognized feature" on every page (Chromium does for bluetooth).
  const permissions = proxy.match(/const PERMISSIONS_POLICY = \[([\s\S]*?)\]\.join/)?.[1] || "";
  const features = [...permissions.matchAll(/"([a-z-]+)=\(\)"/g)].map((match) => match[1]);
  for (const feature of [
    "camera",
    "microphone",
    "geolocation",
    "payment",
    "usb",
    "serial",
    "hid",
    "browsing-topics",
  ])
    assert.ok(features.includes(feature), `${feature} stays off`);
  assert.ok(!features.includes("bluetooth"), "bluetooth is not a policy-controlled feature in Chromium");
  assert.equal(
    features.length,
    (permissions.match(/"/g) || []).length / 2,
    "every entry turns a feature off",
  );
});

test("every answer under /api is JSON, unknown addresses and refused methods included", async () => {
  const methods = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
  const catchAll = await read("app/api/[...path]/route.ts");
  for (const method of methods) assert.match(catchAll, new RegExp(`export const ${method} = apiNotFound;`));
  // The address /api itself is answered the same way, not by the HTML not-found page.
  const root = await read("app/api/route.ts");
  for (const method of methods) assert.match(root, new RegExp(`export const ${method} = apiNotFound;`));
  const errors = await read("lib/api-errors.ts");
  assert.match(errors, /code: "not_found"/);
  assert.match(errors, /code: "method_not_allowed"/);
  assert.match(errors, /allow: allowed\.join\(", "\)/);
  // Each route answers every method: its own handlers, a JSON 405 for the rest, and an honest OPTIONS.
  for (const [path, allowed] of [
    ["app/api/demo/route.ts", ["GET", "POST"]],
    ["app/api/hostinger-auth/route.ts", ["POST"]],
    ["app/api/health/route.ts", ["GET", "HEAD"]],
    ["app/api/contribution-receipt/route.ts", ["GET"]],
    ["app/api/event-calendar/route.ts", ["GET"]],
  ]) {
    const route = await read(path);
    assert.match(
      route,
      new RegExp(
        `export const OPTIONS = allowedMethods\\(\\[${allowed.map((m) => `"${m}"`).join(", ")}\\]\\)`,
      ),
      path,
    );
    for (const method of methods.filter((m) => m !== "OPTIONS" && m !== "HEAD")) {
      const handled = new RegExp(`export (async )?function ${method}\\(|export const ${method} =`).test(
        route,
      );
      assert.ok(handled, `${path} answers ${method}`);
      if (!allowed.includes(method))
        assert.match(route, new RegExp(`export const ${method} = refuseMethod;`), `${path} ${method}`);
    }
  }
});

test("return paths cannot collapse into another host", async () => {
  const [route, session] = await Promise.all([
    read("app/api/hostinger-auth/route.ts"),
    read("app/chatgpt-auth.ts"),
  ]);
  assert.match(route, /parsed\.pathname\.startsWith\("\/\/"\)/);
  assert.match(session, /url\.pathname\.startsWith\("\/\/"\)/);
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
  // GET (a sign-out link) is refused with a JSON 405 that names POST.
  assert.match(route, /export const GET = refuseMethod;/);
  assert.match(route, /methodNotAllowed\(\["POST"\], "për hyrjen, regjistrimin dhe daljen"\)/);
  assert.match(route, /action === "logout"/);
  assert.match(route, /sameOriginRequest/);
  assert.match(session, /createAuthSession/);
  assert.match(session, /authSessionIsActive/);
  assert.match(session, /revokeHostingerSessionToken/);
  assert.match(runtime, /CREATE TABLE IF NOT EXISTS demo_auth_sessions/);
});

test("a changed administrator password ends earlier administrator sessions for good", async () => {
  const [session, credential, runtime, entry] = await Promise.all([
    read("app/chatgpt-auth.ts"),
    read("lib/admin-credential.ts"),
    read("lib/demo-db.ts"),
    read("hostinger-entry.mjs"),
  ]);
  // The session identifier carries a keyed fingerprint of the credential it was opened under.
  assert.match(credential, /admin-session-tag:\$\{email\}\\n\$\{password\}/);
  assert.match(session, /user\.authMethod === "hostinger-admin" \? \(\(await adminSessionPrefix\(\)\)/);
  // A session presented under another credential is revoked, not merely refused.
  assert.match(
    session,
    /!payload\.sessionId\.startsWith\(prefix\)[\s\S]*?await revokeAuthSession\(payload\.sessionId, payload\.userId\)/,
  );
  // At startup every administrator session of another credential is revoked,
  // and the Node entry opens the database as soon as the application is up.
  assert.match(runtime, /await endAdminSessionsOfOtherCredentials\(db\)/);
  assert.match(
    runtime,
    /auth_method = 'hostinger-admin' AND revoked_at IS NULL AND substr\(id, 1, \?\) != \?/,
  );
  assert.match(entry, /fetch\(`http:\/\/127\.0\.0\.1:\$\{vinextPort\}\$\{HEALTH_PATH\}`\)/);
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
  // The portal's drafts (app/portal/drafts.ts) leave with the account too.
  assert.match(logout, /"vv-portal-draft-v1"/);
  assert.match(await read("app/portal/drafts.ts"), /const PREFIX = "vv-portal-draft-v1";/);
});

test("registration says when an address is taken, on purpose, and every try is throttled first", async () => {
  const [auth, route, security] = await Promise.all([
    read("lib/account-auth.ts"),
    read("app/api/hostinger-auth/route.ts"),
    read("SECURITY.md"),
  ]);
  const register = auth.slice(auth.indexOf("export async function registerMemberAccount"));
  assert.ok(
    register.indexOf("await reserveRegistrationCapacity(") < register.indexOf("await findAccount(email)"),
    "the limit is charged before the address is looked up",
  );
  assert.match(register, /"account_exists", "Kjo llogari ekziston\. Përdor hyrjen për të vazhduar\."/);
  assert.match(route, /error\.code === "account_exists"\s*\?\s*409/);
  assert.match(auth, /const MAX_REGISTRATIONS_PER_CLIENT = 12;/);
  // The trade-off is written down where reviewers look for it.
  assert.match(
    security,
    /Registration does reveal it, deliberately: an address that already has an account gets 409/,
  );
  assert.match(security, /one visitor address can test at most 12 addresses an hour/);
});

test("the member app signs in with a bearer token that only a member account gets", async () => {
  const [auth, route] = await Promise.all([
    read("app/chatgpt-auth.ts"),
    read("app/api/hostinger-auth/route.ts"),
  ]);
  // The token is read only on the Node runtime, before the cookie, and only in the shape the server signs.
  const runtime = auth.slice(auth.indexOf("export async function getChatGPTUser"));
  assert.match(
    runtime,
    /if \(isHostingerRuntime\(\)\) \{[\s\S]*?hostingerBearerToken\(\(await headers\(\)\)\.get\("authorization"\)\)[\s\S]*?verifyHostingerSessionToken\(bearer\)/,
  );
  assert.match(auth, /\/\^Bearer \(\\S\+\)\$\/i/);
  assert.match(auth, /SESSION_TOKEN_SHAPE = \/\^\[A-Za-z0-9_-\]\{16,4000\}\\\.\[A-Za-z0-9_-\]\{16,200\}\$\//);
  // App sessions last thirty days, are recorded like browser sessions, and are never issued to staff.
  assert.match(auth, /APP_SESSION_SECONDS = 60 \* 60 \* 24 \* 30/);
  assert.match(auth, /if \(app && user\.authMethod !== "hostinger-member"\)\s*throw/);
  assert.match(route, /if \(app && mode === "admin"\)[\s\S]{0,200}code: "staff_in_browser"/);
  // The app gets its token in the answer and never a cookie; signing out revokes the token it sent.
  assert.match(route, /if \(app\) \{[\s\S]{0,400}createAppSessionToken\(user\)/);
  assert.match(
    route,
    /const token = app\s*\? hostingerBearerToken\(request\.headers\.get\("authorization"\)\)/,
  );
  assert.match(route, /if \(!app\) expireSessionCookies\(response\)/);
  assert.match(route, /createAppSessionToken\(user\);[\s\S]{0,400}"Cache-Control": "no-store"/);
});
