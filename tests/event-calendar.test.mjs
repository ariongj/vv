// The calendar file a member adds to their own calendar: well-formed lines,
// the event in UTC with a reminder the day before, and nothing about people.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");

/** Loads a TypeScript source file and the relative files it imports. */
function load(file, cache = new Map()) {
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} };
  cache.set(file, mod);
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function("require", "module", "exports", code)(
    (id) => {
      if (!id.startsWith(".")) return require(id);
      const base = path.resolve(path.dirname(file), id);
      const found = [`${base}.ts`, base].find((candidate) => existsSync(candidate));
      return load(found, cache);
    },
    mod,
    mod.exports,
  );
  return mod.exports;
}

const { eventCalendar, eventsCalendar } = load(path.join(root, "lib/event-calendar.ts"));
const origin = "https://anetari.example.com";
const now = Date.UTC(2026, 11, 1, 9, 15, 0);
const meeting = {
  id: "event-3f0c6a52-6d3e-4f63-9a51-7c1e2b0d4a11",
  title: "Takim i hapur për çështjet e lagjes dhe përgatitjen e fushatës së dimrit në Qendër",
  description: "Sjell idetë e tua; diskutojmë rrugët, ndriçimin dhe parqet.\nKafeja është falas.",
  location: "Salla TEST, kati i dytë",
  event_date: Date.parse("2026-12-12T17:30:00Z"),
};
const lines = (file) => file.split("\r\n");
/** The file with its folded lines joined again, as a calendar reads it. */
const unfolded = (file) => file.replace(/\r\n /g, "").split("\r\n");
const property = (file, name) =>
  unfolded(file)
    .find((line) => line.startsWith(`${name}:`))
    ?.slice(name.length + 1);

test("every line ends in CRLF and none is longer than 75 octets, also with ë and ç", () => {
  const file = eventCalendar(meeting, { origin, now });
  assert.ok(file.endsWith("\r\n"), "the last line ends too");
  assert.doesNotMatch(file.replace(/\r\n/g, ""), /[\r\n]/, "no bare line feed or carriage return");
  for (const line of lines(file)) assert.ok(Buffer.byteLength(line, "utf8") <= 75, `${line} is too long`);
  assert.ok(
    lines(file).some((line) => line.startsWith(" ")),
    "the long title and description are folded onto continuation lines",
  );
  // Folding never splits a letter: joined again, the title reads as written.
  assert.equal(property(file, "SUMMARY"), meeting.title);
  // A title made only of two-byte letters folds on whole letters.
  const letters = eventCalendar({ ...meeting, title: "ëç".repeat(60) }, { origin, now });
  for (const line of lines(letters)) assert.ok(Buffer.byteLength(line, "utf8") <= 75);
  assert.equal(property(letters, "SUMMARY"), "ëç".repeat(60));
});

