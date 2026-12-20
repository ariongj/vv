/* eslint-disable react/prop-types -- Test doubles receive the production component's typed props. */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const require = createRequire(import.meta.url);
function load(file, stubs = {}, append = "") {
  const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8") + append;
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", code)(
    (id) =>
      Object.hasOwn(stubs, id) ? stubs[id] : id.startsWith(".") || id.startsWith("@/") ? {} : require(id),
    mod,
    mod.exports,
  );
  return mod.exports;
}
const deadline = load("lib/privacy-deadline.ts").privacyDeadline;
/* The console's modules render with their real shared pieces, so the markup checked is the markup shown. */
function adminStubs() {
  const format = load("lib/format.ts");
  const organization = load("lib/organization.ts");
  const formField = load("app/components/FormField.tsx");
  return {
    "@/lib/format": format,
    "@/lib/organization": organization,
    "@/lib/privacy-deadline": { privacyDeadline: deadline },
    "@/app/api/demo/rules": load("app/api/demo/rules.ts"),
    "../components/FormField": formField,
    "./adminText": load("app/admin/adminText.ts", {
      "@/lib/organization": organization,
      "@/lib/format": format,
    }),
    "./adminApi": load("app/admin/adminApi.ts"),
    "./AdminUi": load("app/admin/AdminUi.tsx", {
      "../components/ShellIcon": load("app/components/ShellIcon.tsx"),
      "../components/Art": load("app/components/Art.tsx"),
    }),
    "./AdminDialog": load("app/admin/AdminDialog.tsx", {
      "../components/FormField": formField,
      "../components/useModalOverlay": load("app/components/useModalOverlay.ts"),
    }),
  };
}
test("privacy deadline is derived from due date, current time and terminal state", () => {
  const now = Date.UTC(2026, 8, 13);
  for (const status of ["open", "in_progress"])
    assert.equal(deadline(status, Date.UTC(2026, 7, 28), now).label, "Me vonesë");
  for (const status of ["completed", "restricted"]) assert.equal(deadline(status, 1, now).overdue, false);
  assert.equal(deadline("open", now, now).overdue, false);
  assert.equal(deadline("open", now - 1, now).overdue, true);
  assert.equal(deadline("open", NaN, now).kind, "unknown");
  assert.equal(deadline("open", 0, now).kind, "unknown");
});
test("CMS fallback is explicit and never invents translated content", () => {
  const { localizedContent } = load("lib/content-language.ts");
  const rows = [
    { id: "a", language: "sq" },
    { id: "b", language: "en" },
  ];
  assert.deepEqual(localizedContent(rows, "sr"), {
    items: [rows[0]],
    language: { requested: "sr", resolved: "sq", fallback: true },
  });
  assert.deepEqual(localizedContent(rows, "English").items, [rows[1]]);
  assert.equal(localizedContent(rows, "Shqip").language.fallback, false);
  assert.equal(localizedContent([], "sr").items.length, 0);
});
test("initial member shell never flashes a fallback identity or membership status", () => {
  const { MemberPortal } = load("app/portal/PortalClient.tsx", {
    // The portal's own data module is the real one: the shell must stay
    // neutral with the actual empty state, not with a stand-in.
    "./portal-data": load("app/portal/portal-data.ts"),
    "../components/useModuleNavigation": { useModuleNavigation: () => ["dashboard", () => {}] },
    "../components/ProductShell": {
      ProductShell: (props) => React.createElement("div", null, props.title, JSON.stringify(props.profile)),
    },
  });
  const html = renderToStaticMarkup(
    React.createElement(MemberPortal, {
      session: { displayName: "Do Not Flash", email: "test@example.com" },
      logoutHref: "/logout",
    }),
  );
  assert.ok(html.includes("Statusi po verifikohet"));
  for (const forbidden of ["Do Not Flash", "Arta", "Pa aplikim", "Anëtar testues"])
    assert.ok(!html.includes(forbidden), forbidden);
});
test("auditor sees review context and no poll creation inputs", () => {
  const { VotingAdmin } = load("app/admin/VotingAdmin.tsx", adminStubs());
  const html = renderToStaticMarkup(
    React.createElement(VotingAdmin, { actorRole: "auditor", onDone: () => {} }),
  );
  assert.ok(html.includes("Kontrolli i votimeve"));
  assert.ok(!html.includes("Pyetja e ballotës"));
  assert.ok(!html.includes("Hap votimin QA"));
});
test("receipt text is truthful and retains reference amount and time", () => {
  const { receiptText } = load("lib/contribution-receipt.ts", { "./format": load("lib/format.ts") });
  const text = receiptText({
    transaction_reference: "QA-TEST",
    amount_cents: 1200,
    status: "simulated",
    created_at: Date.UTC(2026, 8, 13),
  });
  for (const value of [
    "QA-TEST",
    "Shuma: 12,00 €",
    "2026-09-13",
    "nuk është faturë fiskale",
    "Asnjë pagesë reale",
  ])
    assert.ok(text.includes(value));
  // The time is the reader's local time and the status is a phrase, not a code;
  // amount and status read as they do on the receipt page.
  assert.ok(text.includes("2026-09-13 02:00 (ora e Prishtinës)"));
  assert.ok(text.includes("Statusi: Simulim, pa pagesë"));
  assert.ok(!text.includes("EUR"));
  assert.ok(!text.includes("simulated"));
  assert.ok(
    receiptText({
      ...{ transaction_reference: "QA-TEST", amount_cents: 500, status: "simulated" },
      payment_type: "recurring",
      created_at: Date.UTC(2026, 0, 31, 23, 30),
    }).includes("Lloji: Kontribut mujor"),
  );
  // Half past eleven at night in UTC is already the next day in Prishtina.
  assert.ok(
    receiptText({
      transaction_reference: "QA-TEST",
      amount_cents: 500,
      status: "simulated",
      payment_type: "one_time",
      created_at: Date.UTC(2026, 0, 31, 23, 30),
    }).includes("2026-02-01 00:30"),
  );
});
test("privacy rows label the actual overdue case and not just its process status", () => {
  const { PrivacyAdmin } = load("app/admin/PrivacyAdmin.tsx", adminStubs());
  const html = renderToStaticMarkup(
    React.createElement(PrivacyAdmin, {
      items: [
        {
          id: "case",
          reference_number: "QA-CASE",
          status: "in_progress",
          request_type: "correction",
          due_at: Date.UTC(2026, 7, 28),
        },
      ],
      canAct: false,
      action: async () => ({ ok: true, status: 200, data: {} }),
    }),
  );
  // The row's own deadline says it is late, not only a filter or a total.
  assert.match(html, /class="deadline-overdue">Me vonesë/);
});
