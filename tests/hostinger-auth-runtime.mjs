import assert from "node:assert/strict";
import { randomUUID, webcrypto } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const base = (process.argv[2] || "http://localhost:3002").replace(/\/$/, "");
const adminEmail = process.env.VV_QA_ADMIN_EMAIL;
const adminPassword = process.env.VV_QA_ADMIN_PASSWORD;
assert.ok(
  adminEmail && adminPassword,
  "Hostinger runtime QA requires administrator test credentials in the process environment.",
);

const tag = randomUUID().replaceAll("-", "").slice(0, 12);
const memberPassword = `Qa-${tag}!Strong9`;
// The harness has no reverse proxy, so the last X-Forwarded-For entry plays the
// part of the address the hosting proxy would append.
const clientAddress = "198.51.100.27";
const otherClientAddress = "198.51.100.40";

async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, { redirect: "manual", ...options });
  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    assert.fail(`${path}: expected JSON, received ${text.slice(0, 200)}`);
  }
  return { response, data };
}

function authBody(body, headers = {}) {
  return {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: base,
      "x-forwarded-for": clientAddress,
      ...headers,
    },
    body: JSON.stringify(body),
  };
}

function setCookies(response) {
  return typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie") || ""].filter(Boolean);
}

function sessionCookie(response) {
  const joined = setCookies(response).join(",");
  const match = joined.match(/__Host-vv_session=([^;,]+)/);
  assert.ok(match?.[1], "session cookie was not issued");
  return `__Host-vv_session=${match[1]}`;
}

// --- Response headers -------------------------------------------------------

const loginPage = await fetch(`${base}/login`);
const loginHtml = await loginPage.text();
const pagePolicy = loginPage.headers.get("content-security-policy") || "";
const nonce = pagePolicy.match(/script-src[^;]*'nonce-([^']+)'/)?.[1];
assert.ok(nonce, "pages must carry a nonce-based script policy");
assert.doesNotMatch(
  pagePolicy.match(/script-src[^;]*/)?.[0] || "",
  /unsafe-inline|unsafe-eval/,
  "the script policy must not allow inline or evaluated script",
);
assert.match(pagePolicy, /frame-ancestors 'none'/);
assert.match(pagePolicy, /object-src 'none'/);
assert.match(pagePolicy, /base-uri 'none'/);
assert.match(pagePolicy, /form-action 'self'/);
const scriptTags = loginHtml.match(/<script\b[^>]*>/g) || [];
assert.ok(scriptTags.length > 0, "the page is expected to stream scripts");
assert.ok(
  scriptTags.every((scriptTag) => scriptTag.includes(`nonce="${nonce}"`)),
  "every script element must carry the nonce of its own response",
);
assert.equal(loginPage.headers.get("x-content-type-options"), "nosniff");
assert.equal(loginPage.headers.get("x-frame-options"), "DENY");
assert.equal(loginPage.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
assert.equal(loginPage.headers.get("cross-origin-opener-policy"), "same-origin");
assert.match(loginPage.headers.get("permissions-policy") || "", /camera=\(\)/);
assert.match(loginPage.headers.get("permissions-policy") || "", /microphone=\(\), midi=\(\), payment=\(\)/);
assert.doesNotMatch(
  loginPage.headers.get("permissions-policy") || "",
  /bluetooth/,
  "the policy names only features the browser knows",
);
assert.match(loginPage.headers.get("cache-control") || "", /no-store/);
assert.equal(
  loginPage.headers.get("strict-transport-security"),
  null,
  "plain HTTP must not announce strict transport security",
);
const secondNonce = (await fetch(`${base}/login`)).headers
  .get("content-security-policy")
  ?.match(/'nonce-([^']+)'/)?.[1];
assert.notEqual(secondNonce, nonce, "every response needs its own nonce");

const overHttps = await fetch(`${base}/`, { headers: { "x-forwarded-proto": "https" } });
await overHttps.arrayBuffer();
assert.match(overHttps.headers.get("strict-transport-security") || "", /max-age=\d{8}/);
assert.match(
  overHttps.headers.get("cache-control") || "",
  /no-store/,
  "nonce-bearing HTML must not be stored",
);

