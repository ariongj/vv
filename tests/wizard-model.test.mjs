import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

// The wizard's model is plain TypeScript without React, so it runs here as it
// runs in the browser, together with the shared rules it imports.
const loaded = new Map();
function load(file) {
  if (loaded.has(file)) return loaded.get(file);
  const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  loaded.set(file, compiled.exports);
  const requireModule = (specifier) => {
    assert.ok(specifier.startsWith("@/"), `unexpected import ${specifier}`);
    return load(`${specifier.slice(2)}.ts`);
  };
  new Function("module", "exports", "require", code)(compiled, compiled.exports, requireModule);
  loaded.set(file, compiled.exports);
  return compiled.exports;
}

const model = load("app/apliko/wizard-model.ts");

const complete = {
  ...model.initialForm,
  municipality: "Prishtinë",
  pointId: "point-prishtina-dardani",
  firstName: "Vera",
  lastName: "Testi",
  birthDay: "7",
  birthMonth: "5",
  birthYear: "1990",
  terms: true,
  declaration: true,
  politicalDataConsent: true,
  codeConsent: true,
};
const fields = (problems) => problems.map((problem) => problem.field);

test("the wizard has six named steps and each one has its own address", () => {
  assert.deepEqual(
    model.STEPS.map((step) => step.label),
    ["Të dhënat", "Qendra", "Komunikimi", "Kontributi", "Deklaratat", "Rishikimi"],
  );
  assert.equal(new Set(model.STEPS.map((step) => step.slug)).size, model.STEPS.length);
  assert.equal(model.stepIndexFromHash("#komunikimi"), model.stepIndexOf("channels"));
  assert.equal(model.stepIndexFromHash("#diçka-tjetër"), -1);
  // No name, description or message of a step counts or ranks.
  for (const step of model.STEPS)
    assert.doesNotMatch(
      `${step.label} ${step.description} ${step.saved} ${step.edit}`,
      /\d|Hapi|Tre |Katër /,
    );
});

test("each step names its own problems, field by field, before the person moves on", () => {
  assert.deepEqual(fields(model.stepProblems("personal", model.initialForm)), [
    "firstName",
    "lastName",
    "birthDay",
  ]);
  assert.deepEqual(model.stepProblems("personal", complete), []);
  // A day the month does not have belongs to the day; a person too young belongs to the year.
  const impossible = model.stepProblems("personal", { ...complete, birthDay: "31", birthMonth: "2" });
  assert.deepEqual(fields(impossible), ["birthDay"]);
  assert.match(impossible[0].message, /nuk ekziston/);
  const young = model.stepProblems("personal", {
    ...complete,
    birthYear: String(new Date().getFullYear() - 5),
  });
  assert.deepEqual(fields(young), ["birthYear"]);
  assert.match(young[0].message, /16/);
  assert.deepEqual(fields(model.stepProblems("personal", { ...complete, birthMonth: "13" })), ["birthMonth"]);
  // Every part that is wrong is named at once: an impossible day in a year too recent shows both problems.
  const recent = String(new Date().getFullYear() - 5);
  const both = model.stepProblems("personal", {
    ...complete,
    birthDay: "31",
    birthMonth: "2",
    birthYear: recent,
  });
  assert.deepEqual(fields(both), ["birthDay", "birthYear"]);
  assert.match(both[0].message, /nuk ekziston/);
  assert.match(both[1].message, /16/);
  assert.deepEqual(
    fields(
      model.stepProblems("personal", { ...complete, birthDay: "40", birthMonth: "13", birthYear: recent }),
    ),
    ["birthDay", "birthMonth", "birthYear"],
  );
  // A year is only blamed when no date the other parts allow would pass: the month decides at the edge.
  const edge = new Date().getFullYear() - 16;
  assert.deepEqual(
    fields(
      model.stepProblems("personal", {
        ...complete,
        birthDay: "45",
        birthMonth: "1",
        birthYear: String(edge),
      }),
    ),
    ["birthDay"],
  );
  assert.deepEqual(
    fields(model.stepProblems("personal", { ...complete, birthDay: "", birthMonth: "", birthYear: "1990" })),
    ["birthDay", "birthMonth"],
  );
  assert.deepEqual(fields(model.stepProblems("personal", { ...complete, birthYear: "90" })), ["birthYear"]);
  // The optional identifier is checked only when something was typed.
  assert.deepEqual(fields(model.stepProblems("personal", { ...complete, personalNumber: "1234567890" })), [
    "personalNumber",
  ]);
  assert.deepEqual(model.stepProblems("personal", { ...complete, personalNumber: "test-qa2026" }), []);

  // Nobody starts in a Qendra or a Pika they did not choose.
  assert.equal(model.initialForm.municipality, "");
  assert.equal(model.initialForm.pointId, "");
  assert.deepEqual(fields(model.stepProblems("center", model.initialForm)), ["municipality"]);
  assert.deepEqual(fields(model.stepProblems("center", { ...complete, pointId: "" })), ["pointId"]);
  assert.deepEqual(model.stepProblems("center", complete), []);
  assert.deepEqual(fields(model.stepProblems("center", { ...complete, pointId: "point-gjetiu" })), [
    "pointId",
  ]);

  // SMS or phone calls need a number; the portal and email do not.
  const withSms = { ...complete, channels: { ...complete.channels, sms: true } };
  assert.deepEqual(model.stepProblems("channels", complete), []);
  assert.deepEqual(fields(model.stepProblems("channels", withSms)), ["phone"]);
  assert.deepEqual(model.stepProblems("channels", { ...withSms, phone: "+383 44 123 456" }), []);
  assert.deepEqual(fields(model.stepProblems("channels", { ...complete, phone: "nuk kam" })), ["phone"]);

  // "No contribution" and the ready amounts need nothing; another amount is checked against the yearly ceiling.
  assert.deepEqual(model.stepProblems("contribution", complete), []);
  assert.deepEqual(model.stepProblems("contribution", { ...complete, amount: "20" }), []);
  const custom = { ...complete, amount: "custom", cadence: "monthly" };
  assert.deepEqual(fields(model.stepProblems("contribution", custom)), ["custom"]);
  assert.deepEqual(fields(model.stepProblems("contribution", { ...custom, custom: "0" })), ["custom"]);
  assert.match(model.stepProblems("contribution", { ...custom, custom: "900" })[0].message, /166 €/);
  assert.deepEqual(model.stepProblems("contribution", { ...custom, custom: "900", cadence: "one_time" }), []);
  // "2,50" is refused with the reason; it never turns into 250 € by losing the comma.
  assert.equal(model.amountText("2,50"), "2,50");
  assert.equal(model.amountText("25 €"), "25 ");
  const cents = model.stepProblems("contribution", { ...custom, custom: "2,50" });
  assert.deepEqual(fields(cents), ["custom"]);
  assert.match(cents[0].message, /euro të plota[\s\S]*Donacionet/);
  assert.equal(model.contributionAmount({ amount: "custom", custom: "2,50" }), null);
  assert.equal(model.answersFromDraft({ custom: "2,50" }).custom, "2,50");
  assert.equal(model.yearlyContribution({ ...custom, custom: "25" }), 300);
  assert.equal(model.yearlyContribution({ ...custom, custom: "25", cadence: "one_time" }), 25);

  // Each confirmation is asked on its own and reported on its own.
  assert.deepEqual(fields(model.stepProblems("declarations", model.initialForm)), [
    "terms",
    "declaration",
    "politicalDataConsent",
    "codeConsent",
  ]);
  assert.deepEqual(fields(model.stepProblems("declarations", { ...complete, codeConsent: false })), [
    "codeConsent",
  ]);
});

