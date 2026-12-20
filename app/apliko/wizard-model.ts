// The application wizard without its interface: the answers, the steps, the
// checks of each step and the request that is sent. The checks are the
// server's own rules, so a person learns about a problem at the step that
// holds the field instead of at the end.

import {
  ADDRESS_MAX_LENGTH,
  ANNUAL_CONTRIBUTION_CEILING_EUR,
  CONTACT_CHANNELS,
  PREFERRED_LANGUAGES,
  RESIDENCE_COUNTRIES,
  channelPhoneError,
  oneOf,
  personNameError,
  phoneError,
  pledgeAmount,
  pledgeError,
  testIdentifierError,
} from "@/app/api/demo/rules";
import { birthDateError } from "@/lib/birth-date";
import { formatDate, formatMoney } from "@/lib/format";
import {
  DEMO_CENTERS,
  centerForMunicipality,
  organizationUnit,
  pointsForMunicipality,
} from "@/lib/organization";

export const MUNICIPALITIES = DEMO_CENTERS.map((center) => center.municipality);

export type Channel = (typeof CONTACT_CHANNELS)[number];

/** The channels a person can switch on, in the order they are offered. */
export const CHANNELS: ReadonlyArray<{ key: Channel; label: string; description: string }> = [
  { key: "email", label: "Email", description: "Njoftime në adresën e llogarisë." },
  { key: "sms", label: "SMS", description: "Mesazhe të shkurtra në numrin tënd." },
  { key: "phone", label: "Telefon", description: "Thirrje nga Qendra jote." },
  { key: "push", label: "Njoftime push", description: "Njoftime në këtë pajisje." },
];

export type AmountChoice = "none" | "5" | "12" | "20" | "custom";
export const AMOUNT_CHOICES: AmountChoice[] = ["none", "5", "12", "20", "custom"];

export type ConsentKey = "terms" | "declaration" | "politicalDataConsent" | "codeConsent";

/**
 * The four confirmations the server records with an application. Each one says
 * what the server stores, and links to its text where a text exists.
 */
export const CONSENTS: ReadonlyArray<{
  key: ConsentKey;
  statement: string;
  detail: string;
  document?: { href: string; label: string };
  missing: string;
}> = [
  {
    key: "terms",
    statement: "Pranoj kushtet e mjedisit QA.",
    detail: "E kuptoj se ky aplikim është provë dhe nuk krijon anëtarësi zyrtare.",
    document: { href: "/legal#terms", label: "Kushtet e mjedisit QA" },
    missing: "Konfirmo kushtet e mjedisit QA.",
  },
  {
    key: "declaration",
    statement: "Deklaroj se të dhënat që shkrova janë të dhëna testimi.",
    detail: "Asnjë emër, adresë, numër ose kontakt i këtij aplikimi nuk i përket një personi real.",
    missing: "Konfirmo se të dhënat e aplikimit janë të dhëna testimi.",
  },
  {
    key: "politicalDataConsent",
    statement: "Jap pëlqim të qartë për përpunimin QA të të dhënave që zbulojnë bindje politike.",
    detail:
      "Anëtarësimi në një parti zbulon bindje politike. Pëlqimin mund ta tërheqësh në çdo kohë nga portali.",
    document: { href: "/legal#privacy", label: "Njoftimi i privatësisë" },
    missing: "Pa këtë pëlqim aplikimi nuk mund të dorëzohet.",
  },
  {
    key: "codeConsent",
    statement: "Pranoj kodin e sjelljes dhe shqyrtimin njerëzor të aplikimit.",
    detail:
      "Vendimin e merr një person i autorizuar, jo një sistem automatik, dhe çdo vendim ka arsye të shkruar.",
    document: { href: "/legal#conduct", label: "Kodi i sjelljes" },
    missing: "Konfirmo kodin e sjelljes dhe shqyrtimin njerëzor.",
  },
];