const buildAsset = loginHtml.match(/\/_next\/static\/[^"']+\.js/)?.[0];
assert.ok(buildAsset, "the page is expected to reference a build asset");
const assetResponse = await fetch(`${base}${buildAsset}`);
await assetResponse.arrayBuffer();
assert.match(assetResponse.headers.get("cache-control") || "", /max-age=31536000, immutable/);
assert.equal(assetResponse.headers.get("x-content-type-options"), "nosniff");

// Stylesheets and scripts must travel compressed: the build writes the
// compressed files and the server picks the one the browser asked for.
const stylesheet = loginHtml.match(/\/_next\/static\/[^"']+\.css/)?.[0];
assert.ok(stylesheet, "the page is expected to reference a stylesheet");
for (const asset of [buildAsset, stylesheet]) {
  for (const encoding of ["br", "gzip"]) {
    const compressed = await fetch(`${base}${asset}`, { headers: { "accept-encoding": encoding } });
    await compressed.arrayBuffer();
    assert.equal(compressed.headers.get("content-encoding"), encoding, `${asset} as ${encoding}`);
    assert.match(compressed.headers.get("vary") || "", /accept-encoding/i, asset);
  }
}

const publicApi = await request("/api/demo?scope=public");
assert.equal(publicApi.response.headers.get("cache-control"), "no-store");
assert.match(publicApi.response.headers.get("content-security-policy") || "", /default-src 'none'/);
assert.equal(publicApi.response.headers.get("x-content-type-options"), "nosniff");

// --- Health probe -----------------------------------------------------------

const health = await request("/api/health");
assert.equal(health.response.status, 200);
assert.deepEqual(health.data, { status: "ok" }, "the probe must reveal nothing beyond its verdict");
assert.equal(health.response.headers.get("cache-control"), "no-store");
assert.equal((await fetch(`${base}/api/health`, { method: "HEAD" })).status, 200);

// --- Sign-out and method handling -------------------------------------------

const getLogout = await request("/api/hostinger-auth?action=logout");
// A sign-out link opens a page that asks for the POST, so it works without script.
assert.equal(getLogout.response.status, 405);
assert.equal(getLogout.response.headers.get("allow"), "POST");
assert.equal(
  getLogout.data.error,
  "Kjo adresë pranon vetëm kërkesa POST për hyrjen, regjistrimin dhe daljen.",
  "the refusal names every job of the address, not only sign-out",
);

// A filled-in answer that is too long is told its limit, beside the field it belongs to. An answer
// left empty also carries a fixed code, so a form sent without script is asked to fill it in.
for (const [body, field, message, empty] of [
  [
    { email: `${"a".repeat(250)}@example.com`, password: "Fjalekalim-i-gjate-1!" },
    "email",
    "Emaili mund të ketë më së shumti 254 shenja.",
    false,
  ],
  [
    { email: "dikush@example.com", password: `Aa1!${"x".repeat(125)}` },
    "password",
    "Fjalëkalimi mund të ketë më së shumti 128 shenja.",
    false,
  ],
  [{ email: "dikush@example.com", password: "" }, "password", "Shkruaj fjalëkalimin.", true],
  [{ email: "", password: "" }, "email", "Plotëso emailin dhe fjalëkalimin.", true],
]) {
  const refused = await request(
    "/api/hostinger-auth",
    authBody({ action: "login", mode: "member", ...body }),
  );
  assert.equal(refused.response.status, 422, JSON.stringify(refused.data));
  assert.deepEqual(
    refused.data,
    empty ? { error: message, field, code: "field_empty" } : { error: message, field },
  );
}
// A registration is refused with the field it belongs to, and a name follows the rule of every name.
for (const [body, field, message] of [
  [
    { displayName: "Arta 2", email: "dikush@example.com", password: memberPassword },
    "displayName",
    "Emri mund të përmbajë vetëm shkronja, hapësira, pikë, apostrof ose vizë.",
  ],
  [
    { displayName: "Arta Testuesja", email: "dikush@gmail.com", password: memberPassword },
    "email",
    "Llogaritë e testimit përdorin vetëm adresa që mbarojnë me @example.com.",
  ],
  [
    { displayName: "Arta Testuesja", email: "dikush@example.com", password: "shumeidobet" },
    "password",
    "Fjalëkalimi duhet të ketë së paku 12 shenja, një shkronjë të madhe, një të vogël, një shifër dhe një simbol.",
  ],
]) {
  const refused = await request(
    "/api/hostinger-auth",
    authBody({ action: "register", mode: "member", returnTo: "/apliko", ...body }),
  );
  assert.equal(refused.response.status, 422, JSON.stringify(refused.data));
  assert.deepEqual(refused.data, { error: message, field });
}

const reserved = await request(
  "/api/hostinger-auth",
  authBody({
    action: "register",
    mode: "member",
    displayName: "Reserved Tester",
    email: adminEmail,
    password: memberPassword,
    returnTo: "/apliko",
  }),
);
assert.equal(reserved.response.status, 403, JSON.stringify(reserved.data));

const memberEmail = `audit-${tag}@example.com`;
const registration = await request(
  "/api/hostinger-auth",
  authBody({
    action: "register",
    mode: "member",
    displayName: "Audit Tester",
    email: memberEmail,
    password: memberPassword,
    returnTo: "/apliko",
  }),
);
assert.equal(registration.response.status, 200, JSON.stringify(registration.data));
assert.equal(registration.response.headers.get("cache-control"), "no-store");
const memberCookie = sessionCookie(registration.response);
const issuedCookie = setCookies(registration.response).find((value) =>
  value.startsWith("__Host-vv_session="),
);
for (const attribute of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/", "Max-Age=43200"]) {
  assert.ok(issuedCookie.includes(attribute), `session cookie must be issued with ${attribute}`);
}
assert.doesNotMatch(issuedCookie, /Domain=/i, "a __Host- cookie must not name a domain");

const memberState = await request("/api/demo?scope=member", { headers: { cookie: memberCookie } });
assert.equal(memberState.response.status, 200, JSON.stringify(memberState.data));
const memberAdmin = await request("/api/demo?scope=admin&adminRole=coordinator", {
  headers: { cookie: memberCookie },
});
assert.equal(memberAdmin.response.status, 403, JSON.stringify(memberAdmin.data));

// The console page refuses the member the same way: 403 and the page that says why, with every header a page
// carries and stored nowhere.
const deniedConsole = await fetch(`${base}/admin?rol=finance`, {
  headers: { cookie: memberCookie },
  redirect: "manual",
});
const deniedConsoleHtml = await deniedConsole.text();
assert.equal(deniedConsole.status, 403, "a member opening the console is refused with 403");
assert.match(deniedConsoleHtml, /<main class="access-denied">/);
assert.match(deniedConsoleHtml, /Kjo llogari nuk ka rol administrativ\./);
assert.doesNotMatch(deniedConsoleHtml, /id="admin-role"/, "no console is rendered");
assert.match(deniedConsoleHtml, /<title>Administrata — Platforma e Anëtarësimit<\/title>/);
assert.match(deniedConsoleHtml, /href="\/portal"/, "the refusal leads to the member portal");
assert.match(deniedConsole.headers.get("content-type") || "", /text\/html/);
assert.match(deniedConsole.headers.get("cache-control") || "", /no-store/, "the refusal is never stored");
assert.equal(deniedConsole.headers.get("x-content-type-options"), "nosniff");
assert.equal(deniedConsole.headers.get("x-frame-options"), "DENY");
const deniedNonce = (deniedConsole.headers.get("content-security-policy") || "").match(
  /'nonce-([^']+)'/,
)?.[1];
assert.ok(deniedNonce, "the refusal page has its own script nonce");
for (const script of deniedConsoleHtml.match(/<script\b[^>]*>/g) || [])
  assert.ok(script.includes(`nonce="${deniedNonce}"`), `every script carries the nonce: ${script}`);
// The member keeps the portal, which an administrative account is refused further on.
const memberPortal = await fetch(`${base}/portal`, { headers: { cookie: memberCookie }, redirect: "manual" });
const memberPortalHtml = await memberPortal.text();
assert.equal(memberPortal.status, 200, "a member opening the portal");
assert.match(memberPortalHtml, /MemberPortal/);
assert.doesNotMatch(memberPortalHtml, /<main class="access-denied"/, "a member is never refused the portal");

// The not-found page carries the signed-in person's name like every page, so it is never stored.
for (const path of ["/portal/nope", "/admin/nope", "/nope-page"]) {
  const missing = await fetch(`${base}${path}`, { headers: { cookie: memberCookie } });
  const html = await missing.text();
  assert.equal(missing.status, 404, path);
  assert.ok(html.includes(memberEmail), `${path} is rendered for the signed-in person`);
  assert.match(missing.headers.get("cache-control") || "", /no-store/, `${path} must not be stored`);
}
// Public files keep their own caching.
const icon = await fetch(`${base}/icon-192.png`);
await icon.arrayBuffer();
assert.doesNotMatch(icon.headers.get("cache-control") || "", /no-store/, "public files may be cached");

// --- Every refusal under /api is JSON ------------------------------------------

const apiAnswer = async (method, path) => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { cookie: memberCookie, origin: base, "x-forwarded-for": clientAddress },
  });
  const text = await response.text();
  return { response, text };
};
for (const [method, path] of [
  ["GET", "/api"],
  ["GET", "/api/"],
  ["POST", "/api"],
  ["GET", "/api/nope"],
  ["POST", "/api/nope"],
  ["DELETE", "/api/nope/deeper"],
  ["GET", "/api/demo/rules"],
  ["OPTIONS", "/api/nope"],
]) {
  const { response, text } = await apiAnswer(method, path);
  assert.equal(response.status, 404, `${method} ${path}`);
  assert.match(response.headers.get("content-type") || "", /application\/json/, `${method} ${path}`);
  const data = JSON.parse(text);
  assert.equal(data.code, "not_found");
  assert.match(data.error, /nuk ekziston/);
  assert.equal(response.headers.get("cache-control"), "no-store");
}
for (const [method, path, allow] of [
  ["PUT", "/api/hostinger-auth", "POST"],
  ["DELETE", "/api/hostinger-auth", "POST"],
  ["POST", "/api/health", "GET, HEAD"],
  ["PUT", "/api/health", "GET, HEAD"],
  ["POST", "/api/contribution-receipt", "GET"],
  ["POST", "/api/event-calendar", "GET"],
  ["PATCH", "/api/demo", "GET, POST"],
]) {
  const { response, text } = await apiAnswer(method, path);
  assert.equal(response.status, 405, `${method} ${path}`);
  assert.equal(response.headers.get("allow"), allow, `${method} ${path}`);
  const data = JSON.parse(text);
  assert.equal(data.code, "method_not_allowed", `${method} ${path}`);
  assert.match(data.error, /^Kjo adresë pranon vetëm kërkesa /);
}
for (const [path, allow] of [
  ["/api/demo", "GET, POST"],
  ["/api/hostinger-auth", "POST"],
  ["/api/health", "GET, HEAD"],
  ["/api/contribution-receipt", "GET"],
  ["/api/event-calendar", "GET"],
]) {
  const { response } = await apiAnswer("OPTIONS", path);
  assert.equal(response.status, 204, `OPTIONS ${path}`);
  assert.equal(response.headers.get("allow"), allow, `OPTIONS ${path} names only what works`);
}

