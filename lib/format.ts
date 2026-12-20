// One place for dates, times, counts and money as Albanian readers write them.
// The output never depends on the language data a browser or a server happens
// to carry, and every moment is read in Kosovo time, so the server-rendered
// page and the browser always agree.

const TIME_ZONE = "Europe/Belgrade"; // Kosovo keeps Central European Time.

const MONTHS = [
  "janar",
  "shkurt",
  "mars",
  "prill",
  "maj",
  "qershor",
  "korrik",
  "gusht",
  "shtator",
  "tetor",
  "nëntor",
  "dhjetor",
] as const;
const MONTHS_SHORT = [
  "jan",
  "shk",
  "mar",
  "pri",
  "maj",
  "qer",
  "kor",
  "gus",
  "sht",
  "tet",
  "nën",
  "dhj",
] as const;
const WEEKDAYS = ["e diel", "e hënë", "e martë", "e mërkurë", "e enjte", "e premte", "e shtunë"] as const;
const WEEKDAY_KEYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const MISSING = "—";
const THOUSANDS = ".";
const DECIMAL = ",";
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export type DateInput = string | number | Date | null | undefined;
export type DateStyle = "long" | "short" | "numeric" | "weekday";

export type DateParts = {
  year: number;
  /** Calendar month, January is 1. */
  month: number;
  day: number;
  hour: number;
  minute: number;
  monthName: string;
  monthShort: string;
  weekdayName: string;
};

let partsFormatter: Intl.DateTimeFormat | undefined;

function zonedFormatter() {
  // English is used only to obtain numeric fields; no English text is shown.
  partsFormatter ??= new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  return partsFormatter;
}

function describe(year: number, month: number, day: number, hour: number, minute: number, weekday: number) {
  return {
    year,
    month,
    day,
    hour,
    minute,
    monthName: MONTHS[month - 1],
    monthShort: MONTHS_SHORT[month - 1],
    weekdayName: WEEKDAYS[weekday],
  } satisfies DateParts;
}

/** The calendar fields of a moment in Kosovo time, or null when the value is not a date. */
export function dateParts(value: DateInput): DateParts | null {
  if (value === null || value === undefined || value === "") return null;

  // A plain calendar date (a birth date, a deadline) names a day, not a moment:
  // it must read the same in every time zone.
  if (typeof value === "string") {
    const calendar = DATE_ONLY.exec(value.trim());
    if (calendar) {
      const [year, month, day] = [Number(calendar[1]), Number(calendar[2]), Number(calendar[3])];
      const check = new Date(Date.UTC(year, month - 1, day));
      if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
      return describe(year, month, day, 0, 0, check.getUTCDay());
    }
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const fields: Record<string, string> = {};
  for (const part of zonedFormatter().formatToParts(date)) fields[part.type] = part.value;
  return describe(
    Number(fields.year),
    Number(fields.month),
    Number(fields.day),
    Number(fields.hour),
    Number(fields.minute),
    Math.max(0, WEEKDAY_KEYS.indexOf(fields.weekday)),
  );
}

const two = (value: number) => String(value).padStart(2, "0");

function dateText(parts: DateParts, style: DateStyle) {
  if (style === "numeric") return `${two(parts.day)}.${two(parts.month)}.${parts.year}`;
  if (style === "short") return `${parts.day} ${parts.monthShort} ${parts.year}`;
  const long = `${parts.day} ${parts.monthName} ${parts.year}`;
  return style === "weekday" ? `${parts.weekdayName}, ${long}` : long;
}

/** "12 dhjetor 2026" (long), "12 dhj 2026" (short), "12.12.2026" (numeric) or "e shtunë, 12 dhjetor 2026" (weekday). */
export function formatDate(value: DateInput, style: DateStyle = "long") {
  const parts = dateParts(value);
  return parts ? dateText(parts, style) : MISSING;
}

/** "18:30", always on the twenty-four hour clock. */
export function formatTime(value: DateInput) {
  const parts = dateParts(value);
  return parts ? `${two(parts.hour)}:${two(parts.minute)}` : MISSING;
}

/** "12 dhjetor 2026, 18:30". */
export function formatDateTime(value: DateInput, style: DateStyle = "long") {
  const parts = dateParts(value);
  return parts ? `${dateText(parts, style)}, ${two(parts.hour)}:${two(parts.minute)}` : MISSING;
}

/** The calendar day of a moment in Kosovo time, as "2026-12-13"; "" when the value is not a date. */
export function dayKey(value: DateInput) {
  const parts = dateParts(value);
  return parts ? `${parts.year}-${two(parts.month)}-${two(parts.day)}` : "";
}

/** Calendar days from the day of now to the day of the target, in Kosovo time; null when either is not a date. */
function daysApart(target: DateParts | null, today: DateParts | null) {
  if (!target || !today) return null;
  return Math.round(
    (Date.UTC(target.year, target.month - 1, target.day) - Date.UTC(today.year, today.month - 1, today.day)) /
      86_400_000,
  );
}

/** "sot", "nesër", "pas 9 ditësh", "para 3 ditësh": how far a day is from today, in Kosovo time. */
export function relativeDay(value: number, now: number) {
  const days = daysApart(dateParts(value), dateParts(now));
  if (days === null) return "";
  if (days === 0) return "sot";
  if (days === 1) return "nesër";
  if (days === -1) return "dje";
  return days > 0 ? `pas ${days} ditësh` : `para ${-days} ditësh`;
}

/**
 * A day as a heading under its month: "Sot · e mërkurë, 16 dhjetor", "Nesër · e enjte, 17 dhjetor"
 * or "e premte, 19 dhjetor". The year belongs to the month heading above it.
 */
export function dayHeading(value: DateInput, now: number) {
  const parts = dateParts(value);
  if (!parts) return MISSING;
  const day = `${parts.weekdayName}, ${parts.day} ${parts.monthName}`;
  const days = daysApart(parts, dateParts(now));
  if (days === 0) return `Sot · ${day}`;
  if (days === 1) return `Nesër · ${day}`;
  return day;
}

/** A month as a heading: "Dhjetor 2026". */
export function monthHeading(value: DateInput) {
  const parts = dateParts(value);
  if (!parts) return MISSING;
  return `${parts.monthName.charAt(0).toUpperCase()}${parts.monthName.slice(1)} ${parts.year}`;
}

function groupThousands(digits: string) {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, THOUSANDS);
}

