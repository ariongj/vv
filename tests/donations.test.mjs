import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const compiled = { exports: {} };
new Function(
  "exports",
  ts.transpileModule(read("lib/donation-preview.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS } })
    .outputText,
)(compiled.exports);
const { previewAmountCents } = compiled.exports;
test("guest preview validates integer cents without collecting payment details", () => {
  for (const [input, cents] of [
    ["1", 100],
    ["5", 500],
    ["12.50", 1250],
    ["12,50", 1250],
    ["2000", 200000],
  ])
    assert.equal(previewAmountCents(input), cents);
  for (const input of ["", "0", "-5", "2000.01", "Infinity", "1e3", "1.234", "abc", "1,2,3"])
    assert.equal(previewAmountCents(input), null);
  const guest = read("app/donacione/GuestDonationPreview.tsx");
  assert.doesNotMatch(guest, /fetch\(|localStorage|sessionStorage/);
  assert.match(guest, /Pa pagesë · e paruajtur/);
  assert.match(guest, /Pagesat reale nuk janë aktivizuar/);
});
test("dedicated donation page supports guest and authenticated contribution paths", () => {
  const page = read("app/donacione/page.tsx");
  assert.match(page, /getChatGPTUser/);
  assert.match(page, /\/donacione\?menyra=mysafir#kontributi/);
  assert.match(page, /\/portal#contributions/);
  assert.match(page, /return_to=%2Fportal%23contributions/);
  assert.match(page, /index: false/);
  assert.match(page, /Version testimi · pa pagesë reale/);
});
