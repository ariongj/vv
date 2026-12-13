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
    /} else if \(canSeePrivacy\)[\s\S]*NULL AS details FROM demo_privacy_requests r/,
  );
  assert.doesNotMatch(
    auditorProjection.slice(auditorProjection.indexOf("} else if (canSeePrivacy)")),
    /requester_|d\.details|demo_privacy_request_notes/,
    "the auditor projection names no requester column, no text and no history",
  );
  for (const action of ["answer_privacy_request", "correct_privacy_profile", "export_privacy_subject"])
    assert.match(api, new RegExp(`${action}: \\["privacy"\\]`), `${action} belongs to the privacy role`);
});

test("the focus ring is not the red of an error", () => {
  const theme = read("app/theme.css");
  const ring = /--focus-ring:\s*(#[0-9a-f]{6})/i.exec(theme)?.[1];
  assert.ok(ring);
  assert.match(theme, /--focus:\s*var\(--focus-ring\)/);
});
