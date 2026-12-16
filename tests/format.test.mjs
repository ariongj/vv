import assert from "node:assert/strict";
import test from "node:test";
import {
  dateParts,
  dayKey,
  formatCents,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatTime,
  parseAmount,
  relativeDay,
} from "../lib/format.ts";

test("dates are written in Albanian without relying on installed language data", () => {
  const evening = "2026-12-12T17:30:00Z";
  assert.equal(formatDate(evening), "12 dhjetor 2026");
  assert.equal(formatDate(evening, "short"), "12 dhj 2026");
  assert.equal(formatDate(evening, "numeric"), "12.12.2026");
  assert.equal(formatDate(evening, "weekday"), "e shtunë, 12 dhjetor 2026");
  assert.equal(formatTime(evening), "18:30");
  assert.equal(formatDateTime(evening), "12 dhjetor 2026, 18:30");
  assert.equal(formatDateTime(evening, "short"), "12 dhj 2026, 18:30");
});

test("moments are read in Kosovo time, in winter and in summer", () => {
  // Half past eleven at night in UTC is already the next day in Prishtina.
  assert.equal(formatDateTime("2026-12-12T23:30:00Z"), "13 dhjetor 2026, 00:30");
  assert.equal(formatDate("2026-12-12T23:30:00Z", "weekday"), "e diel, 13 dhjetor 2026");
  // Summer time is two hours ahead of UTC.
  assert.equal(formatDateTime("2026-07-01T10:05:00Z"), "1 korrik 2026, 12:05");
  assert.equal(formatTime(new Date("2026-07-01T22:00:00Z")), "00:00");
  assert.equal(formatDate(Date.UTC(2026, 0, 31, 12)), "31 janar 2026");
});

test("a plain calendar date names the same day everywhere", () => {
  assert.equal(formatDate("1990-01-01"), "1 janar 1990");
  assert.equal(formatDate("2000-02-29", "weekday"), "e martë, 29 shkurt 2000");
  assert.deepEqual(dateParts("2026-03-09"), {
    year: 2026,
    month: 3,
    day: 9,
    hour: 0,
    minute: 0,
    monthName: "mars",
    monthShort: "mar",
    weekdayName: "e hënë",
  });
});

test("how far a day is from today counts calendar days in Kosovo time", () => {
  const now = Date.parse("2026-12-12T10:00:00Z");
  assert.equal(relativeDay(Date.parse("2026-12-12T20:00:00Z"), now), "sot");
  assert.equal(relativeDay(Date.parse("2026-12-13T08:00:00Z"), now), "nesër");
  assert.equal(relativeDay(Date.parse("2026-12-11T08:00:00Z"), now), "dje");
  assert.equal(relativeDay(Date.parse("2026-12-15T12:00:00Z"), now), "pas 3 ditësh");
  assert.equal(relativeDay(Date.parse("2026-12-10T12:00:00Z"), now), "para 2 ditësh");
  // Half past eleven at night in UTC is already the next day in Prishtina.
  assert.equal(relativeDay(Date.parse("2026-12-12T23:30:00Z"), now), "nesër");
  assert.equal(relativeDay(Date.parse("2026-12-12T22:59:00Z"), now), "sot");
  // A quarter past midnight in Prishtina: the evening before in UTC is still today there.
  const pastMidnight = Date.parse("2026-12-12T23:15:00Z");
  assert.equal(relativeDay(Date.parse("2026-12-12T23:45:00Z"), pastMidnight), "sot");
  assert.equal(relativeDay(Date.parse("2026-12-12T22:45:00Z"), pastMidnight), "dje");
  // Summer time is two hours ahead of UTC.
  assert.equal(relativeDay(Date.parse("2026-07-01T22:30:00Z"), Date.parse("2026-07-01T12:00:00Z")), "nesër");
  assert.equal(relativeDay(Number.NaN, now), "");
});

test("the day of a moment is the Kosovo calendar day", () => {
  assert.equal(dayKey("2026-12-12T22:59:00Z"), "2026-12-12");
  assert.equal(dayKey("2026-12-12T23:30:00Z"), "2026-12-13");
  assert.equal(dayKey(Date.UTC(2026, 0, 31, 23, 30)), "2026-02-01");
  assert.equal(dayKey("2026-07-01T22:00:00Z"), "2026-07-02");
  assert.equal(dayKey("2026-03-09"), "2026-03-09");
  for (const value of [null, undefined, "", "nuk është datë", Number.NaN]) assert.equal(dayKey(value), "");
});

test("values that are not dates give a dash instead of an error or English text", () => {
  for (const value of [null, undefined, "", "nuk është datë", "2026-02-30", Number.NaN]) {
    assert.equal(formatDate(value), "—");
    assert.equal(formatTime(value), "—");
    assert.equal(formatDateTime(value), "—");
    assert.equal(dateParts(value), null);
  }
});

test("numbers and money use the dot for thousands and the comma for cents", () => {
  assert.equal(formatNumber(0), "0");
  assert.equal(formatNumber(999), "999");
  assert.equal(formatNumber(1000), "1.000");
  assert.equal(formatNumber(1250000), "1.250.000");
  assert.equal(formatNumber(-4200), "-4.200");
  assert.equal(formatNumber(undefined), "—");

  assert.equal(formatMoney(0), "0 €");
  assert.equal(formatMoney(5), "5 €");
  assert.equal(formatMoney(2000), "2.000 €");
  assert.equal(formatMoney(12.5), "12,50 €");
  assert.equal(formatMoney(1234.56), "1.234,56 €");
  assert.equal(formatMoney(20, { cents: "always" }), "20,00 €");
  assert.equal(formatMoney(0.1 + 0.2), "0,30 €");
  assert.equal(formatMoney(null), "—");
  assert.equal(formatCents(250000), "2.500 €");
  assert.equal(formatCents(1999), "19,99 €");
  assert.equal(formatCents(undefined), "—");
});

test("amounts are understood the way people type them", () => {
  const accepted = {
    20: 20,
    " 20 € ": 20,
    2000: 2000,
    "2.000": 2000,
    "2 000": 2000,
    "2,000": 2000,
    "1.250.000": 1250000,
    "2.000,50": 2000.5,
    "2,000.50": 2000.5,
    "12,5": 12.5,
    "12.50": 12.5,
    "0,99": 0.99,
    "15 euro": 15,
  };
  for (const [text, amount] of Object.entries(accepted)) assert.equal(parseAmount(text), amount, text);

  for (const text of [
    "",
    " ",
    "abc",
    "-5",
    "12,",
    ".5",
    "1.00.0",
    "1,5,0",
    "1.234,567",
    "5e3",
    null,
    undefined,
  ]) {
    assert.equal(parseAmount(text), null, String(text));
  }
});
