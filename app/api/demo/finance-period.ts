// The periods and the three files of the finance console. Kept free of imports
// so the tests can load the file on its own. Days and months are counted in
// Kosovo time, the way the console shows every date.

const ZONE = "Europe/Belgrade";
let dayFormatter: Intl.DateTimeFormat | null = null;

/** "2026-12-13": the calendar day of a moment in Kosovo. */
export function kosovoDay(moment: number) {
  dayFormatter ??= new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return dayFormatter.format(new Date(moment));
}

/** The moment a Kosovo calendar day begins. */
export function kosovoMidnight(year: number, month: number, day: number) {
  const guess = Date.UTC(year, month - 1, day);
  // Read the guess back in Kosovo and move it by the difference, twice, so a change of clock is followed.
  let moment = guess;
  for (let step = 0; step < 2; step += 1) {
    const [y, m, d] = kosovoDay(moment).split("-").map(Number);
    const hour = Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", hourCycle: "h23" }).format(
        new Date(moment),
      ),
    );
    const shown = Date.UTC(y, m - 1, d, hour);
    moment -= shown - guess;
  }
  return moment;
}

export type FinancePeriod = { month: string; from: number; to: number };

/**
 * A month as the console sends it, "2026-11", or "all" / nothing for the whole
 * register. Returns null for the whole register and "invalid" for anything else.
 */
export function financePeriod(value: unknown): FinancePeriod | null | "invalid" {
  if (value === undefined || value === null || value === "" || value === "all") return null;
  if (typeof value !== "string") return "invalid";
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return "invalid";
  const year = Number(match[1]),
    month = Number(match[2]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return "invalid";
  const next = month === 12 ? [year + 1, 1] : [year, month + 1];
  return { month: value, from: kosovoMidnight(year, month, 1), to: kosovoMidnight(next[0], next[1], 1) };
}

export type ContributionLine = {
  transaction_reference: string;
  amount_cents: number;
  payment_type: string;
  status: string;
  created_at: number;
};

const TYPE_WORD: Record<string, string> = { recurring: "Mujor", one_time: "Një herë" };
const STATUS_WORD: Record<string, string> = { simulated: "Simuluar" };
const euros = (cents: number) => (cents / 100).toFixed(2);

/** One row per contribution, for accounting. */
export function accountingCsv(rows: ContributionLine[]) {
  return [
    "Referenca,Shuma (EUR),Lloji,Statusi,Krijuar (UTC)",
    ...rows.map((row) =>
      [
        row.transaction_reference,
        euros(Number(row.amount_cents)),
        TYPE_WORD[row.payment_type] ?? row.payment_type,
        STATUS_WORD[row.status] ?? row.status,
        new Date(Number(row.created_at)).toISOString(),
      ].join(","),
    ),
  ].join("\n");
}

/** Totals by Kosovo month and type, with a closing total, for reporting. */
export function monthlyCsv(rows: ContributionLine[]) {
  const groups = new Map<string, { count: number; cents: number }>();
  let count = 0,
    cents = 0;
  for (const row of rows) {
    const key = `${kosovoDay(Number(row.created_at)).slice(0, 7)},${TYPE_WORD[row.payment_type] ?? row.payment_type}`;
    const group = groups.get(key) ?? { count: 0, cents: 0 };
    group.count += 1;
    group.cents += Number(row.amount_cents);
    groups.set(key, group);
    count += 1;
    cents += Number(row.amount_cents);
  }
  return [
    "Muaji,Lloji,Kontribute,Shuma (EUR)",
    ...[...groups.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, group]) => `${key},${group.count},${euros(group.cents)}`),
    `Gjithsej,,${count},${euros(cents)}`,
  ].join("\n");
}

/** Totals by Kosovo day, to compare with the bank; in this environment no money moves. */
export function dailyCsv(rows: ContributionLine[]) {
  const days = new Map<string, { count: number; cents: number }>();
  for (const row of rows) {
    const key = kosovoDay(Number(row.created_at));
    const day = days.get(key) ?? { count: 0, cents: 0 };
    day.count += 1;
    day.cents += Number(row.amount_cents);
    days.set(key, day);
  }
  return [
    "Dita,Kontribute,Shuma e regjistruar (EUR),Shuma e marrë nga banka (EUR),Lëvizje parash",
    ...[...days.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, day]) => `${key},${day.count},${euros(day.cents)},0.00,Jo (simulim)`),
  ].join("\n");
}