// --- Session integrity --------------------------------------------------------

const [encodedPayload, signature] = memberCookie.slice("__Host-vv_session=".length).split(".");
const forgedPayload = Buffer.from(
  JSON.stringify({
    ...JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")),
    userId: "hostinger-admin",
    authMethod: "hostinger-admin",
    email: adminEmail,
  }),
).toString("base64url");
const forgedSession = await request("/api/demo?scope=admin&adminRole=coordinator", {
  headers: { cookie: `__Host-vv_session=${forgedPayload}.${signature}` },
});
assert.equal(forgedSession.response.status, 401, "an altered session payload must not verify");

// The password runtime must ignore the identity headers that only the Sites edge may set.
const forgedIdentity = await request("/api/demo?scope=admin&adminRole=coordinator", {
  headers: {
    "oai-authenticated-user-id": "hostinger-admin",
    "oai-authenticated-user-email": adminEmail,
  },
});
assert.equal(forgedIdentity.response.status, 401, "forged identity headers must not authenticate");

// --- Cross-site requests ------------------------------------------------------

const credentials = { action: "login", mode: "member", email: memberEmail, password: memberPassword };
const crossSiteForm = await request("/api/hostinger-auth", {
  method: "POST",
  headers: {
    "content-type": "text/plain",
    origin: "https://attacker.example",
    "sec-fetch-site": "cross-site",
  },
  body: JSON.stringify(credentials),
});
assert.equal(crossSiteForm.response.status, 403, "a cross-site form must not sign the visitor in");
assert.equal(setCookies(crossSiteForm.response).length, 0);
const foreignOrigin = await request(
  "/api/hostinger-auth",
  authBody(credentials, { origin: "https://attacker.example" }),
);
assert.equal(foreignOrigin.response.status, 403);
const siblingSite = await request(
  "/api/hostinger-auth",
  authBody(credentials, { "sec-fetch-site": "same-site" }),
);
assert.equal(siblingSite.response.status, 403, "a sibling subdomain is not this site");
const noOrigin = await request("/api/hostinger-auth", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(credentials),
});
assert.equal(noOrigin.response.status, 403, "sign-in needs positive proof of a same-origin caller");

// --- The member app -------------------------------------------------------------
// The React Native app is not a browser: it names itself with its own header,
// sends no Origin and no Sec-Fetch-Site, and keeps its session as a bearer token.

