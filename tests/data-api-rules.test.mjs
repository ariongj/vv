import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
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

const rules = load("app/api/demo/rules.ts");

test("a pledge made with the application counts against the yearly ceiling", () => {
  assert.equal(rules.ANNUAL_CONTRIBUTION_CEILING_EUR, 2000);
  assert.equal(rules.MONTHLY_PLEDGE_MAXIMUM_EUR, 166);
  for (const amount of [0, 5, 12, 20, 166, "166", undefined, null, ""])
    assert.equal(rules.pledgeError(amount, "monthly"), null, String(amount));
  for (const amount of [0, 2000, "2000"]) assert.equal(rules.pledgeError(amount, "one_time"), null);
  // Twelve payments of this amount would pass the ceiling.
  for (const amount of [167, 500, 2000]) assert.match(rules.pledgeError(amount, "monthly"), /166 € në muaj/);
  for (const amount of [2001, -1])
    assert.match(rules.pledgeError(amount, "one_time"), /ndërmjet 0 € dhe 2\.000 €/);
  // Whole euro amounts only: no fractions, exponents written as text, booleans or lists.
  for (const amount of [1.5, "1.5", "1e3", "12abc", true, [5], {}, Number.NaN, Infinity])
    assert.match(rules.pledgeError(amount, "one_time"), /euro të plota/, String(amount));
  assert.equal(rules.pledgeAmount("20"), 20);
  assert.equal(rules.pledgeAmount(undefined), 0);
});

test("simulated contribution amounts are exact cents", () => {
  assert.equal(rules.contributionCents(12), 1200);
  assert.equal(rules.contributionCents(10.5), 1050);
  assert.equal(rules.contributionCents("10,50"), 1050);
  assert.equal(rules.contributionCents("1988"), 198800);
  assert.equal(rules.contributionCents(0.1 + 0.2), 30);
  for (const amount of [10.005, "abc", "", null, undefined, true, [5], "1e3", Infinity])
    assert.equal(rules.contributionCents(amount), null, String(amount));
});

test("phone numbers are checked, and SMS or phone contact needs one", () => {
  for (const phone of ["", "+383 44 000 000", "044 123 456", "+383 (44) 123-456", "0049 170 1234567"])
    assert.equal(rules.phoneError(phone), null, phone);
  for (const phone of [
    "nuk kam telefon!!! abc",
    "12345",
    "+383 44",
    "++383 44 123 456",
    "44 123 +456 789",
    "1".repeat(16),
    "044 123 456 abc",
  ])
    assert.match(rules.phoneError(phone), /numër telefoni të vlefshëm/, phone);
  assert.equal(rules.channelPhoneError(["email", "push"], ""), null);
  assert.equal(rules.channelPhoneError(["sms"], "+383 44 000 000"), null);
  assert.match(rules.channelPhoneError(["sms"], ""), /SMS ose telefonata/);
  assert.match(rules.channelPhoneError(["phone"], "abc"), /SMS ose telefonata/);
});

test("each identifier mistake has its own message", () => {
  for (const value of [
    "",
    "TEST-ABCD",
    "test-qa2026",
    "VV-QA-1234",
    "VV-DEMO-1234",
    "TEST-ABCDEFGHIJKLMNOPQRST",
  ])
    assert.equal(rules.testIdentifierError(value), null, value);
  assert.match(rules.testIdentifierError("ABC-12345"), /duhet të fillojë me TEST- ose VV-QA-/);
  // A value that has the prefix must never be told to add the prefix.
  for (const value of ["TEST-1", "TEST-ABC", "VV-QA-12"]) {
    assert.match(rules.testIdentifierError(value), /shumë i shkurtër/, value);
    assert.doesNotMatch(rules.testIdentifierError(value), /duhet të fillojë/, value);
  }
  assert.match(rules.testIdentifierError("TEST-ABCDEFGHIJKLMNOPQRSTU"), /shumë i gjatë/);
  assert.match(rules.testIdentifierError("TEST-AB CD"), /pa hapësira/);
});

test("names need letters and stay within the stored length", () => {
  for (const name of ["Arta", "Çlirim", "Anë-Marie", "O'Neil", "O’Neil", "Lë", "J. R. Tolkien", "Ane\u0308"])
    assert.equal(rules.personNameError(name, "Emri"), null, name);
  // Digits are never part of a name, and the sentence no longer offers them.
  for (const name of ["Tester-3F9A2C", "Arta 2", "Ana_Maria"]) {
    assert.equal(
      rules.personNameError(name, "Emri"),
      "Emri mund të përmbajë vetëm shkronja, hapësira, pikë, apostrof ose vizë.",
      name,
    );
  }
  assert.doesNotMatch(rules.personNameError("Arta 2", "Mbiemri"), /shifr/);
  assert.equal(rules.personNameError("-Arta", "Mbiemri"), "Mbiemri duhet të fillojë me shkronjë.");
  assert.match(rules.personNameError("A", "Emri"), /Emri duhet të ketë së paku dy shkronja/);
  assert.match(rules.personNameError("", "Mbiemri"), /Mbiemri duhet të ketë së paku dy shkronja/);
  assert.match(rules.personNameError("12345", "Emri"), /së paku dy shkronja/);
  assert.match(rules.personNameError("B".repeat(81), "Mbiemri"), /më së shumti 80 shenja/);
  assert.match(rules.personNameError("<b>Ana</b>", "Emri"), /vetëm shkronja/);
});

