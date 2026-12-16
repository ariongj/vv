// The command palette in the console: the other roles of the account are
// offered as the console's role switch offers them, and the descriptions of the
// modules promise only what the modules do.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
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
  // No reconciliation, no real imports, no consent check on portal delivery.
  assert.doesNotMatch(source, /pajtim|importet me pako|pëlqim të verifikuar/);
  // The calendar the events hint names is a real view of the events module: its segment and its month grid.
  const events = read("app/portal/MemberEvents.tsx");
  assert.match(events, /"Kalendari"/);
  assert.match(events, /className="pt-month"/);
  assert.equal(
    modules.moduleMeta("admin", "finance").hint,
    "Regjistri i kontributeve vullnetare dhe eksportet",
  );
  assert.equal(modules.moduleMeta("admin", "population").hint, "Kapaciteti dhe planet e thata të importit");
  assert.equal(
    modules.moduleMeta("admin", "communications").hint,
    "Njoftime në portal; email, SMS dhe push vetëm si provë",
  );
  assert.equal(modules.moduleMeta("member", "events").hint, "Kalendari i takimeve dhe regjistrimet e tua");
  // The requests have their own module; the profile no longer promises them.
  assert.equal(modules.moduleMeta("member", "requests").hint, "Bëj një kërkesë dhe ndiq përgjigjen e ekipit");
  assert.equal(modules.moduleMeta("member", "requests").icon, "clipboard");
  assert.doesNotMatch(modules.moduleMeta("member", "privacy").hint, /kërkesa/i);
  // The events module's own subtitle makes the same promise as its palette line.
  const portal = read("app/portal/PortalClient.tsx");
  assert.match(portal, /events: \["Ngjarjet", "Shiko kalendarin e takimeve dhe regjistrimet e tua\."\]/);
});