function appBody(body, headers = {}) {
  return {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-anetari-client": "app",
      "x-forwarded-for": clientAddress,
      ...headers,
    },
    body: JSON.stringify(body),
  };
}
const appLogin = await request("/api/hostinger-auth", appBody(credentials));
assert.equal(appLogin.response.status, 200, "the member app signs in without a browser origin");
assert.equal(setCookies(appLogin.response).length, 0, "the app gets a token, never a cookie");
assert.match(appLogin.data.token, /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
assert.equal(appLogin.data.email, memberEmail);
assert.ok(
  appLogin.data.expiresAt > Date.now() + 7 * 86_400_000,
  "a phone stays signed in longer than a browser tab",
);
const bearer = { authorization: `Bearer ${appLogin.data.token}` };
const appSession = await request("/api/demo?scope=session", { headers: bearer });
assert.equal(appSession.response.status, 200, "the token opens the member's session");
assert.equal(appSession.data.email, memberEmail);
const appMember = await request("/api/demo?scope=member", { headers: bearer });
assert.equal(appMember.response.status, 200, "the app reads the member's own data");
const appWrite = await request("/api/demo", {
  method: "POST",
  headers: { ...bearer, "content-type": "application/json", "x-anetari-client": "app" },
  body: JSON.stringify({ action: "mark_notifications_read" }),
});
assert.equal(appWrite.response.status, 200, "the app's writes carry no browser headers and pass");
const forgedBearer = await request("/api/demo?scope=member", {
  headers: { authorization: `Bearer ${appLogin.data.token.slice(0, -4)}AAAA` },
});
assert.equal(forgedBearer.response.status, 401, "a token with another signature opens nothing");
for (const browserHeader of [{ origin: "https://attacker.example" }, { "sec-fetch-site": "cross-site" }]) {
  const posing = await request("/api/hostinger-auth", appBody(credentials, browserHeader));
  assert.equal(posing.response.status, 403, "a browser naming itself as the app keeps the browser's checks");
  assert.equal(posing.data.token, undefined);
}
const appForm = await request(
  "/api/hostinger-auth",
  appBody(credentials, { "content-type": "application/x-www-form-urlencoded" }),
);
assert.equal(appForm.response.status, 415, "the app sends JSON only");
const appStaff = await request(
  "/api/hostinger-auth",
  appBody({ action: "login", mode: "admin", email: adminEmail, password: adminPassword }),
);
assert.equal(appStaff.response.status, 403, "the staff console stays in the browser");
assert.equal(appStaff.data.code, "staff_in_browser");
assert.equal(appStaff.data.token, undefined);
const appLogout = await request("/api/hostinger-auth", appBody({ action: "logout" }, bearer));
assert.equal(appLogout.response.status, 200);
const afterAppLogout = await request("/api/demo?scope=member", { headers: bearer });
assert.equal(afterAppLogout.response.status, 401, "signing out in the app ends the session on the server");
const formEncoded = await request(
  "/api/hostinger-auth",
  authBody(credentials, { "content-type": "text/plain" }),
);
assert.equal(formEncoded.response.status, 415, "a body that is neither JSON nor a form is refused");
// Every refusal of the sign-in route has the shape of the data API's: a sentence and a code.
assert.equal(formEncoded.data.code, "unsupported_media_type");

// The size limit counts the bytes that arrive. A chunked upload announces no
// length, so the header alone would let any amount through to the parser.
function chunkedBody(text) {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream({
    start(controller) {
      for (let offset = 0; offset < bytes.length; offset += 16_384)
        controller.enqueue(bytes.subarray(offset, offset + 16_384));
      controller.close();
    },
  });
}
// The sign-in route stops past its own small limit; the Node entry stops
// anything larger before the application sees it.
for (const [contentType, payload] of [
  ["application/json", JSON.stringify({ ...credentials, pad: "y".repeat(20_000) })],
  [
    "application/x-www-form-urlencoded",
    `action=login&email=x%40example.com&password=x&pad=${"y".repeat(20_000)}`,
  ],
  ["application/json", JSON.stringify({ ...credentials, pad: "y".repeat(300_000) })],
]) {
  const chunked = await request("/api/hostinger-auth", {
    method: "POST",
    headers: { "content-type": contentType, origin: base, "x-forwarded-for": otherClientAddress },
    body: chunkedBody(payload),
    duplex: "half",
  });
  assert.equal(chunked.response.status, 413, `a chunked ${contentType} body over the limit is refused`);
  assert.match(chunked.data.error, /shumë e madhe/);
  assert.equal(chunked.data.code, "payload_too_large", `a chunked ${contentType} body names its code`);
}
const malformedJson = await request("/api/hostinger-auth", {
  method: "POST",
  headers: { "content-type": "application/json", origin: base, "x-forwarded-for": otherClientAddress },
  body: "{not json",
});
assert.equal(malformedJson.response.status, 400, "malformed JSON is not read as an empty sign-in");
assert.equal(malformedJson.data.code, "invalid_json");
assert.match(malformedJson.data.error, /nuk përmban të dhëna të vlefshme/);
const crossSiteWrite = await request("/api/demo", {
  method: "POST",
  headers: {
    "content-type": "text/plain",
    cookie: memberCookie,
    origin: "https://attacker.example",
  },
  body: JSON.stringify({ action: "mark_notifications_read" }),
});
assert.equal(crossSiteWrite.response.status, 403, "cross-site writes are refused before any handler runs");

// --- Return path --------------------------------------------------------------

for (const returnTo of [
  "/.//attacker.example/x",
  "/portal/..//attacker.example",
  "/./\\attacker.example",
  "//attacker.example",
  "https://attacker.example/",
]) {
  const redirected = await request(
    "/api/hostinger-auth",
    authBody({ ...credentials, returnTo }, { "x-forwarded-for": otherClientAddress }),
  );
  assert.equal(redirected.response.status, 200, JSON.stringify(redirected.data));
  assert.equal(redirected.data.redirectTo, "/portal", `${returnTo} must not leave the site`);
}

// --- Account enumeration ------------------------------------------------------

const wrongPassword = await request(
  "/api/hostinger-auth",
  authBody(
    { ...credentials, password: `${memberPassword}-wrong` },
    { "x-forwarded-for": otherClientAddress },
  ),
);
const unknownAccount = await request(
  "/api/hostinger-auth",
  authBody(
    { ...credentials, email: `nobody-${tag}@example.com`, password: `${memberPassword}-wrong` },
    { "x-forwarded-for": otherClientAddress },
  ),
);
assert.equal(wrongPassword.response.status, 401);
assert.equal(unknownAccount.response.status, 401);
assert.deepEqual(unknownAccount.data, wrongPassword.data, "unknown and known accounts must answer alike");
// Registration does tell, by design: an address already registered gets 409 and "Kjo llogari ekziston.", so the
// person can sign in instead. The registration limit is charged before that lookup, which bounds how many
// addresses one visitor can try (see SECURITY.md and the limiter check at the end).
const takenAddress = await request(
  "/api/hostinger-auth",
  authBody(
    {
      action: "register",
      mode: "member",
      displayName: "Audit Tester",
      email: memberEmail,
      password: `${memberPassword}-again`,
      returnTo: "/apliko",
    },
    { "x-forwarded-for": "198.51.100.75" },
  ),
);
assert.equal(takenAddress.response.status, 409, JSON.stringify(takenAddress.data));
assert.match(takenAddress.data.error, /^Kjo llogari ekziston\./);

// --- Password hash upgrade ----------------------------------------------------

if (process.env.VV_DATA_PATH) {
  const legacyIterations = 310_000;
  const legacySalt = Buffer.from(webcrypto.getRandomValues(new Uint8Array(18))).toString("base64url");
  const key = await webcrypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(memberPassword),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const legacyHash = Buffer.from(
    await webcrypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        salt: Buffer.from(legacySalt, "base64url"),
        iterations: legacyIterations,
      },
      key,
      256,
    ),
  ).toString("base64url");
  const database = new DatabaseSync(process.env.VV_DATA_PATH);
  try {
    database.exec("PRAGMA busy_timeout = 5000");
    database
      .prepare(
        "UPDATE demo_auth_accounts SET password_hash = ?, password_salt = ?, password_iterations = ? WHERE email = ?",
      )
      .run(legacyHash, legacySalt, legacyIterations, memberEmail);
    const legacyLogin = await request(
      "/api/hostinger-auth",
      authBody(credentials, { "x-forwarded-for": otherClientAddress }),
    );
    assert.equal(
      legacyLogin.response.status,
      200,
      "a hash stored with the earlier work factor must still verify",
    );
    const upgraded = database
      .prepare("SELECT password_hash, password_iterations FROM demo_auth_accounts WHERE email = ?")
      .get(memberEmail);
    assert.ok(upgraded.password_iterations >= 600_000, "signing in must upgrade an older hash");
    assert.notEqual(upgraded.password_hash, legacyHash);
  } finally {
    database.close();
  }
  const afterUpgrade = await request(
    "/api/hostinger-auth",
    authBody(credentials, { "x-forwarded-for": otherClientAddress }),
  );
  assert.equal(afterUpgrade.response.status, 200, "the upgraded hash must verify the same password");
}

