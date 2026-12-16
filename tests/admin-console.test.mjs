import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

function load(file) {
  const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  new Function("module", "exports", code)(compiled, compiled.exports);
  return compiled.exports;
}
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

const privacy = load("app/api/demo/privacy-rules.ts");
const search = load("app/api/demo/admin-search.ts");
const finance = load("app/api/demo/finance-period.ts");

test("closing or restricting a privacy request needs the words the member reads", () => {
  assert.match(privacy.privacyMessageError("completed", ""), /përgjigjen për anëtarin/);
  assert.match(privacy.privacyMessageError("restricted", "  short "), /arsyen e kufizimit/);
  assert.equal(
    privacy.privacyMessageError("in_progress", ""),
    null,
    "taking a request may go without a message",
  );
  assert.match(privacy.privacyMessageError("in_progress", "ok"), /lëre bosh/);
  assert.equal(privacy.privacyMessageError("completed", "Numri u korrigjua në profil."), null);
  assert.match(privacy.privacyMessageError("completed", "x".repeat(1001)), /1000 shenja/);
  // A completed request is final; restriction can be lifted back into work.
  assert.deepEqual(privacy.PRIVACY_TRANSITIONS.completed, []);
  assert.ok(privacy.PRIVACY_TRANSITIONS.restricted.includes("in_progress"));
  for (const status of ["in_progress", "completed", "restricted"]) {
    const notice = privacy.privacyStatusNotice("PRIV-QA-TEST-0001", status);
    assert.match(notice.title, /PRIV-QA-TEST-0001/);
    assert.ok(notice.body.length > 20);
  }
});

test("privacy notes are either for the member or for the team, never empty", () => {
  assert.equal(privacy.privacyNoteError("answer", "Përgjigje e plotë."), null);
  assert.equal(privacy.privacyNoteError("note", "Shënim i brendshëm."), null);
  assert.match(privacy.privacyNoteError("gossip", "Tekst i mjaftueshëm."), /anëtarit apo/);
  assert.match(privacy.privacyNoteError("answer", "   "), /së paku 8/);
  assert.deepEqual(Object.keys(privacy.CORRECTABLE_FIELDS).sort(), [
    "address",
    "first_name",
    "last_name",
    "phone",
  ]);
});

test("the member's words and identity in a privacy request reach only the privacy role", () => {
  const api = read("app/api/demo/route.ts");
  const start = api.indexOf('if (role === "privacy") {\n      sections.privacyRequests');
  assert.ok(start > 0, "the privacy role has its own projection");
  const auditorProjection = api.slice(start, api.indexOf("if (canSeeOperations)", start));
  assert.match(
    auditorProjection,
    /} else if \(canSeePrivacy\)[\s\S]*NULL AS details\s+FROM demo_privacy_requests r/,
  );
  assert.doesNotMatch(
    auditorProjection.slice(auditorProjection.indexOf("} else if (canSeePrivacy)")),
    /requester_|d\.details|demo_privacy_request_notes/,
    "the auditor projection names no requester column, no text and no history",
  );
  for (const action of ["answer_privacy_request", "correct_privacy_profile", "export_privacy_subject"])
    assert.match(api, new RegExp(`${action}: \\["privacy"\\]`), `${action} belongs to the privacy role`);
});

test("privacy requests follow the Centers of the assignment and are never handled by the person who asked", () => {
  const api = read("app/api/demo/route.ts");
  const start = api.indexOf('const privacyScope = contributionScopeSql(scopedCenters, "r.user_id")');
  assert.ok(start > 0, "the privacy read is limited to the members of the role's Centers");
  const projections = api.slice(start, api.indexOf("if (canSeeOperations)", start));
  // The privacy role, its notes and the auditor all read through the same Center rule.
  assert.equal(projections.match(/\$\{privacyWhere\}/g)?.length, 3);
  const refusal = api.slice(
    api.indexOf("const privacyRequestRefusal = async"),
    api.indexOf("const activeMembership"),
  );
  assert.match(refusal, /requester === userId[\s\S]*code: "own_request"/);
  assert.match(refusal, /contributionScopeSql\(scopedCenters, "\?"\)/);
  for (const action of [
    "update_privacy_request",
    "answer_privacy_request",
    "correct_privacy_profile",
    "export_privacy_subject",
  ]) {
    const handler = api.slice(
      api.indexOf(`if (body.action === "${action}")`),
      api.indexOf("if (body.action ===", api.indexOf(`if (body.action === "${action}")`) + 10),
    );
    assert.match(
      handler,
      /await privacyRequestRefusal\(\w+\.user_id\)/,
      `${action} checks who may handle it`,
    );
  }
});

