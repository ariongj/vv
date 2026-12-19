// Events as calendar files (iCalendar, RFC 5545) that a phone or a computer adds to its own calendar. One builder
// writes every file: the public file of /ngjarjet/kalendari.ics, and a member's file from /api/event-calendar, from
// the portal's "Shto të gjitha në kalendar" and from the share sheet of the iOS app. So every file escapes, folds
// and ends its lines the same way, and gives an event the same UID and DTSTAMP; a calendar that already holds an
// event from one file updates it from the other instead of adding it twice. Which events a file may hold is the
// route's rule, not this module's. Pure, with no server or browser imports. A file holds events only: never an
// organiser, an attendee, a name or an address of a person.

import { eventPagePath, portalEventPath } from "./event-address";

/** What the file needs from an event. */
export type CalendarEvent = {
  id: string;
  title: string;
  description?: string | null;
  location?: string | null;
  event_date: number;
};

export type CalendarOptions = {
  /** The address of this deployment; the file links back to the event. */
  origin: string;
  /** When the file is made. */
  now: number;
  /** The event was cancelled: the file tells the calendar so, and sets no alarm. */
  cancelled?: boolean;
};

/** Who the file is for: anyone reading the public calendar, or the account that asked for it in the portal. */
type Audience = "public" | "member";

const CRLF = "\r\n";
/** A line holds at most this many octets; a longer one continues on the next line after a space. */
const LINE_OCTETS = 75;
/** The place is not known yet; the public page and the events module say the same. */
export const PLACE_LATER = "Vendi njoftohet më vonë";
/** Beside the calendar's name and each event's title, which is all most calendar views show. */
export const CONCEPT_MARK = "koncept QA";
/** The domain of every UID: it names no real host, and is the same in the public file and the member's. */
const UID_DOMAIN = "anetari.invalid";
const NO_DESCRIPTION = "Organizatori nuk ka shtuar ende përshkrim.";
const NO_END = "Ora e mbarimit nuk është njoftuar; kalendari e shënon me dy orë.";
const CONCEPT_NOTE = "Mjedis testimi: ngjarje fiktive, jo ftesë reale.";
/** The name of each file's calendar, before the concept mark. */
const CALENDAR_NAMES: Record<Audience, string> = {
  public: "Ngjarjet publike",
  member: "Takimet nga portali",
};

/** Text as a property value: control characters dropped, the line breaks and the value separators escaped. */
function text(value: string) {
  const printable = [...value.replace(/\r\n?/g, "\n")]
    .map((character) => (character === "\t" ? " " : character))
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0;
      return code === 10 || (code >= 32 && code !== 127);
    })
    .join("");
  return printable.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

const octets = (character: string) => {
  const code = character.codePointAt(0) ?? 0;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
};

/**
 * Folds a line at 75 octets. A letter such as ë is never split between its
 * bytes, and an escape such as \n stays on one line.
 */
function fold(line: string) {
  const lines: string[] = [];
  let current = "";
  let size = 0;
  for (const unit of line.match(/\\.|[\s\S]/gu) ?? []) {
    const length = [...unit].reduce((total, character) => total + octets(character), 0);
    // A continued line starts with a space, which counts towards its 75 octets.
    const limit = lines.length ? LINE_OCTETS - 1 : LINE_OCTETS;
    if (size + length > limit && current) {
      lines.push(current);
      current = "";
      size = 0;
    }
    current += unit;
    size += length;
  }
  lines.push(current);
  return lines.join(`${CRLF} `);
}

/** A moment in UTC as the calendar writes it: 20261212T173000Z. */
function utc(moment: number) {
  return new Date(moment)
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z")
    .replace(/[-:]/g, "");
}

/** A title as the calendar shows it, with the concept mark, since the file leaves the site. */
const marked = (title: string) => `${title} (${CONCEPT_MARK})`;

function vevent(
  event: CalendarEvent,
  audience: Audience,
  { origin, now, cancelled = false }: CalendarOptions,
) {
  const base = origin.replace(/\/+$/, "");
  const title = event.title.trim();
  // Registration and everything after it happen in the portal; the public file says so and leads to the event
  // there, through sign-in for a reader who is not signed in.
  const portal = `${base}${portalEventPath(event.id)}`;
  const description = [
    event.description?.trim() || NO_DESCRIPTION,
    NO_END,
    CONCEPT_NOTE,
    audience === "public" ? `Regjistrimi bëhet në portal: ${portal}` : portal,
  ].join("\n\n");
  return [
    "BEGIN:VEVENT",
    `UID:${text(event.id)}@${UID_DOMAIN}`,
    `DTSTAMP:${utc(now)}`,
    `DTSTART:${utc(event.event_date)}`,
    // No end time is stored, so the calendar shows two hours.
    "DURATION:PT2H",
    `SEQUENCE:${cancelled ? 1 : 0}`,
    `STATUS:${cancelled ? "CANCELLED" : "CONFIRMED"}`,
    `SUMMARY:${text(marked(cancelled ? `U anulua: ${title}` : title))}`,
    `LOCATION:${text(event.location?.trim() || PLACE_LATER)}`,
    `DESCRIPTION:${text(description)}`,
    // The public file leads to the event on the public page, a member's to its row in the portal.
    `URL:${audience === "public" ? `${base}${eventPagePath(event.id)}` : portal}`,
    // A reminder the day before, for the member who asked for the file. The public file sets none: its reader has
    // not registered, and a reminder for every public event would only be noise. A cancelled meeting needs none.
    ...(audience === "member" && !cancelled
      ? [
          "BEGIN:VALARM",
          "ACTION:DISPLAY",
          "TRIGGER:-P1D",
          `DESCRIPTION:${text(marked(`Nesër: ${title}`))}`,
          "END:VALARM",
        ]
      : []),
    "END:VEVENT",
  ];
}

function calendarFile(audience: Audience, events: string[][]) {
  return `${[
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Anetari//Koncept testimi//SQ",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${text(`${CALENDAR_NAMES[audience]} · ${CONCEPT_MARK} · Platforma e Anëtarësimit`)}`,
    ...events.flat(),
    "END:VCALENDAR",
  ]
    .map(fold)
    .join(CRLF)}${CRLF}`;
}

/** One event for the member, with a reminder the day before; a cancelled one as cancelled. */
export function eventCalendar(event: CalendarEvent, options: CalendarOptions) {
  return calendarFile("member", [vevent(event, "member", options)]);
}

/** Several events for the member in one calendar file, each as eventCalendar writes it. */
export function eventsCalendar(
  events: readonly CalendarEvent[],
  options: Omit<CalendarOptions, "cancelled">,
) {
  return calendarFile(
    "member",
    events.map((event) => vevent(event, "member", options)),
  );
}

/** The public events in one calendar file, each leading to its place on /ngjarjet and to the portal. */
export function publicEventsCalendar(
  events: readonly CalendarEvent[],
  options: Omit<CalendarOptions, "cancelled">,
) {
  return calendarFile(
    "public",
    events.map((event) => vevent(event, "public", options)),
  );
}
