// Rules for how the privacy team handles a member's request about their own
// data. Kept free of imports so the tests can load the file on its own.

export const PRIVACY_MESSAGE_MIN = 8;
export const PRIVACY_MESSAGE_MAX = 1000;

/** The states a privacy request can be in, as the member reads them. */
export const PRIVACY_STATUS_WORDS: Record<string, string> = {
  open: "e hapur",
  in_progress: "në trajtim",
  completed: "e përfunduar",
  restricted: "me përpunim të kufizuar",
};

/** Where a request may go from each state. A completed request is final. */
export const PRIVACY_TRANSITIONS: Record<string, string[]> = {
  open: ["in_progress", "completed", "restricted"],
  in_progress: ["completed", "restricted"],
  restricted: ["in_progress", "completed"],
  completed: [],
};

/**
 * Whether the written message that goes with a status change is acceptable.
 * Completing a request is the answer to the member and restricting processing
 * needs its reason, so both must say something; taking a request into work
 * may go without a message, and the member then reads a standard sentence.
 */
export function privacyMessageError(status: string, message: string): string | null {
  const length = message.trim().length;
  if (length > PRIVACY_MESSAGE_MAX) return `Mesazhi mund të ketë më së shumti ${PRIVACY_MESSAGE_MAX} shenja.`;
  if (status === "completed" && length < PRIVACY_MESSAGE_MIN)
    return `Shkruaj përgjigjen për anëtarin me së paku ${PRIVACY_MESSAGE_MIN} shenja. Anëtari e lexon këtë tekst kur kërkesa mbyllet.`;
  if (status === "restricted" && length < PRIVACY_MESSAGE_MIN)
    return `Shkruaj arsyen e kufizimit me së paku ${PRIVACY_MESSAGE_MIN} shenja. Anëtari e lexon këtë arsye.`;
  if (length > 0 && length < PRIVACY_MESSAGE_MIN)
    return `Mesazhi duhet të ketë së paku ${PRIVACY_MESSAGE_MIN} shenja, ose lëre bosh.`;
  return null;
}

/** What the member reads when a request changes state without a written message. */
export function privacyStatusNotice(reference: string, status: string): { title: string; body: string } {
  const titles: Record<string, string> = {
    in_progress: `Kërkesa ${reference} është në trajtim`,
    completed: `Kërkesa ${reference} u përfundua`,
    restricted: `Përpunimi i të dhënave u kufizua për kërkesën ${reference}`,
    open: `Kërkesa ${reference} u rihap`,
  };
  const bodies: Record<string, string> = {
    in_progress:
      "Një person i ekipit të privatësisë e ka marrë kërkesën tënde në trajtim. Do të marrësh përgjigje brenda afatit.",
    completed: "Kërkesa jote u përfundua nga ekipi i privatësisë.",
    restricted: "Të dhënat e tua nuk përpunohen më derisa kërkesa të sqarohet.",
    open: "Kërkesa jote është përsëri e hapur.",
  };
  return {
    title: titles[status] ?? `Kërkesa ${reference} u përditësua`,
    body: bodies[status] ?? "Kërkesa jote u përditësua.",
  };
}

/** The profile fields the privacy team may correct after verifying a correction request. */
export const CORRECTABLE_FIELDS: Record<string, string> = {
  phone: "Telefoni",
  first_name: "Emri",
  last_name: "Mbiemri",
  address: "Adresa",
};

/** A note to the member or to the team: written, and not longer than a message. */
export function privacyNoteError(kind: unknown, body: string): string | null {
  if (kind !== "answer" && kind !== "note")
    return "Zgjidh nëse po i shkruan anëtarit apo po lë një shënim të brendshëm.";
  const length = body.trim().length;
  if (length < PRIVACY_MESSAGE_MIN)
    return kind === "answer"
      ? `Shkruaj përgjigjen për anëtarin me së paku ${PRIVACY_MESSAGE_MIN} shenja.`
      : `Shkruaj shënimin me së paku ${PRIVACY_MESSAGE_MIN} shenja.`;
  if (length > PRIVACY_MESSAGE_MAX) return `Teksti mund të ketë më së shumti ${PRIVACY_MESSAGE_MAX} shenja.`;
  return null;
}
