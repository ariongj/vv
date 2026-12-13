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
  "@/lib/admin-credential": {},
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
  for (const date of ["2000-02-29", "1990-01-01", "2010-09-12"])
    assert.equal(birthDateError(date, "2026-09-12"), null, date);
});
test("the shared validator states and enforces the minimum membership age", () => {
  const { birthDateError, ageOn, MINIMUM_MEMBERSHIP_AGE, BIRTH_DATE_RULE, localToday } =
    loadSource("lib/birth-date.ts");
  assert.equal(MINIMUM_MEMBERSHIP_AGE, 16);
  assert.match(BIRTH_DATE_RULE, /16 vjeç/);
  // Children and newborns, including a date of birth of today or yesterday.
  for (const date of ["2026-09-12", "2026-09-11", "2015-06-01", "2010-09-13", "2011-01-01"])
    assert.match(birthDateError(date, "2026-09-12"), /16 vjeç/, date);
  // The sixteenth birthday itself is accepted; a leap-day birthday counts from the first of March.
  assert.equal(birthDateError("2010-09-12", "2026-09-12"), null);
  assert.equal(ageOn("2008-02-29", "2024-02-28"), 15);
  assert.equal(ageOn("2008-02-29", "2024-02-29"), 16);
  assert.match(birthDateError("2009-02-28", "2025-02-27"), /16 vjeç/);
  // A year that makes the applicant older than any living person is a typing mistake.
  assert.match(birthDateError("1901-05-05", "2026-09-12"), /Kontrollo vitin/);
  assert.equal(birthDateError("1906-09-12", "2026-09-12"), null);
  // The default "today" is the calendar day in Kosovo, not in UTC.
  assert.equal(localToday(new Date("2026-06-30T22:30:00Z")), "2026-07-01");
  assert.equal(localToday(new Date("2026-01-15T22:30:00Z")), "2026-01-15");
});