test("an auditor limited to Centers reads the audit of those Centers", () => {
  const api = read("app/api/demo/route.ts");
  const audit = api.slice(api.indexOf('if (scope === "audit")'), api.indexOf('if (scope === "activation")'));
  assert.match(audit, /role === "auditor" \? centerScope\(adminAccess\.centerIds\) : \[\]/);
  assert.match(audit, /auditScopeSql\(auditCenters, userId\)/);
  assert.match(audit, /"centers"/);
  const adminRead = api.slice(api.indexOf("const auditCenterRule"), api.indexOf("const populationQuery"));
  assert.match(adminRead, /auditScopeSql\(scopedCenters, userId\)/);
  // The finance register follows the same rule as the totals and the exports.
  const finance = api.slice(
    api.indexOf('if (scope === "finance")'),
    api.indexOf('if (scope === "application_history")'),
  );
  assert.match(finance, /contributionScopeSql\(centerScope\(adminAccess\.centerIds\)\)/);
});

test("the focus ring is not the red of an error", () => {
  const theme = read("app/theme.css");
  const ring = /--focus-ring:\s*(#[0-9a-f]{6})/i.exec(theme)?.[1];
  assert.ok(ring);
  assert.match(theme, /--focus:\s*var\(--focus-ring\)/);
});

test("a name is found with or without its diacritics, by any word", () => {
  assert.deepEqual(search.nameSearchWords("Ëndrra Çela-Berishaj"), ["endrra", "cela", "berishaj"]);
  assert.deepEqual(search.nameSearchWords("  ËNDRRA  "), ["endrra"]);
  assert.deepEqual(search.nameSearchWords("%%%"), []);
  assert.equal(search.nameSearchWords("a b c d e f").length, 4, "a search uses at most four words");
  const folded = search.foldedNameSql("name");
  for (const letter of ["Ë", "ë", "Ç", "ç"]) assert.ok(folded.includes(`'${letter}'`), `${letter} is folded`);
  assert.match(folded, /replace\(lower\(/, "the name is lowered after the folding");
  assert.ok(search.looksLikeReference("APL-QA-7K2D"));
  assert.ok(search.looksLikeReference("VV-QA-7K2D"), "a reference issued before APL-QA-");
  assert.ok(search.looksLikeReference("7K2D"));
  assert.ok(search.looksLikeReference("ucuj-wsap"), "a reference copied in lower case");
  assert.equal(search.looksLikeReference("Çela"), false, "a name with Ç is not cut down to a reference");
  assert.equal(search.looksLikeReference("Arta Berisha"), false, "two words are a name");
  assert.equal(search.listOrder("oldest", ["oldest", "newest"], "newest"), "oldest");
  assert.equal(search.listOrder("1; DROP", ["oldest", "newest"], "newest"), "newest");
});

test("an application search never rewrites what was typed and finds names", () => {
  const api = read("app/api/demo/route.ts");
  assert.match(api, /query: searchText,/, "the list echoes the typed search");
  assert.match(api, /scope === "application_history"/);
  assert.match(api, /code: "same_reviewer"/, "a refusal is reopened by someone else");
  assert.match(api, /body\.action === "answer_information_request"/);
  const client = read("app/admin/Applications.tsx");
  assert.doesNotMatch(client, /referenceSearch/, "the console no longer strips names from the search");
});

test("a finance period is a month in Kosovo time, and each file answers its own question", () => {
  // Winter is one hour ahead of UTC, summer two.
  assert.equal(finance.kosovoMidnight(2026, 1, 1), Date.UTC(2025, 11, 31, 23));
  assert.equal(finance.kosovoMidnight(2026, 7, 1), Date.UTC(2026, 5, 30, 22));
  const november = finance.financePeriod("2026-11");
  assert.equal(november.from, Date.UTC(2026, 9, 31, 23));
  assert.equal(november.to, Date.UTC(2026, 10, 30, 23));
  assert.equal(finance.financePeriod("all"), null);
  assert.equal(finance.financePeriod(undefined), null);
  for (const bad of ["2026-13", "nëntor", "2026-1", 202611])
    assert.equal(finance.financePeriod(bad), "invalid");
  const rows = [
    // 23:30 UTC on 30 November is already 1 December in Kosovo.
    {
      transaction_reference: "T-1",
      amount_cents: 1000,
      payment_type: "one_time",
      status: "simulated",
      created_at: Date.UTC(2026, 10, 30, 23, 30),
    },
    {
      transaction_reference: "T-2",
      amount_cents: 550,
      payment_type: "recurring",
      status: "simulated",
      created_at: Date.UTC(2026, 10, 5, 9),
    },
    {
      transaction_reference: "T-3",
      amount_cents: 250,
      payment_type: "recurring",
      status: "simulated",
      created_at: Date.UTC(2026, 10, 5, 10),
    },
  ];
  assert.equal(finance.accountingCsv(rows).split("\n").length, 4, "one line per contribution");
  assert.deepEqual(finance.monthlyCsv(rows).split("\n"), [
    "Muaji,Lloji,Kontribute,Shuma (EUR)",
    "2026-11,Mujor,2,8.00",
    "2026-12,Një herë,1,10.00",
    "Gjithsej,,3,18.00",
  ]);
  assert.deepEqual(finance.dailyCsv(rows).split("\n").slice(1), [
    "2026-11-05,2,8.00,0.00,Jo (simulim)",
    "2026-12-01,1,10.00,0.00,Jo (simulim)",
  ]);
});

test("the console keeps its role in the address and offers a way back in when the session ends", () => {
  const page = read("app/admin/page.tsx");
  assert.match(
    page,
    /chatGPTSignOutPath\("\/login\?mode=admin"\)/,
    "signing out returns to the staff sign-in",
  );
  assert.match(
    page,
    /ROLES\.find\(\(role\) => role === params\.rol\)/,
    "only a known role is read from the address",
  );
  assert.match(page, /access\.roles\.includes\(named\)/, "and only one the account holds");
  const client = read("app/admin/AdminClient.tsx");
  assert.match(client, /url\.searchParams\.set\("rol", next\)/);
  const api = read("app/admin/adminApi.ts");
  assert.match(
    api,
    /response\.status === 401[\s\S]*code: "session_ended"/,
    "a 401 is always a sign-in, never a retry",
  );
  const ui = read("app/admin/AdminUi.tsx");
  assert.match(
    ui,
    /target="_blank"\s+rel="noopener noreferrer"/,
    "sign-in opens beside the work that is kept",
  );
  const dialog = read("app/admin/AdminDialog.tsx");
  assert.match(dialog, /<SessionNotice \/>/, "an open dialog shows the way back in");
  assert.doesNotMatch(dialog, /<header/, "a dialog adds no second banner landmark");
});

test("an idea is answered or closed with words its author reads, through the idea and not a name", () => {
  const route = read("app/api/demo/route.ts");
  const start = route.indexOf('if (body.action === "respond_suggestion")');
  assert.ok(start > 0, "the action exists");
  const handler = route.slice(start, route.indexOf("if (body.action ===", start + 1));
  assert.match(route, /respond_suggestion: \["coordinator"\]/);
  assert.match(handler, /message\.length < 10 \|\| message\.length > 1000/);
  assert.match(handler, /field: "reason"/);
  // The author is reached by the idea's own row; the console's answer never carries a user id. The notice names
  // the idea, so it opens that idea.
  assert.match(
    handler,
    /SELECT \?, user_id, 'Ide', \?, \?, 'idea', \?, \?, NULL FROM demo_suggestions WHERE id = \? AND status = \?/,
  );
  assert.doesNotMatch(handler, /user_id:/);
  assert.match(handler, /scopedCenters/);
  const moderation = read("app/admin/Moderation.tsx");
  assert.match(moderation, /action: "respond_suggestion"/);
  assert.match(moderation, /Jep përgjigje/);
  assert.match(moderation, /Mbyll me arsye/);
  assert.match(moderation, /focusSoon\(`idea-\$\{row\.id\}-state`/);
});

test("a record leads to its own entries in the audit log, and leaving the log forgets them", () => {
  const ui = read("app/admin/AdminUi.tsx");
  assert.match(ui, /export const AuditTrailContext = createContext/);
  assert.match(ui, /Gjurma në audit/);
  const client = read("app/admin/AdminClient.tsx");
  assert.match(
    client,
    /AuditTrailContext\.Provider value=\{roles\[role\]\.modules\.includes\("security"\) \? openAudit : null\}/,
  );
  assert.match(client, /if \(active !== "security" && auditQuery\) setAuditQuery\(""\)/);
  assert.match(
    read("app/admin/Security.tsx"),
    /<AuditLog role=\{role\} key=\{auditQuery\} initialQuery=\{auditQuery\} \/>/,
  );
  for (const [file, query] of [
    ["app/admin/Applications.tsx", "row.reference_number"],
    ["app/admin/PrivacyAdmin.tsx", "row.reference_number"],
    ["app/admin/Events.tsx", "row.title"],
    ["app/admin/Moderation.tsx", "row.title"],
    ["app/admin/CmsAdmin.tsx", "item.title"],
    ["app/admin/Communications.tsx", "row.title"],
  ])
    assert.match(read(file), new RegExp(`<AuditTrailLink query=\\{${query.replace(".", "\\.")}\\}`), file);
});

test("a waiting-list promotion reads in words in the audit details", () => {
  const source = read("app/admin/adminText.ts");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  const stubs = {
    "@/lib/organization": { unitName: (id, fallback = "Njësi e panjohur") => id || fallback },
    "@/lib/format": { formatNumber: String, formatCents: String, formatDateTime: String },
  };
  new Function("require", "module", "exports", code)((id) => stubs[id] ?? {}, compiled, compiled.exports);
  const details = compiled.exports.auditDetails(
    JSON.stringify({ status: "going", fromWaitlist: true, demoOnly: true }),
  );
  assert.deepEqual(details, [
    ["Gjendja e re", "Regjistruar"],
    ["Nga lista e pritjes", "Po"],
  ]);
  assert.deepEqual(compiled.exports.auditDetails(JSON.stringify({ status: "waitlist" })), [
    ["Gjendja e re", "Në listën e pritjes"],
  ]);
});

test("every action and record the server writes to the audit log reads in words in the console", () => {
  const source = read("app/admin/adminText.ts");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  const stubs = {
    "@/lib/organization": { unitName: (id, fallback = "Njësi e panjohur") => id || fallback },
    "@/lib/format": { formatNumber: String, formatCents: String, formatDateTime: String },
  };
  new Function("require", "module", "exports", code)((id) => stubs[id] ?? {}, compiled, compiled.exports);
  const { auditActionLabel, auditTargetLabel } = compiled.exports;

  // What the data API and the sign-in write: helper calls, and actions named inside SQL.
  const writers = [read("app/api/demo/route.ts"), read("lib/account-auth.ts")].join("\n");
  const actions = new Set();
  const targets = new Set();
  // The first argument names the action (sometimes one of two), the second the kind of record.
  for (const [, action, target] of writers.matchAll(/\b(?:recordAudit|audit)\(\s*([^,]+),\s*"([a-z_]+)"/g)) {
    for (const [, name] of action.matchAll(/"([a-z]+\.[a-z_]+)"/g)) actions.add(name);
    targets.add(target);
  }
  for (const [, action, target] of writers.matchAll(/'([a-z]+\.[a-z_]+)', '([a-z_]+)'/g)) {
    actions.add(action);
    targets.add(target);
  }
  for (const outcome of ["answered", "closed"]) actions.add(`suggestion.${outcome}`);
  assert.ok(actions.has("volunteer.interest_withdrawn") && actions.has("application.information_provided"));
  assert.ok(actions.size > 30, `the scan finds the log's actions (${actions.size})`);
  for (const action of actions)
    assert.notEqual(auditActionLabel(action), "Veprim tjetër i regjistruar", `${action} has a label`);
  for (const target of targets)
    assert.notEqual(auditTargetLabel(target), "Objekt tjetër", `${target} has a name`);

  assert.equal(auditActionLabel("volunteer.interest_withdrawn"), "Interes për vullnetarizëm i tërhequr");
  assert.equal(auditActionLabel("volunteer.interest_registered"), "Interes për vullnetarizëm");
  assert.equal(auditTargetLabel("opportunity"), "Mundësi vullnetare");
});
