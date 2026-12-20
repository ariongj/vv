// The calendar of the member's events as plain data: days in Kosovo time,
// grouped under their month, and the month laid out in weeks from Monday.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");

/** Loads a source file with the real files it imports, as the portal resolves them. */
function load(file) {
  const cache = new Map();
  function resolve(from, id) {
    const base = id.startsWith("@/") ? path.join(root, id.slice(2)) : path.resolve(path.dirname(from), id);
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`])
      if (existsSync(candidate) && !candidate.endsWith(path.sep)) return candidate;
    throw new Error(`Cannot resolve ${id} from ${from}`);
  }
  function run(target) {
    if (cache.has(target)) return cache.get(target).exports;
    const mod = { exports: {} };
    cache.set(target, mod);
    const code = ts.transpileModule(readFileSync(target, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    new Function("require", "module", "exports", code)(
      (id) => (id.startsWith(".") || id.startsWith("@/") ? run(resolve(target, id)) : require(id)),
      mod,
      mod.exports,
    );
    return mod.exports;
  }
  return run(path.join(root, file));
}

const calendar = load("app/portal/calendar-model.ts");
const format = load("lib/format.ts");

test("a month is laid out in weeks from Monday, with empty cells around its days", () => {
  const weeks = calendar.monthGrid(2026, 12);
  assert.ok(
    weeks.every((week) => week.length === 7),
    "every week has seven cells",
  );
  // The first of December 2026 is a Tuesday: Monday of the first week is empty.
  assert.equal(weeks[0][0], null);
  assert.deepEqual(weeks[0][1], { key: "2026-12-01", day: 1 });
  const days = weeks.flat().filter(Boolean);
  assert.equal(days.length, 31);
  assert.deepEqual(days.at(-1), { key: "2026-12-31", day: 31 });
  assert.equal(weeks.flat().at(-1), null, "the last week ends on Sunday after the thirty-first");
  // February 2027 starts on a Monday and has no empty cell before it.
  const february = calendar.monthGrid(2027, 2);
  assert.deepEqual(february[0][0], { key: "2027-02-01", day: 1 });
  assert.equal(february.flat().filter(Boolean).length, 28);
  // The day keys are the ones the events are grouped by.
  assert.equal(weeks[2][3].key, format.dayKey("2026-12-17T12:00:00Z"));
});

test("events are grouped by month and by day, split at midnight in Kosovo", () => {
  const now = Date.parse("2026-12-12T10:00:00Z");
  const event = (id, at) => ({ id, event_date: Date.parse(at) });
  const groups = calendar.groupByDay(
    [
      event("january", "2027-01-08T17:00:00Z"),
      event("late", "2026-12-12T23:30:00Z"),
      event("evening", "2026-12-12T17:00:00Z"),
      event("morning", "2026-12-12T08:00:00Z"),
    ],
    now,
  );
  assert.deepEqual(
    groups.map((month) => [month.monthKey, month.heading]),
    [
      ["2026-12", "Dhjetor 2026"],
      ["2027-01", "Janar 2027"],
    ],
  );
  const december = groups[0].days;
  // Half past eleven at night in UTC is already the 13th in Prishtina.
  assert.deepEqual(
    december.map((day) => [day.dayKey, day.items.map((item) => item.id)]),
    [
      ["2026-12-12", ["morning", "evening"]],
      ["2026-12-13", ["late"]],
    ],
  );
  assert.equal(december[0].heading, "Sot · e shtunë, 12 dhjetor");
  assert.equal(december[1].heading, "Nesër · e diel, 13 dhjetor");
  assert.equal(groups[1].days[0].heading, "e premte, 8 janar");
  assert.deepEqual(calendar.groupByDay([], now), []);
});

test("day headings say today and tomorrow, and keep the year for the month heading", () => {
  const now = Date.parse("2026-12-16T10:00:00Z");
  assert.equal(format.dayHeading(Date.parse("2026-12-16T17:00:00Z"), now), "Sot · e mërkurë, 16 dhjetor");
  assert.equal(format.dayHeading(Date.parse("2026-12-17T17:00:00Z"), now), "Nesër · e enjte, 17 dhjetor");
  assert.equal(format.dayHeading(Date.parse("2026-12-19T17:00:00Z"), now), "e shtunë, 19 dhjetor");
  assert.equal(format.dayHeading("2026-12-18", now), "e premte, 18 dhjetor");
  // A quarter to midnight in UTC is already tomorrow in Prishtina.
  assert.equal(format.dayHeading(Date.parse("2026-12-16T23:15:00Z"), now), "Nesër · e enjte, 17 dhjetor");
  assert.equal(format.dayHeading(Number.NaN, now), "—");
});

test("month headings start with a capital and carry the year", () => {
  assert.equal(format.monthHeading("2026-12-12T17:30:00Z"), "Dhjetor 2026");
  assert.equal(format.monthHeading(Date.UTC(2027, 0, 5)), "Janar 2027");
  assert.equal(format.monthHeading("2026-12-31T23:30:00Z"), "Janar 2027", "the month in Kosovo time");
  assert.equal(format.monthHeading("nuk është datë"), "—");
  assert.equal(calendar.monthKeyHeading("2027-06"), "Qershor 2027");
});

test("months move across the turn of the year", () => {
  assert.equal(calendar.monthOf("2026-12-31T23:30:00Z"), "2027-01");
  assert.equal(calendar.monthOf("2026-12-12T17:30:00Z"), "2026-12");
  assert.equal(calendar.monthOf(null), "");
  assert.equal(calendar.addMonths("2026-12", 1), "2027-01");
  assert.equal(calendar.addMonths("2026-01", -1), "2025-12");
  assert.equal(calendar.addMonths("2026-12", -11), "2026-01");
  assert.deepEqual(calendar.monthParts("2027-02"), { year: 2027, month: 2 });
});

test("Kosovo time is an hour ahead of UTC in winter and two in summer", () => {
  assert.equal(calendar.kosovoOffsetMinutes(Date.parse("2026-12-12T17:30:00Z")), 60);
  assert.equal(calendar.kosovoOffsetMinutes(Date.parse("2026-07-01T10:05:00Z")), 120);
});
