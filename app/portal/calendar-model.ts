// The calendar of the events module as plain data: events grouped by month and
// day, and the days of a month laid out in weeks. Every day is a day in Kosovo
// time, as the times on the page are. Nothing here renders anything.

import { dateParts, type DateInput, dayHeading, dayKey, monthHeading } from "@/lib/format";

export type DayGroup<T> = { dayKey: string; heading: string; items: T[] };
export type MonthGroup<T> = { monthKey: string; heading: string; days: DayGroup<T>[] };
/** A day of the month grid; null fills the days of the weeks before the first and after the last. */
export type MonthCell = { key: string; day: number } | null;

/** Two digits for a month or day in a date key, as dayKey writes them: "2026-03-09". */
const two = (value: number) => `${value < 10 ? "0" : ""}${value}`;

/** The month of a moment in Kosovo time, as "2026-12"; "" when the value is not a date. */
export function monthOf(value: DateInput) {
  const parts = dateParts(value);
  return parts ? `${parts.year}-${two(parts.month)}` : "";
}

/** The year and calendar month (January is 1) of a month key such as "2026-12". */
export function monthParts(key: string) {
  const [year, month] = key.split("-").map(Number);
  return { year, month };
}

/** The month some months before or after a month key: addMonths("2026-12", 1) is "2027-01". */
export function addMonths(key: string, delta: number) {
  const { year, month } = monthParts(key);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${two(date.getUTCMonth() + 1)}`;
}

/** The heading of a month key: "Dhjetor 2026". */
export const monthKeyHeading = (key: string) => monthHeading(`${key}-01`);

/**
 * Events in the order of their start, under their month and then their day.
 * A day starts at midnight in Kosovo: an event at 23:30 UTC on 12 December
 * belongs to 13 December.
 */
export function groupByDay<T extends { event_date: number }>(events: T[], now: number): MonthGroup<T>[] {
  const months: MonthGroup<T>[] = [];
  for (const event of [...events].sort((a, b) => a.event_date - b.event_date)) {
    const key = dayKey(event.event_date);
    if (!key) continue;
    const monthKey = key.slice(0, 7);
    let month = months.at(-1);
    if (month?.monthKey !== monthKey) {
      month = { monthKey, heading: monthHeading(event.event_date), days: [] };
      months.push(month);
    }
    let day = month.days.at(-1);
    if (day?.dayKey !== key) {
      day = { dayKey: key, heading: dayHeading(event.event_date, now), items: [] };
      month.days.push(day);
    }
    day.items.push(event);
  }
  return months;
}

/** The days of a month in weeks from Monday to Sunday, each week of seven cells. */
export function monthGrid(year: number, month: number): MonthCell[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  // Sunday is 0 in JavaScript; the week here starts on Monday.
  const before = (first.getUTCDay() + 6) % 7;
  const cells: MonthCell[] = Array.from({ length: before }, () => null);
  for (let day = 1; day <= length; day += 1) cells.push({ key: `${year}-${two(month)}-${two(day)}`, day });
  while (cells.length % 7) cells.push(null);
  const weeks: MonthCell[][] = [];
  for (let start = 0; start < cells.length; start += 7) weeks.push(cells.slice(start, start + 7));
  return weeks;
}

/** The weekdays of the grid's header, Monday first: the short name and the full one. */
export const WEEKDAYS = [
  ["Hë", "e hënë"],
  ["Ma", "e martë"],
  ["Më", "e mërkurë"],
  ["En", "e enjte"],
  ["Pr", "e premte"],
  ["Sh", "e shtunë"],
  ["Di", "e diel"],
] as const;

/** How many minutes Kosovo time is ahead of UTC at a moment: 60 in winter, 120 in summer. */
export function kosovoOffsetMinutes(at: number) {
  const parts = dateParts(at);
  if (!parts) return 0;
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return Math.round((wall - Math.floor(at / 60_000) * 60_000) / 60_000);
}