export type FormState = {
  firstName: string;
  lastName: string;
  birthDay: string;
  birthMonth: string;
  birthYear: string;
  personalNumber: string;
  municipality: string;
  pointId: string;
  address: string;
  country: string;
  channels: Record<Channel, boolean>;
  phone: string;
  language: string;
  amount: AmountChoice;
  custom: string;
  cadence: "monthly" | "one_time";
  terms: boolean;
  declaration: boolean;
  politicalDataConsent: boolean;
  codeConsent: boolean;
};

export const initialForm: FormState = {
  firstName: "",
  lastName: "",
  birthDay: "",
  birthMonth: "",
  birthYear: "",
  personalNumber: "",
  // Nobody is placed in a Qendra or a Pika they did not choose: both start empty.
  municipality: "",
  pointId: "",
  address: "",
  country: RESIDENCE_COUNTRIES[0],
  channels: { email: false, sms: false, phone: false, push: false },
  phone: "",
  language: PREFERRED_LANGUAGES[0],
  amount: "none",
  custom: "",
  cadence: "monthly",
  terms: false,
  declaration: false,
  politicalDataConsent: false,
  codeConsent: false,
};

export type StepId = "personal" | "center" | "channels" | "contribution" | "declarations" | "review";

/**
 * One name per step, used in the list of steps, in the heading and in the
 * review. `slug` is the address of the step, so the browser's back button
 * means the previous step.
 */
export const STEPS: ReadonlyArray<{
  id: StepId;
  slug: string;
  label: string;
  description: string;
  /** Said once the step is completed. */
  saved: string;
  /** The name of the review's edit control for this step. */
  edit: string;
}> = [
  {
    id: "personal",
    slug: "te-dhenat",
    label: "Të dhënat",
    description: "Si quhesh dhe kur ke lindur. Përdor vetëm të dhëna testimi.",
    saved: "Të dhënat u ruajtën.",
    edit: "Ndrysho të dhënat",
  },
  {
    id: "center",
    slug: "qendra",
    label: "Qendra",
    description: "Zgjidh komunën dhe pikën lokale ku dëshiron të angazhohesh.",
    saved: "Qendra dhe pika u ruajtën.",
    edit: "Ndrysho qendrën dhe pikën",
  },
  {
    id: "channels",
    slug: "komunikimi",
    label: "Komunikimi",
    description: "Njoftimet në portal i merr gjithmonë. Çdo kanal tjetër e zgjedh vetë.",
    saved: "Preferencat e komunikimit u ruajtën.",
    edit: "Ndrysho komunikimin",
  },
  {
    id: "contribution",
    slug: "kontributi",
    label: "Kontributi",
    description: "Kontributi është vullnetar dhe nuk ndryshon asnjë të drejtë të anëtarit.",
    saved: "Zgjedhja e kontributit u ruajt.",
    edit: "Ndrysho kontributin",
  },
  {
    id: "declarations",
    slug: "deklaratat",
    label: "Deklaratat",
    description: "Lexo çfarë konfirmon. Secila deklaratë shënohet veçmas.",
    saved: "Deklaratat u konfirmuan.",
    edit: "Ndrysho deklaratat",
  },
  {
    id: "review",
    slug: "rishikimi",
    label: "Rishikimi",
    description: "Lexo gjithçka që do të dërgohet. Aplikimi dorëzohet vetëm nga kjo faqe.",
    saved: "",
    edit: "",
  },
];

export const REVIEW_INDEX = STEPS.length - 1;
export const DECLARATIONS_INDEX = REVIEW_INDEX - 1;

export function stepIndexOf(id: StepId) {
  return STEPS.findIndex((step) => step.id === id);
}

