// The command palette in the console: the other roles of the account are
// offered as the console's role switch offers them, and the descriptions of the
// modules promise only what the modules do.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
function load(file, stubs = {}) {
  const code = ts.transpileModule(read(file), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", code)(
    (id) => (Object.hasOwn(stubs, id) ? stubs[id] : require(id)),
    mod,
    mod.exports,
  );
  return mod.exports;
}

const modules = load("app/components/shellModules.ts");
const palette = () =>
  load("app/components/CommandPalette.tsx", {
    "./shellModules": modules,
    "./ShellIcon": { ShellIcon: () => null },
    "./useModalOverlay": { useModalOverlay: () => {} },
  }).CommandPalette;

/** Renders the palette as it opens inside a console whose role switch holds these roles. */
function openInConsole(options, current) {
  class FakeSelect {}
  const roleSwitch = Object.assign(Object.create(FakeSelect.prototype), {
    value: current,
    options: options.map(([value, text]) => ({ value, text })),
  });
  globalThis.HTMLSelectElement = FakeSelect;
  globalThis.document = { getElementById: (id) => (id === modules.ROLE_SWITCH_ID ? roleSwitch : null) };
  try {
    return renderToStaticMarkup(React.createElement(palette(), { commands: [], onClose: () => {} }));
  } finally {
    delete globalThis.document;
    delete globalThis.HTMLSelectElement;
  }
}

test("a coordinator who also holds Financa finds the switch to it, and nobody else is offered it", () => {
  const both = openInConsole(
    [
      ["coordinator", "Koordinim · kombëtar"],
      ["finance", "Financa · kombëtare"],
    ],
    "coordinator",
  );
  assert.match(both, /Kalo te roli Financa · kombëtare/);
  assert.match(both, /Hap Financat: regjistri i kontributeve dhe eksportet/);
  assert.doesNotMatch(both, /Kalo te roli Koordinim/, "the role in use is not offered");
  assert.match(both, />Rolet</);
  // "fin" matches the command the way the palette searches: label, hint and words.
  const words = modules.searchKey(`Kalo te roli Financa · kombëtare ${modules.roleMeta("finance").keywords}`);
  assert.ok(words.split(/\s+/).some((word) => word.startsWith("fin")));
  assert.equal(modules.roleHref("finance"), "/admin?rol=finance#finance");
  assert.equal(modules.roleHref("privacy"), "/admin?rol=privacy#privacy");
  assert.equal(modules.roleHref("auditor"), "/admin?rol=auditor#security");
  assert.equal(modules.roleHref("coordinator"), "/admin?rol=coordinator");

  const coordinatorOnly = openInConsole([["coordinator", "Koordinim · kombëtar"]], "coordinator");
  assert.doesNotMatch(
    coordinatorOnly,
    /Kalo te roli|>Rolet</,
    "a role the account does not hold is never offered",
  );
  // Outside the console (the member portal) there is no role switch and nothing to offer.
  const portal = renderToStaticMarkup(React.createElement(palette(), { commands: [], onClose: () => {} }));
  assert.doesNotMatch(portal, /Kalo te roli/);
  // Every role the console knows has its command, and the role switch the palette reads is the console's own.
  for (const role of ["coordinator", "finance", "privacy", "auditor"])
    assert.ok(modules.roleMeta(role), role);
  assert.equal(modules.roleMeta("toString"), null);
  const console = read("app/admin/AdminClient.tsx");
  assert.match(console, /id="admin-role"/);
  assert.equal(modules.ROLE_SWITCH_ID, "admin-role");
  assert.match(console, /\{allowedRoles\.map\(\(key\) => \(\s*<option value=\{key\} key=\{key\}>/);
});

test("a palette description names only what its module offers", () => {
  const source = read("app/components/shellModules.ts");
  // No reconciliation, no real imports, no consent check on portal delivery, no calendar view.
  assert.doesNotMatch(source, /pajtim|importet me pako|pëlqim të verifikuar|Kalendari/);
  assert.equal(
    modules.moduleMeta("admin", "finance").hint,
    "Regjistri i kontributeve vullnetare dhe eksportet",
  );
  assert.equal(modules.moduleMeta("admin", "population").hint, "Kapaciteti dhe planet e thata të importit");
  assert.equal(
    modules.moduleMeta("admin", "communications").hint,
    "Njoftime në portal; email, SMS dhe push vetëm si provë",
  );
  assert.equal(modules.moduleMeta("member", "events").hint, "Takimet e ardhshme dhe regjistrimet e tua");
  // The events module's own subtitle makes the same promise as its palette line, without a calendar.
  const portal = read("app/portal/PortalClient.tsx");
  assert.match(portal, /events: \["Ngjarjet", "Shiko takimet e ardhshme dhe regjistrimet e tua\."\]/);
  assert.doesNotMatch(portal, /kalendarin/);
});
