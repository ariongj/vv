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

test("a field's hint and error keep their own colours inside the portal's application card", () => {
  const qa = readFileSync(new URL("../app/qa-ready.css", import.meta.url), "utf8");
  // The card greys its paragraphs with a selector of specificity (0,1,1), which loads after globals.css and
  // outweighs .form-field-error; the field's own texts are left out of it, and :where() keeps its weight as it
  // was for every other paragraph of the card.
  assert.match(
    qa,
    /\.application-tracker p:not\(:where\(\.form-field-hint, \.form-field-error\)\) \{[^}]*color: var\(--muted\)/,
  );
  for (const rule of qa.matchAll(/([^{}]*\.application-tracker[^{}]*)\{([^}]*)\}/g))
    if (/(^|[\s,])p\s*(,|$)/.test(rule[1].trim()) && /(^|;)\s*color:/.test(rule[2]))
      assert.fail(`a rule colours every paragraph of the card, field errors included: ${rule[1].trim()}`);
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

test("a summary link focuses its field without changing the address", () => {
  // The portal and the console read the hash to choose a module; following
  // the link as an anchor would leave the form and what was typed in it.
  const tree = FormErrorSummary({
    title: "Kontrollo fushat e shënuara.",
    problems: [
      { fieldId: "idea-title", message: "Shkruaj titullin e idesë." },
      { fieldId: "idea-visibility", message: "Zgjidh kush e lexon idenë." },
    ],
  });
  const links = [];
  const collect = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(collect);
    if (node.type === "a") links.push(node);
    collect(node.props?.children);
  };
  collect(tree);
  assert.equal(links.length, 2);

  const focused = [];
  const control = (id) => ({
    id,
    matches: () => true,
    scrollIntoView: () => {},
    focus: () => focused.push(id),
  });
  const radio = control("idea-visibility-team");
  const fieldset = {
    id: "idea-visibility",
    matches: () => false,
    querySelector: () => radio,
    scrollIntoView: () => {},
    focus: () => focused.push("idea-visibility"),
  };
  const elements = { "idea-title": control("idea-title"), "idea-visibility": fieldset };
  const previous = globalThis.document;
  globalThis.document = { getElementById: (id) => elements[id] ?? null };
  try {
    let prevented = 0;
    for (const link of links) link.props.onClick({ preventDefault: () => (prevented += 1) });
    assert.equal(prevented, 2, "the hash stays as it is");
    assert.deepEqual(
      focused,
      ["idea-title", "idea-visibility-team"],
      "a fieldset passes focus to its control",
    );
    // A field that is not on the page leaves the link to work as an anchor.
    elements["idea-title"] = undefined;
    let missing = 0;
    links[0].props.onClick({ preventDefault: () => (missing += 1) });
    assert.equal(missing, 0);
  } finally {
    globalThis.document = previous;
  }
});