test("nothing is sent while a step still has a problem", () => {
  assert.equal(model.firstIncompleteStep(complete), null);
  const missing = model.firstIncompleteStep({ ...complete, terms: false });
  assert.equal(missing.index, model.DECLARATIONS_INDEX);
  assert.deepEqual(fields(missing.problems), ["terms"]);
  // The earliest step with a problem wins, wherever the person stands.
  assert.equal(model.firstIncompleteStep({ ...complete, lastName: "", terms: false }).index, 0);
});

test("the request names the account it was filled in for and matches what the review shows", () => {
  const payload = model.applicationPayload(
    {
      ...complete,
      personalNumber: " test-qa2026 ",
      phone: "+383  44 123 456",
      channels: { email: true, sms: true, phone: false, push: false },
    },
    "vera@example.com",
  );
  assert.equal(payload.action, "submit_application");
  assert.equal(payload.accountEmail, "vera@example.com");
  assert.equal(payload.birthDate, "1990-05-07");
  assert.equal(payload.personalNumber, "TEST-QA2026");
  assert.equal(payload.phone, "+383 44 123 456");
  assert.deepEqual(payload.channels, ["email", "sms"]);
  assert.equal(payload.centerId, "center-prishtina");
  // No contribution is never sent as a monthly promise.
  assert.equal(payload.contribution, 0);
  assert.equal(payload.cadence, "one_time");
  for (const consent of ["termsAccepted", "declarationAccepted", "politicalDataConsent", "codeAccepted"])
    assert.equal(payload[consent], true, consent);
  const pledged = model.applicationPayload(
    { ...complete, amount: "custom", custom: "25" },
    "vera@example.com",
  );
  assert.equal(pledged.contribution, 25);
  assert.equal(pledged.cadence, "monthly");
});

