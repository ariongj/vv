// Input rules of the data API. Pure functions with no server-only imports, so
// the application wizard and the activation form can apply exactly the checks
// the server applies. Every message is written to be shown next to its field.

/** QA ceiling for voluntary contributions per account and calendar year. */
export const ANNUAL_CONTRIBUTION_CEILING_EUR = 2000;
/** A monthly pledge is paid twelve times a year, so it has its own maximum. */
export const MONTHLY_PLEDGE_MAXIMUM_EUR = Math.floor(ANNUAL_CONTRIBUTION_CEILING_EUR / 12);

export const NAME_MAX_LENGTH = 80;
export const ADDRESS_MAX_LENGTH = 160;
export const PREFERRED_LANGUAGES = ["Shqip", "Srpski", "English"] as const;
export const CONTACT_CHANNELS = ["email", "sms", "phone", "push"] as const;
// The lists the interface offers to choose from. The server accepts nothing
// outside them, so a value typed by hand cannot pass for a choice.
export const RESIDENCE_COUNTRIES = ["Kosovë", "Shqipëri", "Gjermani", "Zvicër", "Tjetër"] as const;
export const IDEA_CATEGORIES = ["Shërbime lokale", "Organizim", "Politika publike", "Tjetër"] as const;
export const VOLUNTEER_OPPORTUNITY_IDS = [
  "volunteer-welcome",
  "volunteer-access",
  "volunteer-digital",
] as const;
export const POPULATION_BATCH_SIZES = [500, 1000, 2500, 5000] as const;
export const SOURCE_LABEL_MAX_LENGTH = 100;

/** True when the value is one entry of the list, compared exactly. */
export function oneOf<T extends string | number>(list: readonly T[], value: unknown): value is T {
  return (list as readonly unknown[]).includes(value);
}

/**
 * The one rule for a person's name, wherever it is typed: the application, a
 * correction of the profile and the name of an account. Letters with their
 * combining marks, spaces, full stops, apostrophes and hyphens, beginning with
 * a letter. Digits are never part of a name.
 */