/** Loads a source file with the real files it imports, as the portal's render tests do; stubs replace only what is named. */
function loadWithImports(file, stubs = {}) {
  const root = path.resolve(import.meta.dirname, "..");
  const cache = new Map();
  function resolve(from, id) {
    const base = id.startsWith("@/") ? path.join(root, id.slice(2)) : path.resolve(path.dirname(from), id);
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")])
      if (existsSync(candidate) && !candidate.endsWith(path.sep)) return candidate;
    throw new Error(`Cannot resolve ${id} from ${from}`);
  }
  function loadFile(absolute) {
    if (cache.has(absolute)) return cache.get(absolute).exports;
    const mod = { exports: {} };
    cache.set(absolute, mod);
    const code = ts.transpileModule(readFileSync(absolute, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText;
    new Function("require", "module", "exports", code)(
      (id) => {
        if (Object.hasOwn(stubs, id)) return stubs[id];
        if (id.startsWith(".") || id.startsWith("@/")) return loadFile(resolve(absolute, id));
        return require(id);
      },
      mod,
      mod.exports,
    );
    return mod.exports;
  }
  return loadFile(path.join(root, file));
}

/** The palette as it shows once this has been typed into its field. */
function searched(commands, query) {
  const typed = { ...React, useState: (initial) => React.useState(initial === "" ? query : initial) };
  const Palette = load("app/components/CommandPalette.tsx", {
    react: typed,
    "./shellModules": modules,
    "./ShellIcon": { ShellIcon: () => null },
    "./useModalOverlay": { useModalOverlay: () => {} },
  }).CommandPalette;
  return renderToStaticMarkup(React.createElement(Palette, { commands, onClose: () => {} }));
}

test("the palette finds an item a screen adds, by its title and by its words", () => {
  const item = {
    id: "event-qa-1",
    group: "Takimet",
    label: "Takim provë me banorët",
    hint: "Nesër · e enjte, 17 dhjetor, ora 18:00 · Salla TEST e Pikës",
    keywords: "Salla TEST e Pikës Pika Dardani",
    icon: "calendar",
    run: () => {},
  };
  const other = { ...item, id: "event-qa-2", label: "Kafe provë me vullnetarët", keywords: "Qendra Pejë" };
  const eventsModule = {
    id: "module-events",
    group: "Modulet",
    label: "Ngjarjet",
    icon: "calendar",
    run: () => {},
  };
  const commands = [eventsModule, item, other];

  const byTitle = searched(commands, "takim prove");
  assert.match(
    byTitle,
    /<strong>Takim provë me banorët<\/strong><small>Nesër · e enjte, 17 dhjetor, ora 18:00/,
  );
  assert.match(byTitle, />Takimet</);
  assert.doesNotMatch(byTitle, /Kafe provë|<strong>Ngjarjet</);
  assert.doesNotMatch(byTitle, /Asgjë nuk përputhet/);
  // A word of the organiser finds it too, though it is not in the title.
  const byOrganiser = searched(commands, "Dardani");
  assert.match(byOrganiser, /Takim provë me banorët/);
  assert.doesNotMatch(byOrganiser, /Kafe provë/);
  assert.match(searched(commands, "fjalë që nuk ekziston"), /Asgjë nuk përputhet me «fjalë që nuk ekziston»/);

  // An item kept for the search is not listed while the field is empty, and is found once its title is typed.
  const quiet = { ...other, searchOnly: true };
  const empty = searched([eventsModule, item, quiet], "");
  assert.match(empty, /Takim provë me banorët/);
  assert.doesNotMatch(empty, /Kafe provë/);
  assert.match(searched([eventsModule, item, quiet], "kafe"), /<strong>Kafe provë me vullnetarët<\/strong>/);
});

test("the shell lists a screen's items after the modules, and an item closes the palette before it opens", () => {
  let listed = [];
  const opened = { overlay: [], item: [] };
  // The shell as it renders with the palette open; the palette double keeps what it was given.
  const paletteOpen = {
    ...React,
    useState: (initial) => {
      const [value, set] = React.useState(initial === "none" ? "palette" : initial);
      return [value, initial === "none" ? (next) => opened.overlay.push(next) : set];
    },
  };
  const { ProductShell } = load("app/components/ProductShell.tsx", {
    react: paletteOpen,
    "./AccountMenu": { AccountMenu: () => null },
    "./CommandPalette": {
      CommandPalette: ({ commands }) => {
        listed = commands;
        return null;
      },
    },
    "./LogoutControl": {
      LogoutControl: () => null,
      LogoutFailureNotice: () => null,
      logoutMessage: () => "",
      signOut: async () => {},
    },
    "./ShellIcon": { ShellIcon: () => null },
    "./SiteChrome": { ConceptBar: () => null, ProvisionalMark: () => null },
    "./shellModules": modules,
    "./useModalOverlay": { useModalOverlay: () => {} },
  });
  const shell = (commands) =>
    renderToStaticMarkup(
      React.createElement(
        ProductShell,
        {
          variant: "member",
          active: "dashboard",
          onChange: () => {},
          nav: [
            { id: "dashboard", label: "Përmbledhja", short: "Kreu" },
            { id: "events", label: "Ngjarjet", short: "Ngjarje" },
          ],
          title: "Portali yt",
          subtitle: "",
          profile: { initials: "AT", name: "Arta Test", role: "Anëtar testues · aktiv" },
          logoutHref: "/logout",
          commands,
        },
        null,
      ),
    );

  shell([
    {
      id: "poll-qa-1",
      group: "Votimet",
      label: "Voto: Vendi i takimit",
      icon: "ballot",
      run: () => opened.item.push("poll-qa-1"),
    },
  ]);
  assert.deepEqual(
    listed.map((command) => command.group),
    ["Modulet", "Modulet", "Votimet", "Veprime", "Veprime", "Veprime", "Veprime"],
  );
  listed.find((command) => command.id === "poll-qa-1").run();
  assert.deepEqual(opened, { overlay: ["none"], item: ["poll-qa-1"] });

  // Without items, as in the console, the palette holds the modules and the actions only.
  shell(undefined);
  assert.ok(listed.every((command) => ["Modulet", "Veprime"].includes(command.group)));
  assert.doesNotMatch(read("app/admin/AdminClient.tsx"), /commands=/);
});

test("the portal offers the member's meetings, open votes and unfinished requests, and nothing else", () => {
  const { portalCommands, PALETTE_EVENTS } = loadWithImports("app/portal/paletteCommands.ts");
  // Wednesday 16 December 2026, 10:00 in Prishtina.
  const now = Date.UTC(2026, 11, 16, 9);
  const hour = 3_600_000;
  const day = 24 * hour;
  const event = (id, title, at, fields = {}) => ({
    id,
    title,
    description: "Takim provë me të dhëna fiktive.",
    location: "Salla TEST e Qendrës",
    event_date: at,
    visibility: "public",
    capacity: 20,
    target_unit_id: "center-prishtina",
    ...fields,
  });
  const events = [
    event("event-later", "Kafe provë me vullnetarët", now + 3 * day),
    event("event-over", "Takim provë që mbaroi", now - 5 * hour),
    event("event-now", "Mbledhje provë e Qendrës", now - hour),
    event("event-dardani", "Takim provë me banorët", now + day + 8 * hour, {
      location: "Salla TEST e Pikës",
      target_unit_id: "point-prishtina-dardani",
    }),
    event("event-far", "Punëtori provë e dimrit", now + 20 * day, { location: "" }),
  ];
  const poll = (id, title, fields = {}) => ({
    id,
    title,
    description: "",
    ballot_type: "secret",
    result_visibility: "after_close",
    status: "open",
    closes_at: now + day + 8 * hour,
    has_voted: 0,
    results_available: 0,
    ...fields,
  });
  const polls = [
    poll("poll-open", "Vendi i takimit të dhjetorit"),
    poll("poll-voted", "Orari i takimeve", { has_voted: 1 }),
    poll("poll-past", "Tema e janarit", { closes_at: now - hour }),
    poll("poll-closed", "Tema e shkurtit", { status: "closed" }),
  ];
  const request = (id, reference, type, status, created) => ({
    id,
    reference_number: reference,
    request_type: type,
    status,
    created_at: now - created * day,
  });
  const requests = [
    request("req-old", "PRV-QA-TEST-0001", "export", "completed", 9),
    request("req-open", "PRV-QA-TEST-0002", "correction", "open", 2),
    request("req-kept", "PRV-QA-TEST-0003", "contact", "restricted", 4),
  ];
  const calls = [];
  const commands = portalCommands(
    { events, rsvps: [{ event_id: "event-dardani", status: "going" }], polls, requests, now },
    {
      openEvent: (id) => calls.push(["event", id]),
      openPoll: (id) => calls.push(["poll", id]),
      openRequest: (reference) => calls.push(["request", reference]),
    },
  );
  const summary = commands.map((command) => [command.group, command.label, command.hint]);
  assert.deepEqual(summary, [
    ["Takimet", "Mbledhje provë e Qendrës", "Sot · e mërkurë, 16 dhjetor, ora 09:00 · Salla TEST e Qendrës"],
    ["Takimet", "Takim provë me banorët", "Nesër · e enjte, 17 dhjetor, ora 18:00 · Salla TEST e Pikës"],
    ["Takimet", "Kafe provë me vullnetarët", "e shtunë, 19 dhjetor, ora 10:00 · Salla TEST e Qendrës"],
    ["Takimet", "Punëtori provë e dimrit", "e martë, 5 janar, ora 10:00 · Vendi njoftohet më vonë"],
    ["Votimet", "Voto: Vendi i takimit të dhjetorit", "Mbyllet nesër në orën 18:00"],
    ["Kërkesat", "Korrigjim i të dhënave", "PRV-QA-TEST-0002"],
    ["Kërkesat", "Pyetje për privatësinë", "PRV-QA-TEST-0003"],
  ]);
  // The nearest meetings show as the palette opens; the later ones are found by a search.
  assert.equal(PALETTE_EVENTS, 3);
  assert.deepEqual(
    commands.filter((command) => command.searchOnly).map((command) => command.id),
    ["event-event-far"],
  );
  for (const command of commands) command.run();
  assert.deepEqual(calls, [
    ["event", "event-now"],
    ["event", "event-dardani"],
    ["event", "event-later"],
    ["event", "event-far"],
    ["poll", "poll-open"],
    ["request", "PRV-QA-TEST-0002"],
    ["request", "PRV-QA-TEST-0003"],
  ]);

  // What the walkthrough typed: a word of the organiser, and the member's own registrations.
  const { icon, hint, keywords } = modules.moduleMeta("member", "events");
  const eventsModule = {
    id: "module-events",
    group: "Modulet",
    label: "Ngjarjet",
    icon,
    hint,
    keywords,
    run: () => {},
  };
  const dardani = searched([eventsModule, ...commands], "Dardani");
  assert.match(dardani, /<strong>Takim provë me banorët<\/strong>/);
  assert.doesNotMatch(dardani, /Asgjë nuk përputhet/);
  const mine = searched([eventsModule, ...commands], "regjistrimet e mia");
  assert.match(mine, /<strong>Ngjarjet<\/strong>/);
  assert.match(mine, /<strong>Takim provë me banorët<\/strong>/);
  assert.doesNotMatch(mine, /Kafe provë|Mbledhje provë/);
  // A meeting far ahead is not listed at first, and a search by its title finds it.
  assert.doesNotMatch(searched(commands, ""), /Punëtori provë/);
  assert.match(searched(commands, "punetori"), /<strong>Punëtori provë e dimrit<\/strong>/);

  // An account that may not vote is offered no ballot, and nothing is built before the account is read.
  const portal = read("app/portal/PortalClient.tsx");
  assert.match(portal, /polls: data\.hasActiveMembership \? \(voting\?\.polls \?\? \[\]\) : \[\]/);
  assert.match(portal, /const paletteItems = profileReady\s*\?\s*portalCommands\(/);
  assert.match(portal, /commands=\{paletteItems\}/);
});
