import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
function loadSource(file, stubs = {}) {
  const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  new Function("require", "module", "exports", code)(
    (id) => (id in stubs ? stubs[id] : require(id)),
    compiled,
    compiled.exports,
  );
  return compiled.exports;
}
const organization = loadSource("lib/organization.ts");
const auth = loadSource("app/chatgpt-auth.ts", {
  "cloudflare:workers": { env: {} },
  "next/headers": {},
  "next/navigation": {},
  "@/lib/account-auth": {},
  "@/lib/organization": organization,
});
const principal = { userId: "hostinger-admin", email: "staff@example.com", authMethod: "hostinger-admin" };
function assignment(value, user = principal) {
  const original = { ...process.env };
  try {
    process.env.NODE_ENV = "production";
    process.env.VV_HOSTINGER_RUNTIME = "1";
    process.env.VV_QA_ADMIN_EMAIL = principal.email;
    if (value === undefined) delete process.env.QA_ADMIN_ROLE_ASSIGNMENTS;
    else process.env.QA_ADMIN_ROLE_ASSIGNMENTS = typeof value === "string" ? value : JSON.stringify(value);
    return auth.getAdminAccess(user);
  } finally {
    process.env = original;
  }
}
test("QA-01 explicit invalid staff assignments cannot fall back to national authority", () => {
  for (const raw of [
    "{",
    "null",
    "[]",
    " ",
    {},
    { "staff@example.com": {} },
    { "staff@example.com": { roles: [], centerIds: ["*"] } },
    ...[
      [],
      ["center-nonexistent"],
      [["center-prishtina"]],
      ["center-prishtina", "*"],
      [null],
      "center-prishtina",
    ].map((centerIds) => ({ "staff@example.com": { roles: ["coordinator"], centerIds } })),
  ]) {
    assert.deepEqual(assignment(raw), { roles: [], centerIds: [] }, JSON.stringify(raw));
  }
});
test("QA-01 valid municipal, explicit national and non-coordinator roles retain intentional authority", () => {
  assert.deepEqual(
    assignment({ "staff@example.com": { roles: ["coordinator"], centerIds: ["center-prishtina"] } }),
    { roles: ["coordinator"], centerIds: ["center-prishtina"] },
  );
  assert.deepEqual(assignment({ "staff@example.com": { roles: ["coordinator"], centerIds: ["*"] } }), {
    roles: ["coordinator"],
    centerIds: ["*"],
  });
  assert.deepEqual(assignment({ "staff@example.com": { roles: ["auditor"], centerIds: [] } }), {
    roles: ["auditor"],
    centerIds: [],
  });
  for (const role of ["finance", "privacy", "auditor"])
    assert.deepEqual(assignment({ "staff@example.com": { roles: [role] } }), {
      roles: [role],
      centerIds: [],
    });
  assert.deepEqual(assignment({ "staff@example.com": { roles: ["coordinator"] } }), {
    roles: [],
    centerIds: [],
  });
  assert.ok(
    assignment(undefined).centerIds.includes("*"),
    "documented reserved national QA administrator remains compatible when the map is absent",
  );
  assert.deepEqual(
    assignment(undefined, { ...principal, userId: "ordinary-member", authMethod: "hostinger-member" }),
    { roles: [], centerIds: [] },
  );
});
test("QA-02 the actual shared validator rejects impossible and future dates", () => {
  const { birthDateError } = loadSource("lib/birth-date.ts");
  for (const date of ["2099-01-01", "2026-02-30", "2026-13-01", "1899-12-31", "", "2026-2-1"])
    assert.ok(birthDateError(date, "2026-09-12"), date);
  for (const date of ["2000-02-29", "1990-01-01", "2026-09-12"])
    assert.equal(birthDateError(date, "2026-09-12"), null, date);
});