test("a secret ballot needs a group large enough to hide a single choice", () => {
  assert.equal(rules.SECRET_BALLOT_MINIMUM_ELECTORATE, 5);
  for (const voters of [5, 6, 5000]) assert.equal(rules.secretBallotElectorateError("secret", voters), null);
  for (const voters of [0, 1, 4]) {
    const message = rules.secretBallotElectorateError("secret", voters);
    assert.match(message, /së paku 5 anëtarë/);
    assert.ok(message.includes(`Kjo audiencë ka ${voters}.`));
  }
  // An identified vote hides nothing, so its group may be of any size.
  for (const voters of [0, 1, 4]) assert.equal(rules.secretBallotElectorateError("identified", voters), null);
  const route = readFileSync(new URL("../app/api/demo/route.ts", import.meta.url), "utf8");
  assert.match(route, /secretBallotElectorateError\(ballotType, Number\(expected\?\.count \?\? 0\)\)/);
});

test("activation inputs are normalised and explained per field", () => {
  assert.equal(rules.normalizeMemberNumber(" vv-qa-02481 "), "VV-QA-02481");
  // The retired prefix leads to the record that was renamed with it.
  assert.equal(rules.normalizeMemberNumber("vv-demo-02481"), "VV-QA-02481");
  assert.equal(rules.memberNumberError(rules.normalizeMemberNumber("VV-DEMO-02481")), null);
  assert.equal(rules.normalizeMemberNumber(42), "");
  assert.equal(rules.memberNumberError("VV-QA-02481"), null);
  assert.equal(rules.memberNumberError("VV-QA-M-7K3M9XQ2"), null);
  for (const value of ["ABC", "VV-QA-", "VV-QA-1", "VV-DEMO-02481", "VV-QA-02481;DROP"])
    assert.match(rules.memberNumberError(value), /fillon me VV-QA-/, value);
  assert.match(rules.memberNumberError(""), /Shkruaj numrin/);
  // An application reference is named as one, whether it carries the current
  // APL-QA- beginning or the VV-QA- of references issued before.
  for (const value of ["APL-QA-AB12-CD34", "VV-QA-AB12-CD34", "VV-QA-2026-A81F"]) {
    assert.equal(rules.isApplicationReference(value), true, value);
    assert.match(rules.memberNumberError(value), /referencë aplikimi, jo numër anëtari/, value);
  }
  assert.equal(rules.isApplicationReference(" apl-qa-ab12-cd34 "), true, "typed in lower case");
  assert.match(
    rules.memberNumberError(rules.normalizeMemberNumber(" apl-qa-ab12-cd34 ")),
    /referencë aplikimi/,
  );
  for (const value of ["VV-QA-02481", "VV-QA-M-7K3M9XQ2", "VV-QA-M-AB12-CD34", "APL-QA-AB12"])
    assert.equal(rules.isApplicationReference(value), false, value);
  // A search finds a reference whichever fixed beginning was copied.
  assert.equal(rules.applicationReferenceCode("APL-QA-AB12-CD34"), "AB12-CD34");
  assert.equal(rules.applicationReferenceCode("VV-QA-AB12"), "AB12");
  assert.equal(rules.applicationReferenceCode("AB12-CD34"), "AB12-CD34");
  assert.equal(rules.registryEmailError("arta.berisha@demo.example.com"), null);
  assert.equal(rules.registryEmailError("arta@example.com"), null);
  assert.match(rules.registryEmailError("arta@gmail.com"), /@example\.com/);
  assert.match(rules.registryEmailError("arta@notexample.com"), /@example\.com/);
  assert.match(rules.registryEmailError("arta"), /adresë emaili të plotë/);
  assert.match(rules.registryEmailError(""), /Shkruaj emailin/);
});

test("record identifiers are bounded single tokens", () => {
  for (const id of ["app-3f1c", "qa-activity-v27-event-1", "volunteer-welcome", "eligibility-poll:1"])
    assert.equal(rules.isRecordId(id), true, id);
  for (const id of ["", "a b", "x".repeat(121), 42, null, undefined, "id\n", "<x>"])
    assert.equal(rules.isRecordId(id), false, String(id));
});

