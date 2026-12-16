// The calendar files of events, from the one builder both routes use: the file a member adds to their own
// calendar, with the event in UTC and a reminder the day before, and the public file of /ngjarjet. Both have
// well-formed lines, carry the concept mark and say nothing about people.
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

const { eventCalendar, eventsCalendar, publicEventsCalendar } = load(
  path.join(root, "lib/event-calendar.ts"),
);
const { eventAnchor } = load(path.join(root, "lib/event-address.ts"));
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
  // Folding never splits a letter: joined again, the title reads as written, with the concept mark beside it.
  assert.equal(property(file, "SUMMARY"), `${meeting.title} (koncept QA)`);
  // A title made only of two-byte letters folds on whole letters.
  const letters = eventCalendar({ ...meeting, title: "ëç".repeat(60) }, { origin, now });
  for (const line of lines(letters)) assert.ok(Buffer.byteLength(line, "utf8") <= 75);
  assert.equal(property(letters, "SUMMARY"), `${"ëç".repeat(60)} (koncept QA)`);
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
  // The calendar's name, which is what a calendar lists, says that it is the concept.
  assert.equal(unfolded(file)[5], "X-WR-CALNAME:Takimet nga portali · koncept QA · Platforma e Anëtarësimit");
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
  assert.equal(alarm[3], `DESCRIPTION:Nesër: ${meeting.title} (koncept QA)`);
  for (const forbidden of [/^ATTENDEE/m, /^ORGANIZER/m, /MAILTO:/i, /@(?!anetari\.invalid)/])
    assert.doesNotMatch(unfolded(file).join("\n"), forbidden);
});

