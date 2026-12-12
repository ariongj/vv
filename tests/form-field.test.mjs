import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

// The component is plain TSX without imports of its own besides React, so it
// can be compiled and rendered here without the bundler.
function loadComponent(path) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  const compiled = { exports: {} };
  new Function("module", "exports", "require", outputText)(compiled, compiled.exports, require);
  return compiled.exports;
}

const { FormField, FormErrorSummary } = loadComponent("app/components/FormField.tsx");
const input = (control) => createElement("input", { ...control, name: "firstName" });

test("a field ties its label, hint and error to the control", () => {
  const html = renderToStaticMarkup(
    createElement(
      FormField,
      {
        id: "apliko-firstName",
        label: "Emri",
        hint: "Si në dokument.",
        error: "Shkruaj emrin.",
        required: true,
      },
      input,
    ),
  );
  assert.match(html, /<label class="form-field-label" for="apliko-firstName">/);
  assert.match(
    html,
    /<input id="apliko-firstName"[^>]*aria-describedby="apliko-firstName-error apliko-firstName-hint"/,
  );
  assert.match(html, /aria-invalid="true"/);
  assert.match(html, /aria-required="true"/);
  assert.match(html, /<p class="form-field-hint" id="apliko-firstName-hint">Si në dokument\.<\/p>/);
  assert.match(html, /<p class="form-field-error" id="apliko-firstName-error">Shkruaj emrin\.<\/p>/);
  assert.match(html, /data-invalid=""/);
});

test("a field without a problem carries no error markup and no invalid state", () => {
  for (const error of [undefined, null, "", false]) {
    const html = renderToStaticMarkup(
      createElement(FormField, { label: "Email", error, optional: true }, input),
    );
    assert.doesNotMatch(html, /aria-invalid|form-field-error|data-invalid|aria-describedby|aria-required/);
    assert.match(html, /<span class="form-field-optional">opsionale<\/span>/);
    const id = html.match(/<label class="form-field-label" for="([^"]+)"/)?.[1];
    assert.ok(id, "a generated id links the label");
    assert.ok(html.includes(`<input id="${id}"`), "the control carries the same id");
  }
});

test("help rendered elsewhere is read with the control, after its error and hint", () => {
  const html = renderToStaticMarkup(
    createElement(
      FormField,
      {
        id: "signin-password",
        label: "Fjalëkalimi",
        hint: "Së paku 12 shenja.",
        error: "Shkruaj fjalëkalimin.",
        describedBy: "signin-password-rules",
      },
      input,
    ),
  );
  assert.match(html, /aria-describedby="signin-password-error signin-password-hint signin-password-rules"/);
  const quiet = renderToStaticMarkup(
    createElement(FormField, { label: "Fjalëkalimi", describedBy: "signin-password-rules" }, input),
  );
  assert.match(quiet, /aria-describedby="signin-password-rules"/);
});

test("an invalid control is marked over the theme's field colours, which load later", () => {
  const globals = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const theme = readFileSync(new URL("../app/theme.css", import.meta.url), "utf8");
  // The theme colours every field with a selector of specificity (0,2,1); the
  // invalid rule needs more, or an invalid field keeps the ordinary border.
  assert.match(
    theme,
    /input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\),\s*select,\s*textarea \{[^}]*border-color/,
  );
  assert.match(
    globals,
    /\.form-field\[data-invalid\] :is\(input, select, textarea\)\[aria-invalid="true"\] \{[^}]*border-color: var\(--accent-ink\)/,
  );
});

test("the summary announces every problem and links to its field", () => {
  const empty = renderToStaticMarkup(
    createElement(FormErrorSummary, { title: "Kontrollo fushat.", problems: [] }),
  );
  assert.equal(empty, "");

  const html = renderToStaticMarkup(
    createElement(FormErrorSummary, {
      title: "Kontrollo fushat e shënuara.",
      problems: [{ fieldId: "apliko-firstName", message: "Shkruaj emrin." }, { message: "Lidhja dështoi." }],
    }),
  );
  assert.match(html, /^<div class="form-error-summary" role="alert" tabindex="-1">/);
  assert.match(html, /<a href="#apliko-firstName">Shkruaj emrin\.<\/a>/);
  assert.match(html, /<li>Lidhja dështoi\.<\/li>/);
  // Order is carried by position alone: a plain list, never a numbered one.
  assert.doesNotMatch(html, /<ol/);
});