test("new references are short, readable and collision-checked", () => {
  const runtime = readFileSync(new URL("../lib/demo-db.ts", import.meta.url), "utf8");
  const alphabet = /REFERENCE_ALPHABET = "([^"]+)"/.exec(runtime)[1];
  // No characters that are confused when read aloud or copied by hand.
  assert.doesNotMatch(alphabet, /[01OIL]/);
  assert.equal(new Set(alphabet).size, alphabet.length);
  assert.match(runtime, /export async function uniqueReference/);
  assert.match(runtime, /SELECT 1 AS taken FROM \$\{table\} WHERE \$\{column\} = \?/);
  const api = readFileSync(new URL("../app/api/demo/route.ts", import.meta.url), "utf8");
  // Applications take APL-QA-, which no member number begins with.
  assert.equal(rules.APPLICATION_REFERENCE_PREFIX, "APL-QA");
  assert.match(api, /uniqueReference\(APPLICATION_REFERENCE_PREFIX, "demo_membership_applications"/);
  assert.doesNotMatch(api, /uniqueReference\("VV-QA", "demo_membership_applications"/);
  for (const [prefix, table] of [
    ["ACT-QA", "demo_activation_requests"],
    ["PRIV-QA", "demo_privacy_requests"],
    ["QA-TX", "demo_contributions"],
    ["VOTA", "demo_poll_receipts"],
  ])
    assert.match(api, new RegExp(`uniqueReference\\("${prefix}", "${table}"`));
  // The participation code is written in the language of the interface. Codes
  // issued earlier as RECEIPT-… stay as they are, so nothing may read the prefix.
  assert.doesNotMatch(api, /uniqueReference\("RECEIPT"/);
  const sources = ["app", "lib"].flatMap((folder) =>
    readdirSync(new URL(`../${folder}/`, import.meta.url), { recursive: true })
      .filter((name) => /\.(ts|tsx|mjs)$/.test(name))
      .map((name) => [
        `${folder}/${name}`,
        readFileSync(new URL(`../${folder}/${name}`, import.meta.url), "utf8"),
      ]),
  );
  for (const [name, text] of sources)
    assert.doesNotMatch(
      text,
      /["'`/^]RECEIPT-|["'`/^]VOTA-/,
      `${name} reads a participation code by its prefix`,
    );
});

test("a log entry depends on the record as it was read, never on the clock", () => {
  const api = readFileSync(new URL("../app/api/demo/route.ts", import.meta.url), "utf8");
  const handler = (action) => {
    const start = api.indexOf(`if (body.action === "${action}")`);
    assert.ok(start > 0, action);
    const next = api.indexOf("if (body.action ===", start + 1);
    return api.slice(start, next === -1 ? undefined : next);
  };
  // Two requests can read the same record and carry the same millisecond. A
  // condition that compares a timestamp then lets the request that changed
  // nothing write its entry too, so no condition may rest on one.
  assert.doesNotMatch(api, /EXISTS \(SELECT 1 FROM demo_\w+ WHERE[^)]*updated_at = \?/);
  // The conditional entry is written before the record changes, under the
  // condition of the change itself: inside one transaction both see the same
  // record, so both happen or neither does.
  for (const [action, entry, condition, change] of [
    [
      "publish_content",
      "'cms.content_published'",
      "WHERE id = ? AND version = ? AND status != 'published')",
      "UPDATE demo_content_items SET status = 'published', updated_at = ? WHERE id = ? AND version = ? AND status != 'published'",
    ],
    [
      "update_privacy_request",
      "'privacy.request_updated'",
      "WHERE EXISTS (SELECT 1 FROM demo_privacy_requests WHERE id = ? AND status = ?)",
      "UPDATE demo_privacy_requests SET status = ?, updated_at = ? WHERE id = ? AND status = ?",
    ],
    [
      "cancel_event",
      "'event.cancelled'",
      'const unchanged = "EXISTS (SELECT 1 FROM demo_admin_events WHERE id = ? AND status = ?)"',
      "UPDATE demo_admin_events SET status = 'cancelled', cancel_reason = ?, updated_at = ? WHERE id = ? AND status = ?",
    ],
    [
      "respond_suggestion",
      "INSERT INTO demo_audit_logs",
      'const unchanged = "EXISTS (SELECT 1 FROM demo_suggestions WHERE id = ? AND status = ?)"',
      "UPDATE demo_suggestions SET status = ?, response_text = ?, responded_at = ?, updated_at = ? WHERE id = ? AND status = ?",
    ],
    [
      "create_content_version",
      "INSERT INTO demo_content_versions",
      "WHERE EXISTS (SELECT 1 FROM demo_content_items WHERE id = ? AND version = ?)",
      "version = ?, updated_at = ? WHERE id = ? AND version = ?",
    ],
  ]) {
    const source = handler(action);
    const written = source.indexOf(entry),
      guarded = source.indexOf(condition),
      changed = source.indexOf(change);
    assert.ok(
      written > 0 && guarded > 0 && changed > 0,
      `${action}: entry, condition and change are present`,
    );
    assert.ok(written < changed, `${action}: the entry is written before the record changes`);
  }
});

test("a name search tries the letters outside ASCII in both cases", () => {
  assert.deepEqual(rules.caseVariants("ber"), ["ber"]);
  assert.deepEqual(rules.caseVariants("ëndr"), ["ëndr", "Ëndr"]);
  assert.deepEqual(rules.caseVariants("ÇELA"), ["çELA", "ÇELA"]);
  assert.deepEqual(rules.caseVariants("ëç").sort(), ["ëç", "ëÇ", "Ëç", "ËÇ"].sort());
  // Only the first four such letters vary, so a long term stays a short query.
  assert.equal(rules.caseVariants("ëëëëëë").length, 16);
  assert.equal(rules.caseVariants("").length, 1);
  const route = readFileSync(new URL("../app/api/demo/route.ts", import.meta.url), "utf8");
  assert.match(route, /caseVariants\(memberSearch\)/);
});

test("a secret ballot with fewer than five ballots shows only how many were cast", () => {
  const polls = [
    { id: "few", ballot_type: "secret" },
    { id: "many", ballot_type: "secret" },
    { id: "open-ballot", ballot_type: "identified" },
    { id: "none", ballot_type: "secret" },
  ];
  const votes = [
    { poll_id: "few", option_id: "a", vote_count: 2 },
    { poll_id: "few", option_id: "b", vote_count: 1 },
    { poll_id: "many", option_id: "a", vote_count: 4 },
    { poll_id: "many", option_id: "b", vote_count: 1 },
    { poll_id: "open-ballot", option_id: "a", vote_count: 1 },
  ];
  const shown = rules.withholdSmallSecretTallies(polls, votes);
  assert.deepEqual(shown.polls[0], {
    id: "few",
    ballot_type: "secret",
    results_withheld: 1,
    ballots_cast: 3,
  });
  assert.deepEqual(shown.polls.slice(1), polls.slice(1), "other polls are passed through unchanged");
  assert.deepEqual(
    shown.votes.map((vote) => vote.poll_id),
    ["many", "many", "open-ballot"],
  );
  const route = readFileSync(new URL("../app/api/demo/route.ts", import.meta.url), "utf8");
  assert.equal(
    route.match(/withholdSmallSecretTallies\(polls\.results, pollVotes\.results\)/g)?.length,
    2,
    "both the member and the administration reads hold back small tallies",
  );
  assert.doesNotMatch(route, /pollVotes: pollVotes\.results/);
  const portal = readFileSync(new URL("../app/portal/Voting.tsx", import.meta.url), "utf8");
  assert.match(
    portal,
    /poll\.results_withheld \?[\s\S]*?poll\.ballots_cast[\s\S]*?: totalVotes === 0/,
    "the portal gives the number of ballots, not 'no votes', when the tally is held back",
  );
  const console_ = readFileSync(new URL("../app/admin/VotingAdmin.tsx", import.meta.url), "utf8");
  assert.match(
    console_,
    /withheld\s*\?\s*Number\(poll\.ballots_cast/,
    "the console counts ballots from the server",
  );
  assert.match(
    console_,
    /countsVisible && withheld \?/,
    "the console shows no count by option for a held-back tally",
  );
});

test("the console offers the corrective coordinator actions with a recorded reason", () => {
  const source = (file) => readFileSync(new URL(`../app/admin/${file}`, import.meta.url), "utf8");
  const cms = source("CmsAdmin.tsx");
  assert.match(cms, /action: "unpublish_content"/, "content can be withdrawn from the console");
  assert.match(
    cms,
    /reason=\{\{\s*label: "Arsyeja e tërheqjes",\s*hint: [^\n]*\s*minLength: 10/,
    "a withdrawal asks for its reason",
  );
  const voting = source("VotingAdmin.tsx");
  assert.match(voting, /action: "close_poll"/, "a poll can be closed early from the console");
  assert.match(
    voting,
    /reason=\{\{\s*label: "Arsyeja e mbylljes së hershme",\s*hint: [^\n]*\s*minLength: 10/,
    "an early close asks for its reason",
  );
  assert.match(cms, /Boolean\(item\.live_version\) &&/, "withdrawal is offered only while something is live");
  const events = source("Events.tsx");
  assert.match(
    events,
    /action: "publish_event", eventId: row\.id, updatedAt: row\.updated_at/,
    "the console publishes only the draft it shows",
  );
  const route = readFileSync(new URL("../app/api/demo/route.ts", import.meta.url), "utf8");
  assert.match(
    route,
    /closes_at = \$\{closeMoment\}/,
    "an early close never records a closing time before a ballot it accepted",
  );
  assert.match(route, /SELECT MAX\(consumed_at\) \+ 1 FROM demo_poll_eligibility WHERE poll_id = \?/);
  assert.match(
    events,
    /action: target \? "edit_event" : "create_event"/,
    "a draft event is edited in place; a copy is still a new draft",
  );
  assert.match(
    events,
    /row\.status === "draft" &&[^}]*\}[^}]*\}[^}]*\}[^}]*Ndrysho draftin/,
    "only drafts offer editing",
  );
});

