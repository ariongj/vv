import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// The destination module is plain TypeScript, shared by the sign-in page and the sign-in card.
function load(path) {
  const code = ts.transpileModule(read(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  new Function("module", "exports", "require", code)(compiled, compiled.exports, () => ({}));
  return compiled.exports;
}

const destination = load("app/login/destination.ts");

test("the sign-in card names the page it continues to, with the portal section", () => {
  assert.equal(destination.destinationName("/portal"), "Portali i anëtarit");
  assert.equal(destination.destinationName("/portal#privacy"), "Portali i anëtarit · Profili dhe privatësia");
  assert.equal(destination.destinationName("/admin#audit"), "Administrata");
  assert.equal(destination.destinationName("/aktivizo"), "Aktivizimi i llogarisë");
  assert.equal(destination.destinationName("/legal"), null);
  assert.equal(destination.isAdministrationPath("/admin#audit"), true);
  assert.equal(destination.isAdministrationPath("/administrata-e-rreme"), false);
  // Each tab has its own title.
  assert.equal(new Set(Object.values(destination.LOGIN_TITLES)).size, 3);
});

test("sign-in keeps the #section of the page that asked for it and names the place per tab", () => {
  const form = read("app/hostinger-login/HostingerLoginForm.tsx");
  // The fragment survives the server redirect only in the browser, so the card reads it there.
  assert.match(form, /window\.location\.hash/);
  assert.match(form, /returnTo: sentReturnTo\(mode, returnPath\)/);
  assert.match(form, /name="returnTo" value=\{sentReturnTo\(mode, returnPath\)\}/);
  // The note follows the tab: a member is never told they continue to the administration,
  // and the administration tab never promises a member page.
  assert.match(form, /if \(mode === "admin"\) return administration \? "Administrata" : null;/);
  assert.match(form, /return administration \? null : destinationName\(returnTo\);/);
  // Without script the tabs are links to the tab's own address, and the recovery note opens natively.
  assert.match(form, /href=\{tabHref\(tab\.id, returnTo, hasReturnTo\)\}/);
  assert.match(form, /<details[\s\S]*className="access-recovery"/);
});