// --- Without script --------------------------------------------------------
// The sign-in, registration and sign-out forms post their fields as a plain
// form when script is off, and the browser is redirected instead of reading JSON.

const formClientAddress = "198.51.100.61";
function formPost(fields, headers = {}) {
  return fetch(`${base}/api/hostinger-auth`, {
    method: "POST",
    redirect: "manual",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      origin: base,
      "sec-fetch-site": "same-origin",
      "x-forwarded-for": formClientAddress,
      ...headers,
    },
    body: new URLSearchParams(fields).toString(),
  });
}
const crossSitePlainForm = await formPost(
  { action: "login", mode: "member", email: memberEmail, password: memberPassword },
  { origin: "https://attacker.example", "sec-fetch-site": "cross-site" },
);
assert.equal(crossSitePlainForm.status, 403, "a cross-site form post must not sign the visitor in");
assert.equal(setCookies(crossSitePlainForm).length, 0);
const formRefusal = await formPost({
  action: "login",
  mode: "member",
  email: `nobody-form-${tag}@example.com`,
  password: `${memberPassword}-wrong`,
  returnTo: "/portal#privacy",
});
assert.equal(formRefusal.status, 303);
assert.equal(
  formRefusal.headers.get("location"),
  "/login?mode=login&problem=credentials&return_to=%2Fportal%23privacy",
  "a refusal returns to the sign-in page with its kind, never with what was typed",
);
assert.equal(setCookies(formRefusal).length, 0);
const refusalPage = await fetch(`${base}${formRefusal.headers.get("location")}`);
assert.match(await refusalPage.text(), /Emaili ose fjalëkalimi nuk është i saktë\./);
const formLogin = await formPost({
  action: "login",
  mode: "member",
  email: memberEmail,
  password: memberPassword,
  returnTo: "/portal",
});
assert.equal(formLogin.status, 303);
assert.equal(formLogin.headers.get("location"), "/portal");
const formCookie = sessionCookie(formLogin);
const formSession = await request("/api/demo?scope=member", { headers: { cookie: formCookie } });
assert.equal(formSession.response.status, 200, "the session from a form sign-in is a real session");
const formRegistration = await formPost({
  action: "register",
  mode: "member",
  firstName: "Formë",
  lastName: "Pa Skript",
  email: `form-${tag}@example.com`,
  password: memberPassword,
  returnTo: "/apliko",
});
assert.equal(formRegistration.status, 303);
assert.equal(formRegistration.headers.get("location"), "/apliko");
sessionCookie(formRegistration);
// A form refused for one answer returns with the name of that field, so the page marks it, and
// never with what was typed. The landing card (origin=card) returns to the card, not to /login.
// Names hold no digits, so the run's tag is spelled in letters where it is typed.
const typed = tag.replace(/\d/g, (digit) => "abcdefghij"[Number(digit)]);
const typedName = `Formë${typed}`;
for (const [fields, location] of [
  [
    {
      action: "register",
      displayName: `${typedName} 2`,
      email: `typed-${typed}@example.com`,
      password: memberPassword,
    },
    "/login?mode=register&problem=invalid&field=displayName&return_to=%2Fapliko",
  ],
  [
    { action: "register", displayName: typedName, email: `typed-${typed}@example.com`, password: "dobet" },
    "/login?mode=register&problem=invalid&field=password&return_to=%2Fapliko",
  ],
  // An answer left empty is "empty", so the page asks for it instead of repeating the rule.
  [
    { action: "login", email: `typed-${typed}@example.com`, password: "" },
    "/login?mode=login&problem=empty&field=password&return_to=%2Fapliko",
  ],
  [
    { action: "register", displayName: "  ", email: `typed-${typed}@example.com`, password: memberPassword },
    "/login?mode=register&problem=empty&field=displayName&return_to=%2Fapliko",
  ],
  [
    {
      action: "register",
      origin: "card",
      firstName: "",
      lastName: "Pa Skript",
      email: `typed-${typed}@example.com`,
      password: memberPassword,
    },
    "/?problem=empty&field=firstName#fillo",
  ],
  [
    {
      action: "register",
      origin: "card",
      firstName: `${typedName}7`,
      lastName: "Pa Skript",
      email: `typed-${typed}@example.com`,
      password: memberPassword,
    },
    "/?problem=invalid&field=firstName#fillo",
  ],
  [
    {
      action: "register",
      origin: "card",
      firstName: typedName,
      lastName: "",
      email: `typed-${typed}@example.com`,
      password: memberPassword,
    },
    "/?problem=empty&field=lastName#fillo",
  ],
  [
    {
      action: "register",
      origin: "card",
      firstName: typedName,
      lastName: "Q",
      email: `typed-${typed}@example.com`,
      password: memberPassword,
    },
    "/?problem=invalid&field=lastName#fillo",
  ],
  [
    {
      action: "register",
      origin: "card",
      firstName: typedName,
      lastName: "Pa Skript",
      email: `typed-${typed}@gmail.com`,
      password: memberPassword,
    },
    "/?problem=invalid&field=email#fillo",
  ],
  [
    {
      action: "register",
      origin: "card",
      firstName: typedName,
      lastName: "Pa Skript",
      email: `form-${tag}@example.com`,
      password: memberPassword,
    },
    "/?problem=exists&field=email#fillo",
  ],
]) {
  const refused = await formPost({ mode: "member", returnTo: "/apliko", ...fields });
  assert.equal(refused.status, 303, JSON.stringify(fields));
  const target = refused.headers.get("location");
  assert.equal(target, location);
  assert.ok(!target.includes(typed) && !target.includes("@"), "nothing typed is put in the address");
  assert.equal(setCookies(refused).length, 0);
}
const refusedCard = await fetch(`${base}/?problem=invalid&field=firstName#fillo`);
const refusedCardHtml = await refusedCard.text();
assert.match(
  refusedCardHtml,
  /<input[^>]*id="hero-firstName"[^>]*aria-invalid="true"/,
  "the card marks the field",
);
assert.match(refusedCardHtml, /Emri duhet të ketë së paku dy shkronja dhe mund të përmbajë vetëm shkronja/);
assert.match(refusedCardHtml, /<input type="hidden" name="origin" value="card"\/>/);
// Without script an empty name is asked for, as the card's own check asks for it, never the rule of names.
for (const [field, sentence] of [
  ["firstName", "Shkruaj emrin."],
  ["lastName", "Shkruaj mbiemrin."],
]) {
  const emptyCard = await (await fetch(`${base}/?problem=empty&field=${field}#fillo`)).text();
  assert.match(emptyCard, new RegExp(`<input[^>]*id="hero-${field}"[^>]*aria-invalid="true"`), field);
  assert.match(emptyCard, new RegExp(sentence.replace(".", "\\.")), field);
  assert.doesNotMatch(emptyCard, /duhet të ketë së paku dy shkronja/, field);
}
const emptyName = await (await fetch(`${base}/login?mode=register&problem=empty&field=displayName`)).text();
assert.match(emptyName, /<input[^>]*id="signin-name"[^>]*aria-invalid="true"/);
assert.match(emptyName, /Shkruaj emrin\./);
// A field the card does not have, or a code the server never sends, marks and says nothing.
for (const address of ["/?problem=empty&field=middleName#fillo", "/?problem=blank&field=firstName#fillo"]) {
  const madeUp = await (await fetch(`${base}${address}`)).text();
  assert.doesNotMatch(madeUp, /aria-invalid="true"/, address);
  assert.doesNotMatch(madeUp, /Llogaria nuk u krijua\./, address);
}
const refusedLogin = await fetch(`${base}/login?mode=register&problem=invalid&field=displayName`);
assert.match(
  await refusedLogin.text(),
  /<input[^>]*id="signin-name"[^>]*aria-invalid="true"/,
  "the sign-in page marks the field",
);
// A field the form does not have, or a name the address makes up, marks nothing.
const madeUpField = await (await fetch(`${base}/login?mode=login&problem=invalid&field=displayName`)).text();
assert.doesNotMatch(madeUpField, /aria-invalid="true"/);
assert.match(madeUpField, /Plotëso emailin dhe fjalëkalimin\./);
// An address that already has an account offers sign-in as a link that works without script, and
// without promising an email the address does not carry.
const existsPage = await (
  await fetch(`${base}/login?mode=register&problem=exists&field=email&return_to=%2Fapliko`)
).text();
assert.match(
  existsPage,
  /<a class="access-inline-action" href="\/login\?mode=login&amp;return_to=%2Fapliko">Hyr në llogari<\/a>/,
);
const existsCard = await (await fetch(`${base}/?problem=exists&field=email#fillo`)).text();
assert.match(
  existsCard,
  /<a class="access-inline-action" href="\/login\?mode=login&amp;return_to=%2Fapliko">Hyr në llogari<\/a>/,
);
const signOutPage = await fetch(`${base}/dil?return_to=%2Flogin`, { headers: { cookie: formCookie } });
assert.equal(signOutPage.status, 200);
const signOutHtml = await signOutPage.text();
const signOutForm = signOutHtml.match(/<form[^>]*>/)?.[0] ?? "";
assert.match(signOutForm, /action="\/api\/hostinger-auth"/, "the sign-out page posts to the auth route");
assert.match(signOutForm, /method="post"/);
assert.match(signOutHtml, /name="action" value="logout"/);
const formLogout = await formPost({ action: "logout", returnTo: "/login" }, { cookie: formCookie });
assert.equal(formLogout.status, 303);
assert.equal(formLogout.headers.get("location"), "/login");
assert.ok(setCookies(formLogout).some((cookie) => /__Host-vv_session=;/.test(cookie)));
const afterFormLogout = await request("/api/demo?scope=member", { headers: { cookie: formCookie } });
assert.equal(afterFormLogout.response.status, 401, "a form sign-out revokes the session");