test("a cancelled meeting is marked cancelled, without a reminder", () => {
  const file = eventCalendar(meeting, { origin, now, cancelled: true });
  assert.equal(property(file, "STATUS"), "CANCELLED");
  assert.equal(property(file, "SEQUENCE"), "1");
  assert.equal(property(file, "SUMMARY"), `U anulua: ${meeting.title} (koncept QA)`);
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

const SITE = "https://anetari.example";

test("the public file escapes, folds and lists each upcoming public event once, with the concept mark", () => {
  const start = Date.UTC(2026, 11, 22, 16, 0, 0);
  const events = [
    {
      id: "public-event-a",
      title: "Takim; me, presje\\ dhe vijë",
      description: `Rreshti sipër\r\nRreshti poshtë\u0007${" Ë".repeat(60)}`,
      location: "Prishtinë",
      event_date: start,
      capacity: 60,
      target_unit_id: "national",
    },
    {
      id: "public-event-b",
      title: "Dita e vullnetarëve",
      description: "  ",
      location: "  ",
      event_date: start + 86_400_000,
      capacity: 20,
      target_unit_id: "national",
    },
  ];
  const file = publicEventsCalendar(events, { origin: SITE, now: start - 60_000 });

  // Every line ends in CRLF and none is longer than 75 octets; a continuation starts with a space.
  assert.ok(file.endsWith("\r\n"));
  assert.doesNotMatch(file.replace(/\r\n/g, ""), /[\r\n]/, "no bare line break");
  const physical = file.split("\r\n").slice(0, -1);
  for (const line of physical) assert.ok(Buffer.byteLength(line, "utf8") <= 75, line);
  assert.ok(
    physical.some((line) => line.startsWith(" ")),
    "the long description is folded",
  );

  const all = unfolded(file);
  assert.equal(all[0], "BEGIN:VCALENDAR");
  assert.equal(all.at(-2), "END:VCALENDAR");
  assert.equal(all.filter((line) => line === "BEGIN:VEVENT").length, events.length);
  // The identifier is the one the member's file gives the same event, so a calendar that holds both updates
  // one event instead of showing it twice.
  assert.ok(all.includes("UID:public-event-a@anetari.invalid"));
  assert.ok(all.includes("DTSTAMP:20261222T155900Z"));
  assert.ok(all.includes("DTSTART:20261222T160000Z"));
  assert.ok(all.includes("DTSTART:20261223T160000Z"));
  // Separators and backslashes are escaped, so a title never splits a field. The file leaves the site,
  // so the calendar's name and every title, which are what a calendar shows, say that it is the concept.
  assert.ok(all.includes("SUMMARY:Takim\\; me\\, presje\\\\ dhe vijë (koncept QA)"));
  assert.ok(all.includes("X-WR-CALNAME:Ngjarjet publike · koncept QA · Platforma e Anëtarësimit"));
  const summaries = all.filter((line) => line.startsWith("SUMMARY:"));
  assert.equal(summaries.length, events.length);
  for (const summary of summaries) assert.ok(summary.endsWith(" (koncept QA)"), summary);
  // The event leads to its place on /ngjarjet, under the same name its element has there.
  assert.ok(all.includes(`URL:${SITE}/ngjarjet#${eventAnchor("public-event-a")}`));
  // Line breaks travel as \n and control characters are dropped.
  const described = all.find((line) => line.startsWith("DESCRIPTION:Rreshti"));
  assert.match(described, /^DESCRIPTION:Rreshti sipër\\nRreshti poshtë Ë Ë/);
  assert.ok(!described.includes("\u0007"), "the bell character is dropped");
  // Registration leads to that very event in the portal, which a reader who is not signed in reaches through
  // sign-in.
  assert.match(
    described,
    /Regjistrimi bëhet në portal: https:\/\/anetari\.example\/portal#ngjarja-public-event-a(?:\\n|$)/,
  );
  assert.match(described, /ngjarje fiktive/);
  // An event without a place says that the place comes later, as the page does, and an empty description
  // says that none was written.
  assert.deepEqual(
    all.filter((line) => line.startsWith("LOCATION:")),
    ["LOCATION:Prishtinë", "LOCATION:Vendi njoftohet më vonë"],
  );
  assert.ok(all.some((line) => line.startsWith("DESCRIPTION:Organizatori nuk ka shtuar ende përshkrim.")));
  // Nobody registered from the public file, so it sets no reminder; and it names no person.
  assert.doesNotMatch(file, /VALARM/);
  for (const forbidden of [/^ATTENDEE/m, /^ORGANIZER/m, /MAILTO:/i, /@(?!anetari\.invalid)/])
    assert.doesNotMatch(all.join("\n"), forbidden);

  // No events still make a valid calendar, with nothing in it.
  const empty = publicEventsCalendar([], { origin: SITE, now: start });
  assert.match(empty, /^BEGIN:VCALENDAR\r\n[\s\S]*\r\nEND:VCALENDAR\r\n$/);
  assert.doesNotMatch(empty, /VEVENT/);
});

test("the public file and the member's file write one event the same way, apart from what each is for", () => {
  const publicFile = unfolded(publicEventsCalendar([meeting], { origin, now }));
  const memberFile = unfolded(eventCalendar(meeting, { origin, now }));
  const shared = (file) =>
    file.filter((line) =>
      /^(?:UID|DTSTAMP|DTSTART|DURATION|SEQUENCE|STATUS|SUMMARY|LOCATION|PRODID|VERSION):/.test(line),
    );
  assert.deepEqual(shared(publicFile), shared(memberFile));
  // The member's file leads to the event in the portal and reminds the day before; the public file leads to
  // the public page and sets no reminder.
  assert.ok(memberFile.includes(`URL:${origin}/portal#ngjarja-${meeting.id}`));
  assert.ok(publicFile.includes(`URL:${origin}/ngjarjet#ngjarja-${meeting.id}`));
  assert.ok(memberFile.includes("TRIGGER:-P1D"));
  assert.ok(!publicFile.includes("TRIGGER:-P1D"));
  // One builder: the shared module holds the only escaping, folding and line endings of calendar files.
  for (const source of [
    "app/ngjarjet/kalendari.ics/route.ts",
    "app/api/event-calendar/route.ts",
    "app/portal/CalendarLink.tsx",
    "app/portal/MemberEvents.tsx",
  ]) {
    const text = readFileSync(path.join(root, source), "utf8");
    assert.match(text, /from "@\/lib\/event-calendar"/, source);
    assert.doesNotMatch(text, /BEGIN:VCALENDAR|\\r\\n|function fold\b/, source);
  }
  assert.equal(
    existsSync(path.join(root, "app/ngjarjet/calendar.ts")),
    false,
    "the old public builder is gone",
  );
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