test("a field the server refuses leads back to its step and its control", () => {
  const at = (field, form = complete) => model.locateServerField(field, form);
  assert.deepEqual(at("phone"), { index: model.stepIndexOf("channels"), field: "phone" });
  assert.deepEqual(at("birthDate"), { index: 0, field: "birthYear" });
  assert.deepEqual(at("pointId"), { index: model.stepIndexOf("center"), field: "pointId" });
  assert.deepEqual(at("consents"), { index: model.DECLARATIONS_INDEX, field: "terms" });
  // A refused ready amount has no text field, so the message goes to the choice itself.
  assert.equal(at("contribution").field, "amount");
  assert.equal(at("contribution", { ...complete, amount: "custom" }).field, "custom");
  assert.equal(at("somethingNew"), null);
  assert.equal(at(undefined), null);
});

test("the review reads answers back in words, never as stored keys", () => {
  assert.equal(model.channelsText(complete), "Vetëm portali");
  assert.equal(
    model.channelsText({ channels: { email: false, sms: true, phone: true, push: true } }),
    "Portali, SMS, Telefon, Njoftime push",
  );
  assert.equal(model.contributionText(complete), "Pa kontribut");
  assert.equal(model.contributionText({ amount: "12", custom: "", cadence: "monthly" }), "12 € çdo muaj");
  assert.equal(
    model.contributionText({ amount: "custom", custom: "1500", cadence: "one_time" }),
    "1.500 € një herë",
  );
  assert.equal(model.birthDateText(complete), "7 maj 1990");
  assert.equal(model.centerName(complete), "Qendra Prishtinë");
  assert.equal(model.maskedIdentifier("test-qa2026"), "••••2026");
  assert.equal(model.maskedIdentifier(""), "Nuk u shkrua");
});

test("the draft keeps answers but never the confirmations, and survives anything storage holds", () => {
  const stored = model.draftAnswers(complete);
  for (const consent of ["terms", "declaration", "politicalDataConsent", "codeConsent"])
    assert.equal(consent in stored, false, consent);
  assert.equal(stored.firstName, "Vera");
  const restored = model.answersFromDraft(JSON.parse(JSON.stringify(stored)));
  assert.equal(restored.birthYear, "1990");
  assert.equal("terms" in restored, false);
  // Older drafts held one ISO date; anything unknown or malformed is dropped.
  const legacy = model.answersFromDraft({
    birthDate: "1988-11-03",
    municipality: "Komunë e panjohur",
    channels: { sms: "po", email: true },
    amount: "9999",
    terms: true,
  });
  assert.equal(`${legacy.birthDay}.${legacy.birthMonth}.${legacy.birthYear}`, "3.11.1988");
  assert.equal(legacy.municipality, undefined);
  assert.deepEqual(legacy.channels, { email: true, sms: false, phone: false, push: false });
  assert.equal(legacy.amount, undefined);
  assert.equal("terms" in legacy, false);
  for (const junk of [null, "tekst", 7, []])
    assert.equal(model.hasAnswers(model.answersFromDraft(junk)), false);
  // The account name is a first guess for the applicant's name; an email address is not a name.
  assert.deepEqual(model.namesFromDisplayName("Vera Lule Testi"), {
    firstName: "Vera Lule",
    lastName: "Testi",
  });
  assert.deepEqual(model.namesFromDisplayName("vera@example.com"), { firstName: "", lastName: "" });
});

test("the wizard names only the TEST- prefix while the server still accepts both", () => {
  const rules = load("app/api/demo/rules.ts");
  const steps = readFileSync(new URL("../app/apliko/WizardSteps.tsx", import.meta.url), "utf8");
  // The hint and its example show TEST- alone: VV-QA- reads like a member number.
  const hint = steps.match(/label="Identifikues testues"[\s\S]*?hint="([^"]*)"/)?.[1] ?? "";
  assert.match(hint, /Fillon me TEST-, për shembull TEST-QA2026\./);
  assert.doesNotMatch(hint, /VV-QA|APL-QA/);
  // Both beginnings stay valid, on the server and in the wizard alike.
  for (const value of ["TEST-QA2026", "VV-QA-1234", "VV-DEMO-1234", "test-abcd"]) {
    assert.equal(rules.testIdentifierError(model.normalizedIdentifier(value)), null, value);
    assert.equal(model.identifierError(model.normalizedIdentifier(value)), null, value);
    assert.deepEqual(model.stepProblems("personal", { ...complete, personalNumber: value }), [], value);
  }
  // A wrong beginning is told in the wizard's words, naming TEST- alone.
  const [wrong] = model.stepProblems("personal", { ...complete, personalNumber: "ABC-12345" });
  assert.equal(wrong.field, "personalNumber");
  assert.equal(wrong.message, "Identifikuesi i testimit fillon me TEST-, për shembull TEST-QA2026.");
  // Every other problem is the server's own sentence.
  for (const value of ["TEST-AB", "VV-QA-12", "TEST-AB CD", `TEST-${"A".repeat(21)}`]) {
    const expected = rules.testIdentifierError(value);
    assert.ok(expected, value);
    assert.equal(model.identifierError(value), expected, value);
    assert.doesNotMatch(expected, /VV-QA/, value);
  }
  assert.equal(model.identifierError(""), null, "the identifier is optional");
});