// --- Sign-out -----------------------------------------------------------------

const logoutWithoutOrigin = await request("/api/hostinger-auth", {
  method: "POST",
  headers: { "content-type": "application/json", cookie: memberCookie },
  body: JSON.stringify({ action: "logout", returnTo: "/login" }),
});
assert.equal(logoutWithoutOrigin.response.status, 403);
const logout = await request("/api/hostinger-auth", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    cookie: memberCookie,
    origin: base,
    "sec-fetch-site": "same-origin",
  },
  body: JSON.stringify({ action: "logout", returnTo: "/login" }),
});
assert.equal(logout.response.status, 200, JSON.stringify(logout.data));
const replay = await request("/api/demo?scope=member", { headers: { cookie: memberCookie } });
assert.equal(replay.response.status, 401, "revoked copied session must not be accepted");

// --- Administrator sign-in and throttling ------------------------------------

const adminCredentials = { action: "login", mode: "admin", email: adminEmail, returnTo: "/admin" };
const adminLogin = await request(
  "/api/hostinger-auth",
  authBody({ ...adminCredentials, password: adminPassword, returnTo: "/admin#audit" }),
);
assert.equal(adminLogin.response.status, 200, JSON.stringify(adminLogin.data));
// The section a link asked for travels inside return_to, also for the administration.
assert.equal(adminLogin.data.redirectTo, "/admin#audit");
const adminCookie = sessionCookie(adminLogin.response);
const adminState = await request("/api/demo?scope=admin&adminRole=coordinator", {
  headers: { cookie: adminCookie },
});
assert.equal(adminState.response.status, 200, JSON.stringify(adminState.data));
const adminConsole = await fetch(`${base}/admin`, { headers: { cookie: adminCookie }, redirect: "manual" });
const adminConsoleHtml = await adminConsole.text();
assert.equal(adminConsole.status, 200, "the administrator opens the console");
// The refusal page travels in the page data as the fallback for later navigations, but it is not rendered.
assert.match(adminConsoleHtml, /id="admin-role"/, "the console is rendered");
assert.doesNotMatch(adminConsoleHtml, /<main class="access-denied"/);

// This runtime has one administrator principal. Results held for an audit need
// an auditor other than the poll's author, so the rule is neither offered nor
// accepted: such a poll could never show its results.
const builderRules = await request("/api/demo?scope=voting&view=admin&adminRole=coordinator", {
  headers: { cookie: adminCookie },
});
assert.equal(builderRules.response.status, 200, JSON.stringify(builderRules.data));
assert.deepEqual(builderRules.data.resultRules, { afterClose: true, afterAudit: false });
const auditedPoll = await request("/api/demo", {
  method: "POST",
  headers: { "content-type": "application/json", origin: base, cookie: adminCookie },
  body: JSON.stringify({
    action: "create_poll",
    actorRole: "coordinator",
    title: `Pyetje me lirim pas auditit ${tag}`,
    options: ["Po", "Jo"],
    ballotType: "identified",
    audience: "center",
    centerId: "center-prishtina",
    resultVisibility: "after_audit",
    durationDays: 3,
  }),
});
assert.equal(auditedPoll.response.status, 422, JSON.stringify(auditedPoll.data));
assert.equal(auditedPoll.data.code, "second_auditor_unavailable");
assert.equal(auditedPoll.data.field, "resultVisibility");