const PERSON_NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;
const PERSON_NAME_CHARACTERS = /^[\p{L}\p{M} .'’-]*$/u;
/** The characters a name may hold, in the words every message about a name uses. */
export const PERSON_NAME_ALLOWED = "shkronja, hapësira, pikë, apostrof ose vizë";
const PHONE_EXAMPLE = "+383 44 123 456";
const IDENTIFIER_EXAMPLE = "TEST-QA2026";

/** Albanian thousands separator, without relying on the runtime's locale data. */
export function formatEuro(amount: number) {
  return `${groupThousands(Math.trunc(amount))} €`;
}

/** An amount kept in cents, written as formatCents of lib/format writes it: "2.000 €", "41,66 €". */
export function formatEuroCents(cents: number) {
  const total = Math.round(Math.abs(cents));
  const rest = total % 100;
  const fraction = rest ? `,${rest < 10 ? "0" : ""}${rest}` : "";
  return `${cents < 0 && total ? "-" : ""}${groupThousands(Math.floor(total / 100))}${fraction} €`;
}

function groupThousands(whole: number) {
  return String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Why a name breaks PERSON_NAME_PATTERN, in the same sentence on every form and in every answer of the server. */
export function personNameError(value: string, label: "Emri" | "Mbiemri"): string | null {
  if ([...value].filter((character) => /\p{L}/u.test(character)).length < 2)
    return `${label} duhet të ketë së paku dy shkronja.`;
  if (value.length > NAME_MAX_LENGTH) return `${label} mund të ketë më së shumti ${NAME_MAX_LENGTH} shenja.`;
  if (!PERSON_NAME_CHARACTERS.test(value))
    return `${label} mund të përmbajë vetëm ${PERSON_NAME_ALLOWED}.`;
  if (!PERSON_NAME_PATTERN.test(value)) return `${label} duhet të fillojë me shkronjë.`;
  return null;
}

/** An empty value is allowed here; whether a number is required depends on the channels. */
export function phoneError(value: string): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  if (
    value.length > 24 ||
    !/^\+?[\d\s()./-]+$/.test(value) ||
    value.lastIndexOf("+") > 0 ||
    digits.length < 8 ||
    digits.length > 15
  )
    return `Shkruaj një numër telefoni të vlefshëm, për shembull ${PHONE_EXAMPLE}.`;
  return null;
}

/** SMS and phone contact need a number that can actually be reached. */
export function channelPhoneError(channels: readonly string[], phone: string): string | null {
  if (!channels.includes("sms") && !channels.includes("phone")) return null;
  if (phone && !phoneError(phone)) return null;
  return `Për SMS ose telefonata nevojitet një numër telefoni i vlefshëm, për shembull ${PHONE_EXAMPLE}.`;
}

/** Test identifier of the application: a known prefix, then a short code. Optional. */
export function testIdentifierError(value: string): string | null {
  if (!value) return null;
  // VV-DEMO- is the retired spelling of VV-QA-; codes written with it stay valid.
  const match = /^(TEST|VV-QA|VV-DEMO)-([\s\S]*)$/i.exec(value);
  if (!match)
    return `Identifikuesi i testimit duhet të fillojë me TEST- ose VV-QA-, për shembull ${IDENTIFIER_EXAMPLE}.`;
  const code = match[2];
  if (!/^[A-Z0-9-]*$/i.test(code))
    return "Pas prefiksit lejohen vetëm shkronjat A–Z, shifra dhe viza, pa hapësira.";
  if (code.length < 4)
    return `Identifikuesi është shumë i shkurtër: shkruaj së paku katër shenja pas prefiksit, për shembull ${IDENTIFIER_EXAMPLE}.`;
  if (code.length > 20)
    return "Identifikuesi është shumë i gjatë: lejohen më së shumti njëzet shenja pas prefiksit.";
  return null;
}

/** Whole euro amount of a pledge, or null when the value is not one. */
export function pledgeAmount(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return 0;
  if (typeof value === "number") return Number.isInteger(value) ? value : null;
  if (typeof value === "string" && /^\d{1,6}$/.test(value.trim())) return Number(value.trim());
  return null;
}

/** Why a monthly amount is too high; the same sentence in the wizard and in the portal. */
export const MONTHLY_LIMIT_MESSAGE = `Kontributi mujor paguhet dymbëdhjetë herë në vit, ndaj kufiri vjetor QA prej ${formatEuro(ANNUAL_CONTRIBUTION_CEILING_EUR)} lejon më së shumti ${formatEuro(MONTHLY_PLEDGE_MAXIMUM_EUR)} në muaj.`;

/** The smallest contribution the portal records, in cents. */
export const CONTRIBUTION_MINIMUM_CENTS = 100;

/**
 * Whole cents a month that twelve payments keep within what is left of the
 * yearly ceiling, and never above the monthly maximum.
 */
export function monthlyRoomCents(remainingCents: number) {
  return Math.min(MONTHLY_PLEDGE_MAXIMUM_EUR * 100, Math.floor(Math.max(0, remainingCents) / 12));
}

/**
 * Why a contribution does not fit in what is left of the yearly ceiling: the
 * sentence the data API answers with, which the portal shows before sending.
 * Nothing below the smallest accepted amount (1 €) is offered, for a month or
 * for the year, and a pledge made with the application is named when it counts.
 */
export function annualCeilingMessage(
  cadence: "monthly" | "one_time",
  remainingCents: number,
  pledgeCents: number,
) {
  const ceiling = formatEuro(ANNUAL_CONTRIBUTION_CEILING_EUR);
  const monthly = monthlyRoomCents(remainingCents);
  const monthlyAdvice =
    monthly >= CONTRIBUTION_MINIMUM_CENTS
      ? `, pra më së shumti ${formatEuroCents(monthly)} në muaj.`
      : ", por vetëm si kontribut i njëhershëm.";
  const pledgeNote = pledgeCents
    ? ` Në këtë kufi llogaritet edhe kontributi prej ${formatEuroCents(pledgeCents)} i premtuar në aplikim.`
    : "";
  return (
    (remainingCents < CONTRIBUTION_MINIMUM_CENTS
      ? `Kufiri vjetor QA prej ${ceiling} është arritur për këtë vit.`
      : cadence === "monthly"
        ? `Ky kontribut mujor paguhet dymbëdhjetë herë dhe do ta kalonte kufirin vjetor QA prej ${ceiling}. Këtë vit mund të shtosh edhe ${formatEuroCents(remainingCents)}${monthlyAdvice}`
        : `Ky kontribut do ta kalonte kufirin vjetor QA prej ${ceiling}. Këtë vit mund të shtosh edhe ${formatEuroCents(remainingCents)}.`) +
    pledgeNote
  );
}

/**
 * How much of the yearly ceiling an amount takes. A monthly amount is paid
 * twelve times a year, wherever it is given: as the pledge of an application
 * or as a contribution in the portal.
 */
export function yearlyCents(amountCents: number, cadence: "monthly" | "one_time") {
  return cadence === "monthly" ? amountCents * 12 : amountCents;
}

/** The pledge made with an application counts against the yearly ceiling. */
export function pledgeError(value: unknown, cadence: "monthly" | "one_time"): string | null {
  const amount = pledgeAmount(value);
  if (amount === null) return "Shkruaj kontributin me euro të plota, pa presje dhe pa shkronja.";
  if (amount < 0 || amount > ANNUAL_CONTRIBUTION_CEILING_EUR)
    return `Kontributi QA duhet të jetë ndërmjet 0 € dhe ${formatEuro(ANNUAL_CONTRIBUTION_CEILING_EUR)}.`;
  if (cadence === "monthly" && amount > MONTHLY_PLEDGE_MAXIMUM_EUR) return MONTHLY_LIMIT_MESSAGE;
  return null;
}

/** Amount of a simulated contribution in cents, or null when it is not a valid amount. */
export function contributionCents(value: unknown): number | null {
  const amount =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d{1,6}(?:[.,]\d{1,2})?$/.test(value.trim())
        ? Number(value.trim().replace(",", "."))
        : Number.NaN;
  if (!Number.isFinite(amount)) return null;
  const cents = Math.round(amount * 100);
  return Math.abs(amount * 100 - cents) < 1e-6 ? cents : null;
}

/**
 * Member numbers are compared without regard to letter case or stray spaces.
 * Numbers issued as VV-DEMO-… were renamed to VV-QA-… in the registry, so a
 * member who still holds the old spelling reaches the same record.
 */
export function normalizeMemberNumber(value: unknown) {
  return typeof value === "string"
    ? value
        .replace(/\s+/g, "")
        .toUpperCase()
        .replace(/^VV-DEMO-/, "VV-QA-")
    : "";
}

/**
 * Application references begin with APL-QA-, so they no longer look like
 * member numbers (VV-QA-02481, VV-QA-M-…). References issued before carry
 * VV-QA- and stay valid wherever a reference is read or searched.
 */
export const APPLICATION_REFERENCE_PREFIX = "APL-QA";
export const LEGACY_APPLICATION_REFERENCE_PREFIX = "VV-QA";
const APPLICATION_REFERENCE_SHAPE = /^(?:APL-QA|VV-QA)-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

/** True for an application reference of either spelling, whatever the letter case or stray spaces. */
export function isApplicationReference(value: string) {
  return APPLICATION_REFERENCE_SHAPE.test(value.replace(/\s+/g, "").toUpperCase());
}

/**
 * The part of a typed reference after its fixed beginning, in either
 * spelling, so a search finds a reference whichever beginning was copied.
 */
export function applicationReferenceCode(value: string) {
  return value.replace(/^(?:APL-QA|VV-QA)-/i, "");
}

export function memberNumberError(value: string): string | null {
  if (!value) return "Shkruaj numrin e anëtarit.";
  if (isApplicationReference(value))
    return "Kjo është referencë aplikimi, jo numër anëtari. Statusin e aplikimit e sheh te faqja e aplikimit dhe në portal.";
  if (!/^VV-QA-[A-Z0-9][A-Z0-9-]{2,23}$/.test(value))
    return "Numri i anëtarit fillon me VV-QA- dhe vazhdon me shkronja ose shifra, për shembull VV-QA-02481.";
  return null;
}

export function registryEmailError(value: string): string | null {
  if (!value) return "Shkruaj emailin me të cilin je regjistruar si anëtar.";
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    return "Shkruaj një adresë emaili të plotë, për shembull emri@example.com.";
  if (!/@(?:[a-z0-9-]+\.)*example\.com$/.test(value))
    return "Në mjedisin QA pranohen vetëm adresa testimi që mbarojnë me @example.com.";
  return null;
}

/**
 * A ballot is only secret inside a group. With fewer voters than this the
 * published result would give away what each of them chose.
 */
export const SECRET_BALLOT_MINIMUM_ELECTORATE = 5;

export function secretBallotElectorateError(ballotType: string, eligibleVoters: number): string | null {
  if (ballotType !== "secret" || eligibleVoters >= SECRET_BALLOT_MINIMUM_ELECTORATE) return null;
  return `Votimi i fshehtë kërkon së paku ${SECRET_BALLOT_MINIMUM_ELECTORATE} anëtarë me të drejtë vote, sepse në një grup më të vogël rezultati do ta zbulonte zgjedhjen e secilit. Kjo audiencë ka ${eligibleVoters}. Zgjidh një audiencë më të gjerë ose votim të hapur.`;
}

/**
 * A notification someone has read is deleted this long after it was read. Unread notifications are kept until they
 * are read, so nothing disappears before the person has seen it.
 */
export const READ_NOTIFICATION_RETENTION_DAYS = 180;

/** Text that must be a bounded, single-purpose identifier (record ids, opportunity keys). */
export function isRecordId(value: unknown, maximum = 120): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maximum && /^[\w.:-]+$/.test(value);
}

