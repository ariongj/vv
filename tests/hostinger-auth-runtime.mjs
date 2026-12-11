import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = (process.argv[2] || "http://localhost:3002").replace(/\/$/, "");
const adminEmail = process.env.VV_QA_ADMIN_EMAIL;
const adminPassword = process.env.VV_QA_ADMIN_PASSWORD;
assert.ok(
  adminEmail && adminPassword,
  "Hostinger runtime QA requires administrator test credentials in the process environment.",
);

const tag = randomUUID().replaceAll("-", "").slice(0, 12);
const memberPassword = `Qa-${tag}!Strong9`;
const clientAddress = "198.51.100.27";

async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, options);
  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    assert.fail(`${path}: expected JSON, received ${text.slice(0, 200)}`);
  }
  return { response, data };
}

function authBody(body) {
  return {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": clientAddress },
    body: JSON.stringify(body),
  };
}

function sessionCookie(response) {
  const values =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [response.headers.get("set-cookie") || ""];
  const joined = values.join(",");
  const match = joined.match(/__Host-vv_session=([^;,]+)/);
  assert.ok(match?.[1], "session cookie was not issued");
  return `__Host-vv_session=${match[1]}`;
}

const getLogout = await request("/api/hostinger-auth?action=logout");
assert.equal(getLogout.response.status, 405);
assert.equal(getLogout.response.headers.get("allow"), "POST");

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
const memberCookie = sessionCookie(registration.response);

const memberState = await request("/api/demo?scope=member", { headers: { cookie: memberCookie } });
assert.equal(memberState.response.status, 200, JSON.stringify(memberState.data));
const memberAdmin = await request("/api/demo?scope=admin&adminRole=coordinator", {
  headers: { cookie: memberCookie },
});
assert.equal(memberAdmin.response.status, 403, JSON.stringify(memberAdmin.data));

const logoutWithoutOrigin = await request("/api/hostinger-auth", {
  ...authBody({ action: "logout", returnTo: "/login" }),
  headers: { "content-type": "application/json", cookie: memberCookie },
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

const adminLogin = await request(
  "/api/hostinger-auth",
  authBody({
    action: "login",
    mode: "admin",
    email: adminEmail,
    password: adminPassword,
    returnTo: "/admin",
  }),
);
assert.equal(adminLogin.response.status, 200, JSON.stringify(adminLogin.data));
const adminCookie = sessionCookie(adminLogin.response);
const adminState = await request("/api/demo?scope=admin&adminRole=coordinator", {
  headers: { cookie: adminCookie },
});
assert.equal(adminState.response.status, 200, JSON.stringify(adminState.data));

const wrongLogins = await Promise.all(
  Array.from({ length: 10 }, () =>
    request(
      "/api/hostinger-auth",
      authBody({
        action: "login",
        mode: "admin",
        email: adminEmail,
        password: `${memberPassword}-wrong`,
        returnTo: "/admin",
      }),
    ),
  ),
);
assert.ok(wrongLogins.every(({ response }) => response.status === 401 || response.status === 429));
const blockedCorrectLogin = await request(
  "/api/hostinger-auth",
  authBody({
    action: "login",
    mode: "admin",
    email: adminEmail,
    password: adminPassword,
    returnTo: "/admin",
  }),
);
assert.equal(
  blockedCorrectLogin.response.status,
  429,
  "parallel failures must atomically trigger the account block",
);

const capacityAttempts = await Promise.all(
  Array.from({ length: 12 }, (_, index) =>
    request(
      "/api/hostinger-auth",
      authBody({
        action: "register",
        mode: "member",
        displayName: `Capacity Tester ${String.fromCharCode(65 + index)}`,
        email: `capacity-${tag}-${index + 1}@example.com`,
        password: `${memberPassword}-${index + 1}A!`,
        returnTo: "/apliko",
      }),
    ),
  ),
);
const capacityStatuses = capacityAttempts.map(({ response }) => response.status);
assert.equal(capacityStatuses.filter((status) => status === 200).length, 11);
assert.equal(capacityStatuses.filter((status) => status === 429).length, 1);

console.log(
  JSON.stringify(
    {
      ok: true,
      memberRegistration: registration.response.status,
      memberAdminDenied: memberAdmin.response.status,
      replayAfterLogout: replay.response.status,
      adminLogin: adminLogin.response.status,
      atomicLoginBlock: blockedCorrectLogin.response.status,
      registrationLimiter: capacityStatuses,
    },
    null,
    2,
  ),
);