/** A whole number with grouped thousands: 1250000 becomes "1.250.000". */
export function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return MISSING;
  const rounded = Math.round(value);
  return `${rounded < 0 ? "-" : ""}${groupThousands(String(Math.abs(rounded)))}`;
}

/**
 * An amount in euro: "2.000 €", "12,50 €". Cents are shown only when the amount
 * has them, unless `cents` asks for them always (receipts and ledgers).
 */
export function formatMoney(euros: number | null | undefined, options: { cents?: "auto" | "always" } = {}) {
  if (euros === null || euros === undefined || !Number.isFinite(euros)) return MISSING;
  const totalCents = Math.round(Math.abs(euros) * 100);
  const whole = groupThousands(String(Math.floor(totalCents / 100)));
  const cents = totalCents % 100;
  const showCents = options.cents === "always" || cents !== 0;
  return `${euros < 0 && totalCents !== 0 ? "-" : ""}${whole}${showCents ? `${DECIMAL}${two(cents)}` : ""} €`;
}

/** The same as formatMoney for an amount stored as whole cents. */
export function formatCents(cents: number | null | undefined, options: { cents?: "auto" | "always" } = {}) {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return MISSING;
  return formatMoney(cents / 100, options);
}

/**
 * Reads an amount the way people type it: "2000", "2.000", "2 000", "2.000,50",
 * "12,5", "12.50", with or without the euro sign. Returns euros, or null when
 * the text is not an amount. A single separator followed by exactly three
 * digits is read as a thousands separator, as Albanian writing uses it.
 */
export function parseAmount(text: string | null | undefined) {
  if (typeof text !== "string") return null;
  // \s also covers the no-break spaces that phones and copied text contain.
  const cleaned = text.replace(/\s/g, "").replace(/€|eur(o)?/gi, "");
  if (!/^\d[\d.,]*$/.test(cleaned) || /[.,]$/.test(cleaned)) return null;

  const lastDot = cleaned.lastIndexOf(".");
  const lastComma = cleaned.lastIndexOf(",");
  let whole = cleaned;
  let fraction = "";

  if (lastDot !== -1 && lastComma !== -1) {
    // Both appear: the later one separates the cents.
    const split = Math.max(lastDot, lastComma);
    whole = cleaned.slice(0, split);
    fraction = cleaned.slice(split + 1);
  } else if (lastDot !== -1 || lastComma !== -1) {
    const separator = lastDot !== -1 ? "." : ",";
    const groups = cleaned.split(separator);
    const grouped =
      groups.length > 1 && groups[0].length <= 3 && groups.slice(1).every((group) => group.length === 3);
    if (!grouped) {
      if (groups.length !== 2) return null;
      [whole, fraction] = groups;
    }
  }

  const wholeDigits = whole.replace(/[.,]/g, "");
  if (!/^\d+$/.test(wholeDigits) || !/^\d{0,2}$/.test(fraction)) return null;
  // Grouping inside the whole part must be regular: "1.00.0" is not an amount.
  if (/[.,]/.test(whole) && !/^\d{1,3}([.,]\d{3})+$/.test(whole)) return null;

  const amount = Number(`${wholeDigits}.${fraction || "0"}`);
  return Number.isFinite(amount) ? amount : null;
}