// The administrator account is staff, never a member.
for (const memberAction of [
  { action: "submit_application" },
  { action: "simulate_contribution", amount: 5, cadence: "one_time" },
  { action: "create_privacy_request", requestType: "export" },
  { action: "answer_information_request", details: "Përgjigje e provës nga llogaria e administratës." },
  { action: "vote", pollId: "poll-civic-priority", optionId: "option-x" },
  { action: "mark_notifications_read" },
  { action: "volunteer_interest", opportunityId: "volunteer-welcome", withdraw: true },
]) {
  const refused = await request("/api/demo", {
    method: "POST",
    headers: { "content-type": "application/json", origin: base, cookie: adminCookie },
    body: JSON.stringify(memberAction),
  });
  assert.equal(refused.response.status, 403, `${memberAction.action}: ${JSON.stringify(refused.data)}`);
  assert.equal(refused.data.code, "staff_account");
  assert.match(refused.data.error, /llogari anëtari/);
}
// The pages lead the administrator account to the console, never into a portal that would refuse it. The portal
// refuses it as the console refuses a member: 403 and the page that says why, with every header a page carries,
// stored nowhere, and nothing of the portal in the page or in its page data.
const staffPortalResponse = await fetch(`${base}/portal`, {
  headers: { cookie: adminCookie },
  redirect: "manual",
});
const staffPortal = await staffPortalResponse.text();
assert.equal(
  staffPortalResponse.status,
  403,
  "an administrative account opening the portal is refused with 403",
);
assert.match(staffPortal, /<main class="access-denied">/);
assert.match(staffPortal, /Kjo llogari është administrative\./);
assert.match(staffPortal, /<a class="button" href="\/admin">Hap administratën<\/a>/);
assert.match(staffPortal, /Dil dhe hyr si anëtar/);
assert.match(staffPortal, /<title>Portali i Anëtarit<\/title>/);
assert.doesNotMatch(staffPortal, /Fillo aplikimin|Regjistrohu/, "no member home for a staff account");
assert.doesNotMatch(staffPortal, /MemberPortal/, "no portal is rendered or sent");
assert.match(staffPortalResponse.headers.get("content-type") || "", /text\/html/);
assert.match(
  staffPortalResponse.headers.get("cache-control") || "",
  /no-store/,
  "the refusal is never stored",
);
assert.equal(staffPortalResponse.headers.get("x-content-type-options"), "nosniff");
assert.equal(staffPortalResponse.headers.get("x-frame-options"), "DENY");
const staffPortalNonce = (staffPortalResponse.headers.get("content-security-policy") || "").match(
  /'nonce-([^']+)'/,
)?.[1];
assert.ok(staffPortalNonce, "the refusal page has its own script nonce");
for (const script of staffPortal.match(/<script\b[^>]*>/g) || [])
  assert.ok(script.includes(`nonce="${staffPortalNonce}"`), `every script carries the nonce: ${script}`);
const staffPortalData = await fetch(`${base}/portal.rsc`, {
  headers: { cookie: adminCookie, RSC: "1" },
  redirect: "manual",
});
const staffPortalPayload = await staffPortalData.text();
assert.equal(staffPortalData.status, 403, "the portal's page data refuses an administrative account too");
assert.match(staffPortalPayload, /Kjo llogari është administrative\./);
assert.doesNotMatch(staffPortalPayload, /MemberPortal/, "the page data holds no portal");
// A signed-out visitor is still sent to sign in first.
const signedOutPortal = await fetch(`${base}/portal`, { redirect: "manual" });
await signedOutPortal.arrayBuffer();
assert.equal(signedOutPortal.status, 307, "a signed-out visitor opening the portal");
assert.equal(signedOutPortal.headers.get("location"), "/login?mode=login&return_to=%2Fportal");
const staffHome = await (await fetch(`${base}/`, { headers: { cookie: adminCookie } })).text();
assert.match(staffHome, /href="\/admin#events"[^>]*>Hap ngjarjet në administratë/);
assert.doesNotMatch(staffHome, /href="\/portal#events"/);
const staffDonations = await (await fetch(`${base}/donacione`, { headers: { cookie: adminCookie } })).text();
assert.match(staffDonations, /href="\/admin#finance"/);
assert.doesNotMatch(staffDonations, /href="\/portal#contributions"/);
const staffGuest = await (
  await fetch(`${base}/donacione?menyra=mysafir`, { headers: { cookie: adminCookie } })
).text();
assert.doesNotMatch(staffGuest, /donation-account-switch/, "no member account to switch to");

// --- Answer to a request for information ---------------------------------------
// The portal's "Dërgo të dhënat e kërkuara" sends this action with the
// applicant's session: the answer reaches the application and its reviewer,
// and nothing reaches the privacy queue. Its own visitor address, so the
// registration limiter below counts only its own attempts.
const answeringAddress = "198.51.100.73";
const answeringEmail = `answer-${tag}@example.com`;
const answeringRegistration = await request(
  "/api/hostinger-auth",
  authBody(
    {
      action: "register",
      mode: "member",
      displayName: "Answer Tester",
      email: answeringEmail,
      password: memberPassword,
      returnTo: "/portal",
    },
    { "x-forwarded-for": answeringAddress },
  ),
);
assert.equal(answeringRegistration.response.status, 200, JSON.stringify(answeringRegistration.data));
const answeringCookie = sessionCookie(answeringRegistration.response);
const memberWrite = (cookie, body) =>
  request("/api/demo", {
    method: "POST",
    headers: { "content-type": "application/json", origin: base, cookie },
    body: JSON.stringify(body),
  });