export function stepIndexFromHash(hash: string) {
  const slug = hash.replace(/^#/, "");
  return STEPS.findIndex((step) => step.slug === slug);
}

/** Every input of the wizard that can carry a message of its own. */
export type FieldKey =
  | "firstName"
  | "lastName"
  | "birthDay"
  | "birthMonth"
  | "birthYear"
  | "personalNumber"
  | "municipality"
  | "pointId"
  | "address"
  | "country"
  | "phone"
  | "language"
  | "custom"
  | "amount"
  | ConsentKey;

export type Problem = { field: FieldKey; message: string };

/** The id of the control of a field; error summaries link to it. */
export const fieldId = (field: FieldKey) => `apliko-${field}`;

const digitsOnly = (value: string) => value.replace(/\D/g, "");

/** The birth date as the server expects it, or an empty string while a part is missing. */
export function birthDateIso(form: Pick<FormState, "birthDay" | "birthMonth" | "birthYear">) {
  const day = digitsOnly(form.birthDay),
    month = digitsOnly(form.birthMonth),
    year = digitsOnly(form.birthYear);
  if (!day || !month || year.length !== 4) return "";
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/** Days in a month of a year; February has 29 in a leap year. */
function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const isoDate = (year: number, month: number, day: number) =>
  `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/**
 * Every problem of the birth date at once, each on its own part: a day the
 * month does not have is the day's problem, an age outside the rule is the
 * year's. The year is judged even while the day or month is wrong, against
 * every date the other parts still allow, so a person fixing the day is not
 * then surprised by the age.
 */
function birthDateProblems(form: FormState): Problem[] {
  const day = form.birthDay.trim(),
    month = form.birthMonth.trim(),
    year = form.birthYear.trim();
  if (!day && !month && !year)
    return [{ field: "birthDay", message: "Shkruaj datëlindjen: ditën, muajin dhe vitin." }];

  const problems: Problem[] = [];
  const dayNumber = /^\d{1,2}$/.test(day) ? Number(day) : 0;
  const monthNumber = /^\d{1,2}$/.test(month) ? Number(month) : 0;
  const yearNumber = /^\d{4}$/.test(year) ? Number(year) : 0;
  const dayInRange = dayNumber >= 1 && dayNumber <= 31;
  const monthInRange = monthNumber >= 1 && monthNumber <= 12;
  // Without a year, February counts its leap day.
  const monthLength = monthInRange ? daysInMonth(yearNumber || 2000, monthNumber) : 31;

  if (!day) problems.push({ field: "birthDay", message: "Shkruaj edhe ditën e lindjes." });
  else if (!dayInRange)
    problems.push({ field: "birthDay", message: "Dita shkruhet me shifra, nga 1 deri në 31." });
  else if (dayNumber > monthLength)
    problems.push({ field: "birthDay", message: "Kjo ditë nuk ekziston në muajin e zgjedhur." });

  if (!month) problems.push({ field: "birthMonth", message: "Shkruaj edhe muajin e lindjes." });
  else if (!monthInRange)
    problems.push({ field: "birthMonth", message: "Muaji shkruhet me shifra, nga 1 deri në 12." });

  if (!year) problems.push({ field: "birthYear", message: "Shkruaj edhe vitin e lindjes." });
  else if (!yearNumber)
    problems.push({ field: "birthYear", message: "Shkruaj vitin me katër shifra, për shembull 1990." });
  else {
    // The earliest and the latest date the typed parts allow; when both break the rule, so does the year.
    const firstMonth = monthInRange ? monthNumber : 1,
      lastMonth = monthInRange ? monthNumber : 12;
    const lastDayOf = daysInMonth(yearNumber, lastMonth);
    const exact = dayInRange && dayNumber <= daysInMonth(yearNumber, firstMonth) && monthInRange;
    const earliest = isoDate(yearNumber, firstMonth, exact ? dayNumber : 1);
    const latest = isoDate(yearNumber, lastMonth, exact ? dayNumber : lastDayOf);
    const early = birthDateError(earliest);
    const message = early && birthDateError(latest) ? early : null;
    if (message) problems.push({ field: "birthYear", message });
  }
  return problems;
}

export function normalizedPhone(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function normalizedIdentifier(value: string) {
  return value.trim().toUpperCase();
}

/** The beginnings the server accepts; VV-DEMO- is the retired spelling of VV-QA-. */
const ACCEPTED_IDENTIFIER_PREFIX = /^(?:TEST|VV-QA|VV-DEMO)-/i;

/**
 * The server's check of the test identifier, worded for the wizard. The wizard names only
 * TEST-, since VV-QA- reads like a member number; the server still accepts both, so only the
 * sentence about the beginning is said here and every other sentence is the server's own.
 */
export function identifierError(value: string): string | null {
  const problem = testIdentifierError(value);
  return problem && !ACCEPTED_IDENTIFIER_PREFIX.test(value)
    ? "Identifikuesi i testimit fillon me TEST-, për shembull TEST-QA2026."
    : problem;
}

export function selectedChannels(form: Pick<FormState, "channels">): Channel[] {
  return CHANNELS.filter((channel) => form.channels[channel.key]).map((channel) => channel.key);
}

/** Longest text the "another amount" field keeps. */
export const CUSTOM_AMOUNT_MAX_LENGTH = 8;

/**
 * What the "another amount" field keeps of the typed text: figures and the
 * separators people write amounts with. A comma is kept rather than dropped,
 * so "2,50" is refused with a reason instead of becoming 250 €.
 */
export function amountText(value: string) {
  return value.replace(/[^\d.,\s]/g, "").slice(0, CUSTOM_AMOUNT_MAX_LENGTH);
}

/** The pledge in whole euro, or null while "another amount" does not hold a valid one. */
export function contributionAmount(form: Pick<FormState, "amount" | "custom">): number | null {
  if (form.amount === "none") return 0;
  if (form.amount !== "custom") return Number(form.amount);
  return form.custom.trim() ? pledgeAmount(form.custom) : null;
}

/** What the choice adds up to in a year, to show it against the yearly ceiling. */
export function yearlyContribution(form: Pick<FormState, "amount" | "custom" | "cadence">) {
  const amount = contributionAmount(form) ?? 0;
  return form.cadence === "monthly" ? amount * 12 : amount;
}

export const CONTRIBUTION_CEILING = ANNUAL_CONTRIBUTION_CEILING_EUR;

/** The problems of one step, in the order of its fields. */
export function stepProblems(id: StepId, form: FormState): Problem[] {
  const problems: Problem[] = [];
  const add = (field: FieldKey, message: string | null | undefined) => {
    if (message) problems.push({ field, message });
  };

  if (id === "personal") {
    const firstName = form.firstName.trim(),
      lastName = form.lastName.trim();
    add("firstName", firstName ? personNameError(firstName, "Emri") : "Shkruaj emrin.");
    add("lastName", lastName ? personNameError(lastName, "Mbiemri") : "Shkruaj mbiemrin.");
    problems.push(...birthDateProblems(form));
    add("personalNumber", identifierError(normalizedIdentifier(form.personalNumber)));
  }

  if (id === "center") {
    const center = centerForMunicipality(form.municipality);
    add("municipality", center ? null : "Zgjidh komunën ku jeton.");
    // Until a municipality is chosen there is no list of points to choose from.
    const point = organizationUnit(form.pointId);
    add(
      "pointId",
      !center || (point?.type === "point" && point.parentId === center.id)
        ? null
        : form.pointId
          ? "Zgjidh një pikë të komunës së zgjedhur."
          : "Zgjidh pikën ose lagjen.",
    );
    add(
      "address",
      form.address.trim().length > ADDRESS_MAX_LENGTH
        ? `Adresa mund të ketë më së shumti ${ADDRESS_MAX_LENGTH} shenja.`
        : null,
    );
  }

  if (id === "channels") {
    const phone = normalizedPhone(form.phone);
    add("phone", phoneError(phone) ?? channelPhoneError(selectedChannels(form), phone));
    add(
      "language",
      (PREFERRED_LANGUAGES as readonly string[]).includes(form.language) ? null : "Zgjidh gjuhën nga lista.",
    );
  }

  if (id === "contribution" && form.amount === "custom") {
    const typed = form.custom.trim();
    if (!typed) add("custom", "Shkruaj shumën në euro të plota, ose zgjidh një nga shumat e gatshme.");
    else if (/^\d+\s*[.,]\s*\d{1,2}$/.test(typed))
      add(
        "custom",
        "Me aplikimin kontributi zgjidhet në euro të plota, për shembull 3. Shumat me cent, si 2,50, pranohen te Donacionet.",
      );
    else if (pledgeAmount(typed) === 0)
      add("custom", "Shuma duhet të jetë së paku 1 €. Për të vazhduar pa pagesë zgjidh “Pa kontribut”.");
    else add("custom", pledgeError(typed, form.cadence));
  }

  if (id === "declarations")
    for (const consent of CONSENTS) add(consent.key, form[consent.key] ? null : consent.missing);

  return problems;
}

/** The earliest step that still has a problem, with its problems. */
export function firstIncompleteStep(form: FormState): { index: number; problems: Problem[] } | null {
  for (let index = 0; index < REVIEW_INDEX; index += 1) {
    const problems = stepProblems(STEPS[index].id, form);
    if (problems.length) return { index, problems };
  }
  return null;
}

/** Where a field named by the server lives: its step and the control that shows the message. */
export function locateServerField(
  field: string | undefined,
  form: Pick<FormState, "amount">,
): { index: number; field: FieldKey } | null {
  const map: Record<string, [StepId, FieldKey]> = {
    firstName: ["personal", "firstName"],
    lastName: ["personal", "lastName"],
    birthDate: ["personal", "birthYear"],
    personalNumber: ["personal", "personalNumber"],
    municipality: ["center", "municipality"],
    centerId: ["center", "municipality"],
    pointId: ["center", "pointId"],
    address: ["center", "address"],
    country: ["center", "country"],
    phone: ["channels", "phone"],
    channels: ["channels", "phone"],
    language: ["channels", "language"],
    // A refused preset amount has no text field to carry the message.
    contribution: ["contribution", form.amount === "custom" ? "custom" : "amount"],
    cadence: ["contribution", "amount"],
    consents: ["declarations", "terms"],
  };
  const found = field ? map[field] : undefined;
  return found ? { index: stepIndexOf(found[0]), field: found[1] } : null;
}

/** The body of the request. `accountEmail` lets the server refuse a session that changed meanwhile. */
export function applicationPayload(form: FormState, accountEmail: string) {
  const amount = contributionAmount(form) ?? 0;
  return {
    action: "submit_application",
    accountEmail,
    firstName: form.firstName.trim(),
    lastName: form.lastName.trim(),
    birthDate: birthDateIso(form),
    municipality: form.municipality,
    centerId: centerForMunicipality(form.municipality)?.id,
    pointId: form.pointId,
    address: form.address.trim(),
    country: form.country,
    phone: normalizedPhone(form.phone),
    language: form.language,
    personalNumber: normalizedIdentifier(form.personalNumber),
    termsAccepted: form.terms,
    declarationAccepted: form.declaration,
    politicalDataConsent: form.politicalDataConsent,
    codeAccepted: form.codeConsent,
    channels: selectedChannels(form),
    contribution: amount,
    cadence: amount === 0 ? "one_time" : form.cadence,
  };
}

/* What the review reads back, in the words of the person rather than in keys. */

export function birthDateText(form: FormState) {
  const iso = birthDateIso(form);
  return iso ? formatDate(iso) : "—";
}

export function centerName(form: Pick<FormState, "municipality">) {
  return centerForMunicipality(form.municipality) ? `Qendra ${form.municipality}` : "—";
}

export function pointName(form: Pick<FormState, "pointId">) {
  return organizationUnit(form.pointId)?.name ?? "—";
}

export function channelsText(form: Pick<FormState, "channels">) {
  const chosen = CHANNELS.filter((channel) => form.channels[channel.key]).map((channel) => channel.label);
  return chosen.length ? `Portali, ${chosen.join(", ")}` : "Vetëm portali";
}

export function contributionText(form: Pick<FormState, "amount" | "custom" | "cadence">) {
  const amount = contributionAmount(form);
  if (!amount) return "Pa kontribut";
  return `${formatMoney(amount)} ${form.cadence === "monthly" ? "çdo muaj" : "një herë"}`;
}

/** The identifier as the server keeps it: only its last four characters. */
export function maskedIdentifier(value: string) {
  const identifier = normalizedIdentifier(value);
  return identifier ? `••••${identifier.slice(-4)}` : "Nuk u shkrua";
}

/* The draft. Answers are kept in this tab under the account that typed them;
   the four confirmations are never stored and are given again before sending. */

export type DraftAnswers = Omit<FormState, ConsentKey>;

const text = (value: unknown, maximum: number) => (typeof value === "string" ? value.slice(0, maximum) : "");

/** Reads stored answers defensively: storage can hold an older shape or anything at all. */
export function answersFromDraft(saved: unknown): Partial<DraftAnswers> {
  if (!saved || typeof saved !== "object") return {};
  const source = saved as Record<string, unknown>;
  const answers: Partial<DraftAnswers> = {
    firstName: text(source.firstName, 80),
    lastName: text(source.lastName, 80),
    birthDay: digitsOnly(text(source.birthDay, 2)),
    birthMonth: digitsOnly(text(source.birthMonth, 2)),
    birthYear: digitsOnly(text(source.birthYear, 4)),
    personalNumber: text(source.personalNumber, 40),
    address: text(source.address, ADDRESS_MAX_LENGTH),
    phone: text(source.phone, 24),
    custom: amountText(text(source.custom, CUSTOM_AMOUNT_MAX_LENGTH)),
  };
  // Drafts written before the date was typed in parts hold one ISO date.
  const legacyDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(source.birthDate, 10));
  if (legacyDate && !answers.birthYear) {
    answers.birthYear = legacyDate[1];
    answers.birthMonth = String(Number(legacyDate[2]));
    answers.birthDay = String(Number(legacyDate[3]));
  }
  if (typeof source.municipality === "string" && MUNICIPALITIES.includes(source.municipality)) {
    answers.municipality = source.municipality;
    const points = pointsForMunicipality(source.municipality);
    answers.pointId = points.find((point) => point.id === source.pointId)?.id ?? "";
  }
  // The server's own list of countries, so a restored answer is one it accepts.
  if (oneOf(RESIDENCE_COUNTRIES, source.country)) answers.country = source.country;
  if ((PREFERRED_LANGUAGES as readonly string[]).includes(String(source.language)))
    answers.language = String(source.language);
  if (source.channels && typeof source.channels === "object") {
    const stored = source.channels as Record<string, unknown>;
    answers.channels = Object.fromEntries(
      CHANNELS.map((channel) => [channel.key, stored[channel.key] === true]),
    ) as Record<Channel, boolean>;
  }
  if (AMOUNT_CHOICES.includes(source.amount as AmountChoice)) answers.amount = source.amount as AmountChoice;
  if (source.cadence === "monthly" || source.cadence === "one_time") answers.cadence = source.cadence;
  return answers;
}

export function draftAnswers(form: FormState): DraftAnswers {
  const answers: Partial<FormState> = { ...form };
  for (const consent of CONSENTS) delete answers[consent.key];
  return answers as DraftAnswers;
}

/** True when the person has typed something worth mentioning on return. */
export function hasAnswers(answers: Partial<DraftAnswers>) {
  return Boolean(
    answers.firstName || answers.lastName || answers.birthYear || answers.address || answers.phone,
  );
}

/** "Fresh Member" becomes a first and a last name; a single word stays the first name. */
export function namesFromDisplayName(displayName: string) {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2 || displayName.includes("@")) return { firstName: "", lastName: "" };
  return { firstName: parts.slice(0, -1).join(" ").slice(0, 80), lastName: parts.at(-1)!.slice(0, 80) };
}
