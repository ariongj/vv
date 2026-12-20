// Run by scripts/audit-runtime.mjs across three starts of the Node runtime:
// signed in under the administrator password, restarted under another
// password with nobody signing in, and restarted under the first password
// again. Changing the password must end the administrator sessions opened
// before it for good; setting the earlier password again must not revive them.
// Member sessions do not depend on the administrator password.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";

const base = (process.argv[2] || "http://localhost:3002").replace(/\/$/, "");
const phase = process.argv[3];
const stateFile = process.env.VV_ROTATION_STATE;
assert.ok(stateFile, "the runner names a file that carries the cookies between starts");
// Earlier checks in the same database blocked other addresses on purpose.
const clientAddress = "198.51.100.77";

async function signIn(body) {
  const response = await fetch(`${base}/api/hostinger-auth`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base, "x-forwarded-for": clientAddress },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, 200, JSON.stringify(data));
  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .find((value) => value.startsWith("__Host-vv_session="));
  assert.ok(cookie, "a session cookie is issued");
  return cookie;
}

async function sessionStatus(cookie) {
  const response = await fetch(`${base}/api/demo?scope=session`, { headers: { cookie } });
  await response.arrayBuffer();
  return response.status;
}

if (phase === "sign-in") {
  const admin = await signIn({
    action: "login",
    mode: "admin",
    email: process.env.VV_QA_ADMIN_EMAIL,
    password: process.env.VV_QA_ADMIN_PASSWORD,
  });
  const member = await signIn({
    action: "register",
    mode: "member",
    displayName: "Rotation Tester",
    email: `rotation-${Date.now()}@example.com`,
    password: "Rotation-Check-2026!x",
  });
  assert.equal(await sessionStatus(admin), 200);
  writeFileSync(stateFile, JSON.stringify({ admin, member }));
  console.log(JSON.stringify({ ok: true, phase }));
} else if (phase === "check") {
  const { admin, member } = JSON.parse(readFileSync(stateFile, "utf8"));
  assert.equal(
    await sessionStatus(admin),
    401,
    "an administrator session ended by a password change stays ended when the password is set back",
  );
  assert.equal(
    await sessionStatus(member),
    200,
    "member sessions do not depend on the administrator password",
  );
  const fresh = await signIn({
    action: "login",
    mode: "admin",
    email: process.env.VV_QA_ADMIN_EMAIL,
    password: process.env.VV_QA_ADMIN_PASSWORD,
  });
  assert.equal(await sessionStatus(fresh), 200, "signing in again under the current password works");
  console.log(JSON.stringify({ ok: true, phase }));
} else {
  assert.fail(`unknown phase ${phase}`);
}
