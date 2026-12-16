// An event as a calendar file (iCalendar, RFC 5545) the member adds to their own calendar. Pure, with no server or
// browser imports, so the data API and the share sheet of the iOS app build the same file. The file holds the event
// only: never an organiser, an attendee, a name or an address of a person.

/** What the file needs from an event. */
export type CalendarEvent = {
  id: string;
  title: string;
  description?: string | null;
  location?: string | null;
  event_date: number;
};

export type CalendarOptions = {
  /** The address of this deployment; the file links back to the event in the portal. */
  origin: string;
  /** When the file is made. */
  now: number;
  /** The event was cancelled: the file tells the calendar so, and sets no alarm. */
  cancelled?: boolean;
};

const CRLF = "\r\n";
/** A line holds at most this many octets; a longer one continues on the next line after a space. */
const LINE_OCTETS = 75;
/** The place is not known yet; the events module says the same. */
export const PLACE_LATER = "Vendi njoftohet më vonë";

/** Text as a property value: the line breaks and the characters that separate values are escaped. */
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

function vevent(event: CalendarEvent, { origin, now, cancelled = false }: CalendarOptions) {
  const title = event.title.trim();
  const link = `${origin.replace(/\/+$/, "")}/portal#ngjarja-${event.id}`;
  const description = [
    event.description?.trim(),
    "Ora e mbarimit nuk është njoftuar; kalendari e shënon me dy orë.",
    "Mjedis testimi: ngjarje fiktive, jo ftesë reale.",
    link,
  ]
    .filter(Boolean)
    .join("\n\n");
  return [
    "BEGIN:VEVENT",
    `UID:${text(event.id)}@anetari.invalid`,
    `DTSTAMP:${utc(now)}`,
    `DTSTART:${utc(event.event_date)}`,
    // No end time is stored, so the calendar shows two hours.
    "DURATION:PT2H",
    `SEQUENCE:${cancelled ? 1 : 0}`,
    `STATUS:${cancelled ? "CANCELLED" : "CONFIRMED"}`,
    `SUMMARY:${text(cancelled ? `U anulua: ${title}` : title)}`,
    `LOCATION:${text(event.location?.trim() || PLACE_LATER)}`,
    `DESCRIPTION:${text(description)}`,
    `URL:${link}`,
    // A reminder the day before; a cancelled meeting needs none.
    ...(cancelled
      ? []
      : [
          "BEGIN:VALARM",
          "ACTION:DISPLAY",
          "TRIGGER:-P1D",
          `DESCRIPTION:${text(`Nesër: ${title}`)}`,
          "END:VALARM",
        ]),
    "END:VEVENT",
  ];
}

function calendarFile(events: string[][]) {
  return `${[
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Anetari//Koncept testimi//SQ",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...events.flat(),
    "END:VCALENDAR",
  ]
    .map(fold)
    .join(CRLF)}${CRLF}`;
}

/** One event as a calendar file, with a reminder the day before; a cancelled one as cancelled. */
export function eventCalendar(event: CalendarEvent, options: CalendarOptions) {
  return calendarFile([vevent(event, options)]);
}

/** Several events in one calendar file, each as eventCalendar writes it. */
export function eventsCalendar(events: CalendarEvent[], options: Omit<CalendarOptions, "cancelled">) {
  return calendarFile(events.map((event) => vevent(event, options)));
}
