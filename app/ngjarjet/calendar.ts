// The public events as a calendar file (iCalendar, RFC 5545) that a phone or a computer adds to its own
// calendar, and the addresses /ngjarjet links to. Pure: it reads no database and no request, so the page
// and the route that serves the file share it.

import type { PublicEvent } from "@/lib/public-site";

/** The calendar file of every upcoming public event. */
export const CALENDAR_PATH = "/ngjarjet/kalendari.ics";

/** The element id of an event on /ngjarjet, so a link can lead straight to it: /ngjarjet#ngjarja-<id>. */
export function eventAnchor(id: string) {
  return `ngjarja-${id}`;
}

/** The calendar file of one event, or of every upcoming public event when no id is given. */
export function calendarHref(id?: string) {
  return id ? `${CALENDAR_PATH}?ngjarja=${encodeURIComponent(id)}` : CALENDAR_PATH;
}

const CRLF = "\r\n";
const encoder = new TextEncoder();

/** Written text as an iCalendar value: control characters dropped, separators and line breaks escaped. */
function text(value: string) {
  const clean = Array.from(value.replace(/\r\n?/g, "\n"))
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code === 10 || (code >= 32 && code !== 127);
    })
    .join("");
  return clean.replace(/[\\;,]/g, (char) => `\\${char}`).replace(/\n/g, "\\n");
}

/** A content line folded at 75 octets, never inside a character; a continuation line starts with a space. */
function fold(line: string) {
  const lines: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > (lines.length ? 74 : 75)) {
      lines.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += bytes;
  }
  lines.push(current);
  return lines.join(`${CRLF} `);
}

/** A moment in UTC, as iCalendar writes it: 20261222T160000Z. */
function utc(ms: number) {
  return new Date(ms)
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z")
    .replace(/[-:]/g, "");
}

/** Beside the calendar's name and each event's title, which is all most calendar views show. */
const CONCEPT_MARK = "koncept QA";

/**
 * The events as one calendar. Times are written in UTC, so every calendar shows them in its own time
 * zone. No end time is written, because none is recorded. The file leaves the site, so the calendar's
 * name and every title carry the concept mark, and the description says where registration happens and
 * that the data is fictional.
 */
export function eventsCalendar(
  events: readonly PublicEvent[],
  { origin, now }: { origin: string; now: number },
) {
  const host = new URL(origin).hostname;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Platforma e Anetaresimit//Ngjarjet publike//SQ",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${text(`Ngjarjet publike · ${CONCEPT_MARK} · Platforma e Anëtarësimit`)}`,
  ];
  for (const event of events) {
    const description = [
      event.description.trim() || "Organizatori nuk ka shtuar ende përshkrim.",
      "",
      `Regjistrimi bëhet në portal: ${origin}/portal#events`,
      "Koncept jozyrtar me të dhëna fiktive për testim.",
    ].join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.id}@${host}`,
      `DTSTAMP:${utc(now)}`,
      `DTSTART:${utc(event.event_date)}`,
      `SUMMARY:${text(`${event.title} (${CONCEPT_MARK})`)}`,
      ...(event.location.trim() ? [`LOCATION:${text(event.location.trim())}`] : []),
      `DESCRIPTION:${text(description)}`,
      `URL:${origin}/ngjarjet#${eventAnchor(event.id)}`,
      "STATUS:CONFIRMED",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(fold).join(CRLF)}${CRLF}`;
}