test("semicolons, commas and line breaks in the text are escaped", () => {
  const file = eventCalendar(meeting, { origin, now });
  assert.equal(property(file, "LOCATION"), "Salla TEST\\, kati i dytë");
  const description = property(file, "DESCRIPTION");
  assert.match(
    description,
    /^Sjell idetë e tua\\; diskutojmë rrugët\\, ndriçimin dhe parqet\.\\nKafeja është falas\./,
  );
  assert.match(description, /Ora e mbarimit nuk është njoftuar\\; kalendari e shënon me dy orë\./);
  assert.match(description, /Mjedis testimi: ngjarje fiktive\\, jo ftesë reale\./);
  assert.match(description, /https:\/\/anetari\.example\.com\/portal#ngjarja-event-3f0c6a52/);
  assert.equal(
    property(eventCalendar({ ...meeting, location: "" }, { origin, now }), "LOCATION"),
    "Vendi njoftohet më vonë",
  );
});

test("the event has a stable identifier, UTC times and two hours", () => {
  const file = eventCalendar(meeting, { origin, now });
  assert.deepEqual(lines(file).slice(0, 5), [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Anetari//Koncept testimi//SQ",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ]);
  assert.equal(property(file, "UID"), `${meeting.id}@anetari.invalid`);
  assert.match(property(file, "UID"), /@anetari\.invalid$/);
  assert.equal(property(file, "DTSTART"), "20261212T173000Z", "a winter date");
  assert.equal(property(file, "DTSTAMP"), "20261201T091500Z");
  const summer = eventCalendar(
    { ...meeting, event_date: Date.parse("2026-07-04T16:00:00Z") },
    { origin, now },
  );
  assert.equal(property(summer, "DTSTART"), "20260704T160000Z", "a summer date stays in UTC");
  assert.equal(property(file, "DURATION"), "PT2H");
  assert.equal(property(file, "SEQUENCE"), "0");
  assert.equal(property(file, "STATUS"), "CONFIRMED");
  assert.equal(property(file, "URL"), `${origin}/portal#ngjarja-${meeting.id}`);
  assert.equal(unfolded(file).filter((line) => line === "BEGIN:VEVENT").length, 1);
});

test("a reminder comes the day before, and the file names no person", () => {
  const file = eventCalendar(meeting, { origin, now });
  const alarm = unfolded(file).slice(
    unfolded(file).indexOf("BEGIN:VALARM"),
    unfolded(file).indexOf("END:VALARM") + 1,
  );
  assert.deepEqual(alarm.slice(0, 3), ["BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-P1D"]);
  assert.equal(alarm[3], `DESCRIPTION:Nesër: ${meeting.title}`);
  for (const forbidden of [/^ATTENDEE/m, /^ORGANIZER/m, /MAILTO:/i, /@(?!anetari\.invalid)/])
    assert.doesNotMatch(unfolded(file).join("\n"), forbidden);
});

test("a cancelled meeting is marked cancelled, without a reminder", () => {
  const file = eventCalendar(meeting, { origin, now, cancelled: true });
  assert.equal(property(file, "STATUS"), "CANCELLED");
  assert.equal(property(file, "SEQUENCE"), "1");
  assert.equal(property(file, "SUMMARY"), `U anulua: ${meeting.title}`);
  assert.equal(property(file, "UID"), `${meeting.id}@anetari.invalid`, "the calendar finds the same event");
  assert.doesNotMatch(file, /VALARM/);
});

test("several meetings go into one file, each as its own event", () => {
  const file = eventsCalendar(
    [
      meeting,
      { ...meeting, id: "event-other", title: "Forum i hapur", event_date: meeting.event_date + 86_400_000 },
    ],
    { origin, now },
  );
  assert.equal(lines(file).filter((line) => line === "BEGIN:VEVENT").length, 2);
  assert.equal(lines(file).filter((line) => line === "BEGIN:VCALENDAR").length, 1);
  assert.equal(lines(file).filter((line) => line === "TRIGGER:-P1D").length, 2);
});

test("a calendar file is saved as text/calendar, a spreadsheet keeps its byte order mark", async () => {
  const saved = [];
  const globals = { window: globalThis.window, document: globalThis.document, create: URL.createObjectURL };
  globalThis.window = { setTimeout: () => 0 };
  globalThis.document = {
    createElement: () => ({ click() {}, remove() {} }),
    body: { append() {} },
  };
  URL.createObjectURL = (blob) => {
    saved.push(blob);
    return "blob:test";
  };
  try {
    const { downloadText } = load(path.join(root, "lib/download-text.ts"));
    assert.equal(await downloadText("ngjarja-event-1.ics", "BEGIN:VCALENDAR\r\n"), "downloaded");
    assert.equal(await downloadText("eksport.csv", "a;b\n"), "downloaded");
    assert.equal(await downloadText("deftesa.txt", "tekst"), "downloaded");
    assert.deepEqual(
      saved.map((blob) => blob.type),
      ["text/calendar;charset=utf-8", "text/csv;charset=utf-8", "text/plain;charset=utf-8"],
    );
    const bytes = async (blob) => [...new Uint8Array(await blob.arrayBuffer())].slice(0, 3);
    assert.deepEqual(
      await bytes(saved[0]),
      [0x42, 0x45, 0x47],
      "a calendar starts with BEGIN, no byte order mark",
    );
    assert.deepEqual(
      await bytes(saved[1]),
      [0xef, 0xbb, 0xbf],
      "a spreadsheet starts with the byte order mark",
    );
  } finally {
    globalThis.window = globals.window;
    globalThis.document = globals.document;
    URL.createObjectURL = globals.create;
  }
});