test("results held for an audit are accepted only when another auditor can release them", () => {
  const route = readFileSync(new URL("../app/api/demo/route.ts", import.meta.url), "utf8");
  const session = readFileSync(new URL("../app/chatgpt-auth.ts", import.meta.url), "utf8");
  const createPoll = route.slice(
    route.indexOf('body.action === "create_poll"'),
    route.indexOf('body.action === "vote"'),
  );
  assert.match(
    createPoll,
    /resultVisibility === "after_audit" && !anotherStaffMemberHolds\(user, "auditor", centerId\)/,
  );
  assert.match(createPoll, /code: "second_auditor_unavailable"/);
  // The builder is told whether to offer the rule at all.
  assert.match(route, /resultRules: \{ afterClose: true, afterAudit \}/);
  // The Node runtime signs in a single administrator principal.
  const holds = session.slice(session.indexOf("export function anotherStaffMemberHolds"));
  assert.match(holds, /if \(isHostingerRuntime\(\)\) return false;/);
  assert.match(holds, /if \(email\.toLowerCase\(\) === ownEmail\) return false;/);
});

test("the Centers of an assignment limit every role, and national planning needs a national role", () => {
  const route = readFileSync(new URL("../app/api/demo/route.ts", import.meta.url), "utf8");
  assert.match(
    route,
    /function centerScope\(centerIds: string\[\]\) \{\s*return centerIds\.includes\("\*"\) \? \[\] : centerIds;/,
  );
  assert.doesNotMatch(route, /role === "coordinator" && scopedCenters\.length/);
  // Finance reads and exports follow the contributor's Center.
  assert.equal((route.match(/contributionScopeSql\(scopedCenters\)/g) || []).length, 2);
  const plan = route.slice(route.indexOf('body.action === "create_population_plan"'));
  assert.match(
    plan,
    /if \(scopedCenters\.length\)\s*return fail\(\s*403,[\s\S]*?code: "national_role_required"/,
  );
  assert.match(route, /if \(!scopedCenters\.length\)\s*sections\.dataOperations =/);
  // An auditor limited to Centers releases only their polls.
  assert.match(route, /creator_user_id != \?\$\{releaseScopeSql\}/);
});

test("the portal and the wizard share one yearly ceiling and one monthly rule", () => {
  assert.equal(rules.yearlyCents(16600, "monthly"), 199_200);
  assert.equal(rules.yearlyCents(16600, "one_time"), 16600);
  assert.equal(rules.pledgeError(167, "monthly"), rules.MONTHLY_LIMIT_MESSAGE);
  const route = readFileSync(new URL("../app/api/demo/route.ts", import.meta.url), "utf8");
  const simulate = route.slice(
    route.indexOf('body.action === "simulate_contribution"'),
    route.indexOf('body.action === "update_preferences"'),
  );
  assert.match(
    simulate,
    /amount > MONTHLY_PLEDGE_MAXIMUM_EUR \* 100\)\s*return fail\(422, MONTHLY_LIMIT_MESSAGE/,
  );
  // The insert itself checks the ceiling, counting the application's pledge too.
  assert.match(simulate, /WHERE \? \+ \$\{usage\.sql\} \+ \$\{usage\.pledgeSql\} <= \?/);
  assert.match(simulate, /yearlyCents\(amount, cadence\)/);
  // In the other order, the pledge of an application is held to what the portal contributions left.
  const apply = route.slice(
    route.indexOf('body.action === "submit_application"'),
    route.indexOf('body.action === "activate_membership"'),
  );
  assert.match(apply, /const usage = ceilingUsage\(/);
  assert.match(apply, /if \(yearlyCents\(contribution \* 100, cadence\) > remainingCents\)/);
  assert.match(apply, /field: "contribution",\s*code: "annual_ceiling"/);
  // A contribution recorded at the same moment cannot slip past that read: the application row checks the
  // ceiling itself, every other write of the transaction exists only beside it, and nothing written is refused.
  assert.match(
    apply,
    /SELECT \?, \?, 'submitted', \?, \?, \?, \?, \?, \?\s*WHERE \? = 0 OR \? \+ \$\{usage\.sql\} \+ \$\{usage\.pledgeSql\} <= \?/,
  );
  const transaction = apply.slice(
    apply.indexOf("const filed = "),
    apply.indexOf("filedRows = applicationRow"),
  );
  assert.doesNotMatch(transaction, /VALUES \(/, "no write of the transaction stands without the application");
  assert.equal(transaction.match(/(?:WHERE|AND) \$\{filed\}/g)?.length, 8, "each follow-up write is keyed");
  assert.match(apply, /if \(!filedRows\) return ceilingRefusal\(await contributedCents\(\)\)/);
  // Reopening a refused application counts its pledge again, held to what the contributions of its year left.
  const review = route.slice(
    route.indexOf('body.action === "review_application"'),
    route.indexOf('body.action === "review_activation"'),
  );
  assert.match(review, /if \(previous\.status === "declined" && previous\.auth_user_id\) \{/);
  assert.match(review, /'\$\.voluntaryContribution', \$\{room\}/);
  assert.match(review, /WHERE id = \? AND decision_token = \? AND \$\{room\} < \$\{pledged\}/);
  assert.match(
    review,
    /COALESCE\(json_extract\(safe_demo_payload, '\$\.pledgeBeforeReconsideration'\), \$\{pledged\}\)/,
  );
  assert.match(route, /THEN amount_cents \* 12 ELSE amount_cents END/);
  assert.match(route, /json_extract\(a\.safe_demo_payload, '\$\.voluntaryContribution'\)/);
  // The refusal is written by the shared rules, not by the handler.
  assert.match(simulate, /error: annualCeilingMessage\(cadence, remainingCents, pledgeCents\)/);
  assert.doesNotMatch(simulate, /do ta kalonte kufirin/);
});

test("the contribution form caps a monthly amount and words its refusals as the server does", () => {
  const format = load("lib/format.ts");
  for (const cents of [0, 1, 5, 99, 100, 800, 4166, 16600, 100000, 123456, 199200, 200000])
    assert.equal(rules.formatEuroCents(cents), format.formatCents(cents), String(cents));
  // A twelfth of what is left, in whole cents, and never above the monthly maximum.
  assert.equal(rules.monthlyRoomCents(200_000), 16_600);
  assert.equal(rules.monthlyRoomCents(60_000), 5_000);
  assert.equal(rules.monthlyRoomCents(50_000), 4_166);
  assert.equal(rules.monthlyRoomCents(800), 66);
  assert.equal(rules.monthlyRoomCents(-5), 0);
  assert.equal(
    rules.annualCeilingMessage("one_time", 800, 0),
    "Ky kontribut do ta kalonte kufirin vjetor QA prej 2.000 €. Këtë vit mund të shtosh edhe 8 €.",
  );
  assert.equal(
    rules.annualCeilingMessage("monthly", 50_000, 0),
    "Ky kontribut mujor paguhet dymbëdhjetë herë dhe do ta kalonte kufirin vjetor QA prej 2.000 €. Këtë vit mund të shtosh edhe 500 €, pra më së shumti 41,66 € në muaj.",
  );
  // Less than 1 € a month fits: the rest can only be added once.
  assert.match(rules.annualCeilingMessage("monthly", 800, 0), /8 €, por vetëm si kontribut i njëhershëm\.$/);
  assert.equal(
    rules.annualCeilingMessage("one_time", 0, 200_000),
    "Kufiri vjetor QA prej 2.000 € është arritur për këtë vit. Në këtë kufi llogaritet edhe kontributi prej 2.000 € i premtuar në aplikim.",
  );
  const form = readFileSync(new URL("../app/portal/Contributions.tsx", import.meta.url), "utf8");
  assert.match(form, /const monthlyCents = monthlyRoomCents\(remainingCents\);/);
  assert.match(form, /const roomCents = cadence === "monthly" \? monthlyCents : remainingCents;/);
  // The checks run in the server's order: the monthly maximum, then what is
  // left of the year, so the same amount never gets two different refusals.
  assert.match(
    form,
    /if \(cadence === "monthly" && cents > MONTHLY_PLEDGE_MAXIMUM_EUR \* 100\) \{\s*setAmountError\(MONTHLY_LIMIT_MESSAGE\);\s*return null;\s*\}\s*if \(cents > roomCents\) \{\s*setAmountError\(annualCeilingMessage\(cadence, remainingCents, annualPledgeCents\)\);/,
  );
  const server = readFileSync(new URL("../app/api/demo/route.ts", import.meta.url), "utf8");
  const handler = server.slice(server.indexOf('body.action === "simulate_contribution"'));
  assert.ok(
    handler.indexOf("MONTHLY_LIMIT_MESSAGE") < handler.indexOf("annualCeilingMessage("),
    "the server checks the monthly maximum before the yearly ceiling",
  );
  // The hint names the monthly cap, says a monthly amount counts twelve times,
  // and says when only a one-off amount still fits.
  assert.match(form, /deri në \$\{formatCents\(monthlyCents\)\} në muaj\. \$\{COUNTS_TWELVE_TIMES\}/);
  assert.match(
    form,
    /COUNTS_TWELVE_TIMES = "Një shumë mujore llogaritet dymbëdhjetë herë në kufirin vjetor\."/,
  );
  assert.match(form, /që mund të shtohen vetëm si kontribut i njëhershëm/);
  assert.match(form, /disabled=\{value \* 100 > roomCents\}/);
  // The total includes the pledge, and the label says so.
  assert.match(form, /përfshirë \$\{formatCents\(annualPledgeCents\)\} të premtuara në aplikim/);
  assert.doesNotMatch(form, /Kjo shumë e kalon kufirin vjetor/);
  const portal = readFileSync(new URL("../app/portal/PortalClient.tsx", import.meta.url), "utf8");
  assert.match(portal, /annualPledgeCents=\{data\.annualPledgeCents\}/);
});

test("the administrator principal of the Node runtime never acts as a member", () => {
  const route = readFileSync(new URL("../app/api/demo/route.ts", import.meta.url), "utf8");
  const gate = route.indexOf('user.authMethod === "hostinger-admin" && MEMBER_ACTIONS.has(body.action)');
  assert.ok(gate > 0 && gate < route.indexOf('if (body.action === "submit_application")'));
  // Every action is either administrative or one a member does for themselves.
  const handled = new Set([...route.matchAll(/body\.action === "([a-z_]+)"/g)].map((match) => match[1]));
  const permissions = route.slice(
    route.indexOf("const adminPermissions"),
    route.indexOf("};", route.indexOf("const adminPermissions")),
  );
  const administrative = new Set([...permissions.matchAll(/^ {2}([a-z_]+): \[/gm)].map((match) => match[1]));
  const memberList = route.slice(
    route.indexOf("const MEMBER_ACTIONS"),
    route.indexOf("]);", route.indexOf("const MEMBER_ACTIONS")),
  );
  const member = new Set([...memberList.matchAll(/"([a-z_]+)"/g)].map((match) => match[1]));
  for (const action of handled) assert.ok(administrative.has(action) || member.has(action), action);
});

test("a place freed by a cancellation is logged for the guest who takes it", () => {
  const route = readFileSync(new URL("../app/api/demo/route.ts", import.meta.url), "utf8");
  const start = route.indexOf('if (requestedStatus === "cancelled")');
  const batch = route.slice(start, route.indexOf("} else {", start));
  // The promotion, its log entry and its notice are one batch keyed on the same token.
  const promote = batch.indexOf("UPDATE demo_rsvps SET status = ?, updated_at = ?");
  const logged = batch.indexOf(
    "SELECT 'audit-' || lower(hex(randomblob(16))), user_id, 'event.rsvp_changed'",
  );
  const settle = batch.indexOf("UPDATE demo_rsvps SET status = 'going' WHERE event_id = ? AND status = ?");
  assert.ok(
    promote > 0 && logged > promote && settle > logged,
    "logged between the promotion and its settling",
  );
  assert.match(batch, /status: "going", fromWaitlist: true/);
  // The cancellation is logged first, so the promotion is the newest word for the promoted guest.
  assert.match(batch, /stamp \+ 1/);
});

test("a notice names the item it is about, and a new poll tells only the voters on its frozen list", () => {
  const route = readFileSync(new URL("../app/api/demo/route.ts", import.meta.url), "utf8");
  const db = readFileSync(new URL("../lib/demo-db.ts", import.meta.url), "utf8");
  assert.match(
    db,
    /addMissingColumns\("demo_notifications", \{\s*target_unit_id: "TEXT",\s*target_type: "TEXT",\s*target_id: "TEXT",?\s*\}\)/,
  );
  // The member reads what each notice is about.
  assert.match(
    route,
    /SELECT id, notification_type, title, body, target_unit_id, target_type, target_id, created_at, read_at FROM demo_notifications WHERE user_id = \?/,
  );
  const action = (name) => {
    const start = route.indexOf(`body.action === "${name}"`);
    return route.slice(start, route.indexOf("\n  if (body.action === ", start + 1));
  };
  // Each notice is written by an action that already records itself in the audit log.
  for (const [name, type, id] of [
    ["rsvp", "event", "eventId"],
    ["cancel_event", "event", "eventId"],
    ["respond_suggestion", "idea", "suggestionId"],
    ["update_privacy_request", "privacy_request", "requestId"],
    ["answer_privacy_request", "privacy_request", "requestId"],
    ["correct_privacy_profile", "privacy_request", "requestId"],
  ]) {
    const source = action(name);
    const insert = source.slice(source.indexOf("INSERT INTO demo_notifications"));
    assert.match(insert, /target_type, target_id, created_at, read_at\)/, name);
    assert.match(insert, new RegExp(`'${type}', \\?, \\?, NULL`), name);
    const binds = insert.match(/\.bind\(([\s\S]*?)\n\s*\)/)?.[1] ?? "";
    assert.match(binds, new RegExp(`\\b${id},\\s*now,`), `${name}: the item, then the time`);
  }
  // The new poll's notice reads the list frozen just before it, in the same batch, and holds no choice.
  const createPoll = route.slice(
    route.indexOf('body.action === "create_poll"'),
    route.indexOf('body.action === "vote"'),
  );
  const eligibility = createPoll.indexOf("INSERT OR IGNORE INTO demo_poll_eligibility");
  const notice = createPoll.indexOf("INSERT INTO demo_notifications");
  const optionsInsert = createPoll.indexOf("INSERT INTO demo_poll_options");
  assert.ok(eligibility > 0 && notice > eligibility && optionsInsert > notice, "right after the frozen list");
  assert.match(createPoll, /FROM demo_poll_eligibility e WHERE e\.poll_id = \?`/);
  assert.match(createPoll, /`Votim i ri: \$\{title\}`/);
  assert.match(createPoll, /`Ke të drejtë vote\. Votimi mbyllet më \$\{formatDateTime\(closesAt\)\}\.\$\{/);
  assert.match(createPoll, /ballotType === "secret" \? " Vota është e fshehtë\." : ""/);
  assert.match(createPoll, /centerId \?\? "national",\s*id,\s*now,\s*id,\s*\)/);
  assert.doesNotMatch(
    createPoll.slice(notice, createPoll.indexOf("...options.map", notice)),
    /option/i,
    "the notice names no option",
  );
  // The size of the frozen list is still read from the eligibility statement.
  assert.match(createPoll, /const eligibilityCount = Number\(results\[1\]\.meta\.changes \?\? 0\);/);
});

test("choices from a list are accepted only from the list the interface offers", () => {
  const source = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  // The wizard offers the server's list of countries, imported, never a copy that could drift from it.
  const model = source("app/apliko/wizard-model.ts");
  const steps = source("app/apliko/WizardSteps.tsx");
  for (const file of [model, steps])
    assert.match(file, /import \{[^}]*\bRESIDENCE_COUNTRIES\b[^}]*\} from "@\/app\/api\/demo\/rules";/);
  assert.match(
    steps,
    /\{RESIDENCE_COUNTRIES\.map\(\(item\) => \(\s*<option key=\{item\}>/,
    "wizard countries",
  );
  assert.match(
    model,
    /oneOf\(RESIDENCE_COUNTRIES, source\.country\)/,
    "a restored answer keeps a listed country",
  );
  assert.doesNotMatch(model, /\bCOUNTRIES = \[/);
  for (const country of rules.RESIDENCE_COUNTRIES)
    for (const file of [model, steps])
      assert.ok(!file.includes(`"${country}"`), `no copy of the country ${country}`);
  // The portal offers the server's own lists, imported, never a copy that could drift from them.
  const ideas = source("app/portal/Ideas.tsx");
  assert.match(ideas, /import \{[^}]*\bIDEA_CATEGORIES\b[^}]*\} from "@\/app\/api\/demo\/rules";/);
  assert.match(ideas, /\{IDEA_CATEGORIES\.map\(\(item\) => \(\s*<option key=\{item\}>/, "idea categories");
  assert.match(
    ideas,
    /oneOf\(IDEA_CATEGORIES, draft\.category\)/,
    "a restored draft keeps a listed category",
  );
  for (const category of rules.IDEA_CATEGORIES)
    assert.ok(!ideas.includes(`"${category}"`), `no copy of the category ${category}`);
  const volunteer = source("app/portal/Volunteer.tsx");
  assert.match(
    volunteer,
    /import \{[^}]*\bVOLUNTEER_OPPORTUNITY_IDS\b[^}]*\} from "@\/app\/api\/demo\/rules";/,
  );
  assert.match(volunteer, /const details: Record<OpportunityId, Opportunity> = \{/);
  assert.match(
    volunteer,
    /const opportunities = VOLUNTEER_OPPORTUNITY_IDS\.map\(\(id\) => \(\{ id, \.\.\.details\[id\] \}\)\);/,
  );
  // Every id the server accepts has a description, and nothing else does.
  const described = [...volunteer.matchAll(/^ {2}"(volunteer-[a-z-]+)": \{$/gm)].map((match) => match[1]);
  assert.deepEqual(described, [...rules.VOLUNTEER_OPPORTUNITY_IDS], "volunteer opportunities");
  assert.doesNotMatch(volunteer, /id: "volunteer-/, "no list of ids of its own");
  // The shared module stays safe for the browser: it imports nothing.
  assert.doesNotMatch(source("app/api/demo/rules.ts"), /^import /m);
  assert.equal(rules.oneOf(rules.RESIDENCE_COUNTRIES, "Kosovë"), true);
  assert.equal(rules.oneOf(rules.RESIDENCE_COUNTRIES, "kosovë"), false);
  assert.equal(rules.oneOf(rules.POPULATION_BATCH_SIZES, "5000"), false);
  assert.equal(rules.oneOf(rules.POPULATION_BATCH_SIZES, 5000), true);
  const route = source("app/api/demo/route.ts");
  assert.match(route, /if \(!oneOf\(RESIDENCE_COUNTRIES, country\)\)/);
  assert.match(route, /if \(!oneOf\(IDEA_CATEGORIES, category\)\)/);
  assert.match(route, /if \(!oneOf\(VOLUNTEER_OPPORTUNITY_IDS, opportunityId\)\)/);
  // The plan name is text or nothing; an object is refused instead of stored as "[object Object]".
  assert.doesNotMatch(route, /String\(body\.sourceLabel/);
  assert.match(route, /const labelInput = textInput\(body\.sourceLabel\)/);
  assert.match(route, /typeof targetRows !== "number"/);
});

test("a volunteer interest can be withdrawn, and the portal shows only current interests", () => {
  const source = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const route = source("app/api/demo/route.ts");
  const handler = route.slice(
    route.indexOf('if (body.action === "volunteer_interest")'),
    route.indexOf('if (body.action === "simulate_contribution")'),
  );
  // The flag is a true boolean, and only the request that changes the row logs the change.
  assert.match(handler, /typeof body\.withdraw !== "boolean"\)\s*return fail\(422,[^)]*field: "withdraw"/);
  assert.match(
    handler,
    /SET status = 'withdrawn', updated_at = \?\s*WHERE user_id = \? AND opportunity_id = \? AND status != 'withdrawn'/,
  );
  assert.match(
    handler,
    /if \(!withdrawn\.meta\.changes\)[\s\S]*?existing: true[\s\S]*?recordAudit\("volunteer\.interest_withdrawn"/,
  );
  // Expressing interest again turns the kept row back.
  assert.match(
    handler,
    /DO UPDATE SET status = 'interested'[\s\S]*?WHERE demo_volunteer_interests\.status != 'interested'/,
  );
  const portal = source("app/portal/Volunteer.tsx");
  assert.match(portal, /interests\.filter\(\(item\) => item\.status === "interested"\)/);
  assert.match(portal, /"Tërhiq interesin"/);
  assert.doesNotMatch(portal, /thuaja koordinatorit/);
  assert.match(source("app/portal/PortalClient.tsx"), /\.\.\.\(withdraw \? \{ withdraw: true \} : \{\}\)/);
});