/**
 * The spellings of a search term that differ only in the case of letters
 * outside ASCII, which SQLite's LIKE compares exactly. Only the first four
 * such letters vary, so a term yields at most sixteen spellings.
 */
export function caseVariants(term: string): string[] {
  let variants = [""];
  let varied = 0;
  for (const character of term) {
    const lower = character.toLocaleLowerCase("sq");
    const upper = character.toLocaleUpperCase("sq");
    const outsideAscii = character.codePointAt(0)! > 127;
    if (outsideAscii && lower !== upper && lower.length === 1 && upper.length === 1 && varied < 4) {
      varied += 1;
      variants = variants.flatMap((start) => [start + lower, start + upper]);
    } else variants = variants.map((start) => start + character);
  }
  return variants;
}

/**
 * Once results are visible, the tally of a secret ballot by option would show
 * how each person chose when only a handful voted. Below the same minimum the
 * electorate needs, only the number of ballots cast is given.
 */
export function withholdSmallSecretTallies<
  Poll extends { id?: unknown; ballot_type?: unknown },
  Vote extends { poll_id?: unknown; vote_count?: unknown },
>(polls: Poll[], votes: Vote[]) {
  const secret = new Set(
    polls.filter((poll) => poll.ballot_type === "secret").map((poll) => String(poll.id)),
  );
  const cast = new Map<string, number>();
  for (const vote of votes)
    cast.set(String(vote.poll_id), (cast.get(String(vote.poll_id)) ?? 0) + Number(vote.vote_count ?? 0));
  const withheld = new Set(
    [...cast]
      .filter(([id, ballots]) => secret.has(id) && ballots > 0 && ballots < SECRET_BALLOT_MINIMUM_ELECTORATE)
      .map(([id]) => id),
  );
  return {
    polls: polls.map((poll): Poll & { results_withheld?: 1; ballots_cast?: number } =>
      withheld.has(String(poll.id))
        ? { ...poll, results_withheld: 1, ballots_cast: cast.get(String(poll.id)) }
        : poll,
    ),
    votes: votes.filter((vote) => !withheld.has(String(vote.poll_id))),
  };
}
