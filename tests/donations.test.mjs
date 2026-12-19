import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
// The preview shares the amount rule of the data API and the money format of the interface, so both are loaded for real.
const load = (file) => {
  const compiled = { exports: {} };
  new Function(
    "exports",
    "require",
    ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
  )(compiled.exports, (id) => {
    if (!id.startsWith("@/")) throw new Error(`Unexpected import: ${id}`);
    return load(`${id.slice(2)}.ts`);
  });
  return compiled.exports;
};
const { previewAmountCents, previewAmountProblem } = load("lib/donation-preview.ts");
test("guest preview validates integer cents without collecting payment details", () => {
  for (const [input, cents] of [
    ["1", 100],
    ["5", 500],
    ["12.50", 1250],
    ["12,50", 1250],
    ["2000", 200000],
    // Written the way the interface itself shows money: a thousands separator and the euro sign.
    ["2.000", 200000],
    ["1.234", 123400],
    ["1 500", 150000],
    ["€25", 2500],
    ["25 €", 2500],
  ])
    assert.equal(previewAmountCents(input), cents);
  for (const input of ["", "0", "-5", "2000.01", "2.001", "Infinity", "1e3", "abc", "1,2,3", "12.345"])
    assert.equal(previewAmountCents(input), null);
  assert.equal(previewAmountProblem("12,50"), null);
  for (const input of ["", "abc", "0", "2001"]) assert.equal(typeof previewAmountProblem(input), "string");
  const guest = read("app/donacione/GuestDonationPreview.tsx");
  assert.doesNotMatch(guest, /fetch\(|localStorage|sessionStorage/);
  assert.match(guest, /Pa pagesë · e paruajtur/);
  assert.match(guest, /Pagesat reale nuk janë aktivizuar/);
});
test("dedicated donation page supports guest and authenticated contribution paths", () => {
  const page = read("app/donacione/page.tsx");
  // The page reads the session through the helper every public page shares.
  assert.match(page, /getPublicSession\("\/donacione"\)/);
  assert.match(read("app/components/publicSession.ts"), /getChatGPTUser\(\)/);
  assert.match(page, /\/donacione\?menyra=mysafir#kontributi/);
  assert.match(page, /\/portal#contributions/);
  assert.match(page, /return_to=%2Fportal%23contributions/);
  assert.match(page, /index: false/);
  assert.match(page, /Version testimi · pa pagesë reale/);
});
