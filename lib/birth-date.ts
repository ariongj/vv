/** Youngest age at which a membership application is accepted. */
export const MINIMUM_MEMBERSHIP_AGE = 16;
/** Oldest age accepted as a plausible birth date rather than a typing mistake. */
export const MAXIMUM_PLAUSIBLE_AGE = 120;
/** The rule in one sentence, for the hint under the field. */
export const BIRTH_DATE_RULE = `Anëtarësimi kërkon moshën ${MINIMUM_MEMBERSHIP_AGE} vjeç e lart.`;

/** Calendar date in Kosovo, so a birthday counts from local midnight. */
export function localToday(now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Belgrade",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/** Completed years between two ISO calendar dates. */
export function ageOn(birthDate: string, today: string): number {
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

export function birthDateError(value: string, today = localToday()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "Shkruaj një datëlindje të vlefshme.";
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value || value < "1900-01-01")
    return "Shkruaj një datëlindje të vlefshme, nga viti 1900 e tutje.";
  if (value > today) return "Datëlindja nuk mund të jetë në të ardhmen.";
  const age = ageOn(value, today);
  if (age < MINIMUM_MEMBERSHIP_AGE)
    return `Për t'u anëtarësuar duhet të kesh mbushur ${MINIMUM_MEMBERSHIP_AGE} vjeç.`;
  if (age > MAXIMUM_PLAUSIBLE_AGE) return "Kontrollo vitin e lindjes: data duket shumë e hershme.";
  return null;
}