const answeringApplication = await memberWrite(answeringCookie, {
  action: "submit_application",
  termsAccepted: true,
  declarationAccepted: true,
  politicalDataConsent: true,
  codeAccepted: true,
  firstName: "Përgjigje",
  lastName: "Provë",
  birthDate: "1990-01-01",
  municipality: "Prishtinë",
  centerId: "center-prishtina",
  pointId: "point-prishtina-dardani",
  address: "Rruga TEST 1",
  country: "Kosovë",
  phone: "",
  language: "Shqip",
  personalNumber: "",
  channels: ["email"],
  contribution: 0,
  cadence: "one_time",
});
assert.equal(answeringApplication.response.status, 201, JSON.stringify(answeringApplication.data));
const answeringId = answeringApplication.data.id;
const informationRequest = await memberWrite(adminCookie, {
  action: "review_application",
  adminRole: "coordinator",
  applicationId: answeringId,
  status: "additional_information_requested",
  reason: "Shkruaj adresën e plotë me numrin e hyrjes.",
});
assert.equal(informationRequest.response.status, 200, JSON.stringify(informationRequest.data));
const tooShortAnswer = await memberWrite(answeringCookie, {
  action: "answer_information_request",
  details: "shkurt",
});
assert.equal(tooShortAnswer.response.status, 422, JSON.stringify(tooShortAnswer.data));
assert.equal(tooShortAnswer.data.field, "details");
const answerText = `Adresa e plotë: Rruga TEST 1, hyrja B. ${tag}`;
const answered = await memberWrite(answeringCookie, {
  action: "answer_information_request",
  details: answerText,
});
assert.equal(answered.response.status, 201, JSON.stringify(answered.data));
assert.equal(answered.data.status, "under_local_review");
const answeredAgain = await memberWrite(answeringCookie, {
  action: "answer_information_request",
  details: "Një përgjigje tjetër, kur asgjë nuk pritet më.",
});
assert.equal(answeredAgain.response.status, 409, JSON.stringify(answeredAgain.data));
assert.equal(answeredAgain.data.code, "not_waiting");
// The console's list marks the answer ("Aplikanti u përgjigj") and the history
// shows it as the applicant's answer ("Përgjigjja e aplikantit").
const reviewQueue = await request(
  `/api/demo?scope=admin&adminRole=coordinator&limit=100&query=${encodeURIComponent(answeringApplication.data.reference)}`,
  { headers: { cookie: adminCookie } },
);
assert.equal(reviewQueue.response.status, 200, JSON.stringify(reviewQueue.data));
const answeredRow = reviewQueue.data.applications.find((row) => row.id === answeringId);
assert.equal(answeredRow?.status, "under_local_review", "the application goes back to its reviewer");
assert.ok(answeredRow.answered_at > 0, "the console marks that the applicant answered");
const answerHistory = await request(
  `/api/demo?scope=application_history&adminRole=coordinator&applicationId=${answeringId}`,
  { headers: { cookie: adminCookie } },
);
assert.equal(answerHistory.response.status, 200, JSON.stringify(answerHistory.data));
const answerStep = answerHistory.data.history.find((step) => step.is_answer);
assert.equal(answerStep?.public_reason, answerText, "the reviewer reads the answer in the history");
const applicantView = await request("/api/demo?scope=member", { headers: { cookie: answeringCookie } });
assert.equal(applicantView.response.status, 200, JSON.stringify(applicantView.data));
assert.equal(applicantView.data.account.status, "under_local_review");
assert.deepEqual(applicantView.data.privacyRequests, [], "the answer opens no privacy request");
const privacyQueue = await request("/api/demo?scope=admin&adminRole=privacy", {
  headers: { cookie: adminCookie },
});
assert.equal(privacyQueue.response.status, 200, JSON.stringify(privacyQueue.data));
assert.ok(
  !privacyQueue.data.privacyRequests.some(
    (item) => item.requester_application === answeringApplication.data.reference,
  ),
  "nothing reaches the privacy queue",
);

// Each guess claims a different origin address in every header a visitor can
// set. Only the entry appended by the proxy counts, so all of them land on the
// same client.
const wrongLogins = await Promise.all(
  Array.from({ length: 10 }, (_, index) =>
    request(
      "/api/hostinger-auth",
      authBody(
        { ...adminCredentials, password: `${memberPassword}-wrong` },
        {
          "x-forwarded-for": `203.0.113.${index + 1}, ${clientAddress}`,
          "x-real-ip": `203.0.113.${index + 1}`,
          "cf-connecting-ip": `203.0.113.${index + 1}`,
          "x-vv-client-address": `203.0.113.${index + 1}`,
        },
      ),
    ),
  ),
);
assert.ok(wrongLogins.every(({ response }) => response.status === 401 || response.status === 429));
const blockedCorrectLogin = await request(
  "/api/hostinger-auth",
  authBody({ ...adminCredentials, password: adminPassword }),
);
assert.equal(
  blockedCorrectLogin.response.status,
  429,
  "parallel failures must atomically trigger the block, whatever address the guesses claimed",
);
assert.ok(Number(blockedCorrectLogin.response.headers.get("retry-after")) > 0);
const adminFromElsewhere = await request(
  "/api/hostinger-auth",
  authBody({ ...adminCredentials, password: adminPassword }, { "x-forwarded-for": otherClientAddress }),
);
assert.equal(
  adminFromElsewhere.response.status,
  200,
  "one client's failures must not lock the administrator out everywhere",
);

// Guesses spread over many clients are still bounded per account.
const spreadGuesses = await Promise.all(
  Array.from({ length: 30 }, (_, index) =>
    request(
      "/api/hostinger-auth",
      authBody(
        { ...credentials, password: `${memberPassword}-wrong` },
        { "x-forwarded-for": `192.0.2.${index + 1}` },
      ),
    ),
  ),
);
assert.ok(spreadGuesses.every(({ response }) => response.status === 401 || response.status === 429));
const lockedEverywhere = await request(
  "/api/hostinger-auth",
  authBody(credentials, { "x-forwarded-for": "192.0.2.200" }),
);
assert.equal(lockedEverywhere.response.status, 429, "distributed guessing must block the account");

// --- Registration limiter -----------------------------------------------------

const capacityAttempts = await Promise.all(
  Array.from({ length: 12 }, (_, index) =>
    request(
      "/api/hostinger-auth",
      authBody(
        {
          action: "register",
          mode: "member",
          displayName: `Capacity Tester ${String.fromCharCode(65 + index)}`,
          email: `capacity-${tag}-${index + 1}@example.com`,
          password: `${memberPassword}-${index + 1}A!`,
          returnTo: "/apliko",
        },
        {
          "x-forwarded-for": `203.0.113.${index + 1}, ${clientAddress}`,
          "x-real-ip": `203.0.113.${index + 1}`,
          "cf-connecting-ip": `203.0.113.${index + 1}`,
        },
      ),
    ),
  ),
);
const capacityStatuses = capacityAttempts.map(({ response }) => response.status);
assert.equal(
  capacityStatuses.filter((status) => status === 200).length,
  11,
  "spoofed forwarding headers must not buy extra registrations",
);
assert.equal(capacityStatuses.filter((status) => status === 429).length, 1);

console.log(
  JSON.stringify(
    {
      ok: true,
      memberRegistration: registration.response.status,
      memberAdminDenied: memberAdmin.response.status,
      informationAnswer: answered.response.status,
      crossSiteSignIn: crossSiteForm.response.status,
      appSignIn: appLogin.response.status,
      appStaffRefused: appStaff.response.status,
      appTokenAfterLogout: afterAppLogout.response.status,
      crossSiteWrite: crossSiteWrite.response.status,
      forgedIdentityHeaders: forgedIdentity.response.status,
      replayAfterLogout: replay.response.status,
      adminLogin: adminLogin.response.status,
      atomicLoginBlock: blockedCorrectLogin.response.status,
      adminFromAnotherClient: adminFromElsewhere.response.status,
      distributedGuessBlock: lockedEverywhere.response.status,
      registrationLimiter: capacityStatuses,
    },
    null,
    2,
  ),
);
