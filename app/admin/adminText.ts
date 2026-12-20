// The words the administration console shows for stored values. The database
// keeps short English codes; a person only ever reads the Albanian phrase.
// A code this file does not know is shown as "Gjendje e panjohur", never raw.

import type { ShellIconName } from "@/app/components/ShellIcon";
import { organizationUnit } from "@/lib/organization";
import { dateParts, formatCents, formatDateTime, formatNumber } from "@/lib/format";

export type Tone = "success" | "warning" | "danger" | "info" | "neutral";
export type StateText = { label: string; tone: Tone };

const UNKNOWN: StateText = { label: "Gjendje e panjohur", tone: "neutral" };

function reader(table: Record<string, StateText>) {
  return (code: string | null | undefined): StateText => (code && table[code]) || UNKNOWN;
}

export const APPLICATION_STATES: Record<string, StateText> = {
  submitted: { label: "Dorëzuar", tone: "info" },
  local_review: { label: "Shqyrtim lokal", tone: "warning" },
  under_local_review: { label: "Në shqyrtim", tone: "warning" },
  additional_information_requested: { label: "Kërkohen informata", tone: "warning" },
  approved: { label: "Aprovuar", tone: "success" },
  suspended: { label: "Pezulluar", tone: "danger" },
  declined: { label: "Refuzuar", tone: "danger" },
  rejected: { label: "Refuzuar", tone: "danger" },
  withdrawn: { label: "Tërhequr", tone: "neutral" },
  archived: { label: "Arkivuar", tone: "neutral" },
};
export const applicationState = reader(APPLICATION_STATES);

/** Applications that still wait for a person to decide. */
export const PENDING_APPLICATION_STATES = [
  "submitted",
  "local_review",
  "under_local_review",
  "additional_information_requested",
];

export const memberState = reader({
  active: { label: "Aktiv", tone: "success" },
  suspended: { label: "Pezulluar", tone: "danger" },
  inactive: { label: "Joaktiv", tone: "neutral" },
});

export const activationState = reader({
  human_review: { label: "Pret shqyrtim", tone: "warning" },
  verified: { label: "Verifikuar", tone: "success" },
  rejected: { label: "Refuzuar", tone: "danger" },
});

export const eventState = reader({
  draft: { label: "Draft", tone: "warning" },
  published: { label: "Publikuar", tone: "success" },
  cancelled: { label: "Anuluar", tone: "neutral" },
});

/** A member's registration for an event, as the audit log records it; a cancelled one reads as the event's. */
const rsvpState = reader({
  going: { label: "Regjistruar", tone: "success" },
  waitlist: { label: "Në listën e pritjes", tone: "warning" },
});

export const contentState = reader({
  draft: { label: "Draft", tone: "warning" },
  published: { label: "Publikuar", tone: "success" },
  withdrawn: { label: "Tërhequr", tone: "neutral" },
});

export const contributionState = reader({
  simulated: { label: "Simuluar", tone: "neutral" },
  pending: { label: "Në pritje", tone: "warning" },
  succeeded: { label: "E kryer", tone: "success" },
  failed: { label: "E dështuar", tone: "danger" },
  refunded: { label: "E kthyer", tone: "neutral" },
});

export const suggestionState = reader({
  submitted: { label: "E re", tone: "info" },
  in_review: { label: "Në shqyrtim", tone: "warning" },
  assigned: { label: "E caktuar", tone: "success" },
  answered: { label: "Me përgjigje", tone: "neutral" },
  closed: { label: "E mbyllur", tone: "neutral" },
});

export const privacyState = reader({
  open: { label: "E hapur", tone: "info" },
  in_progress: { label: "Në trajtim", tone: "warning" },
  restricted: { label: "E kufizuar", tone: "neutral" },
  completed: { label: "Përfunduar", tone: "success" },
});

export const operationState = reader({
  planned: { label: "I planifikuar", tone: "info" },
  running: { label: "Në ekzekutim", tone: "warning" },
  completed: { label: "I përfunduar", tone: "success" },
  failed: { label: "I dështuar", tone: "danger" },
  cancelled: { label: "I anuluar", tone: "neutral" },
});

export const campaignState = reader({
  portal_delivered: { label: "Dërguar në portal", tone: "success" },
  test_created: { label: "Vetëm provë, pa dërgim", tone: "neutral" },
});

function word(table: Record<string, string>, fallback: string) {
  return (code: string | null | undefined) => (code && table[code]) || fallback;
}

export const visibilityLabel = word(
  { public: "Publike", members: "Vetëm anëtarë", private: "Me ftesë" },
  "Dukshmëri e panjohur",
);
export const paymentTypeLabel = word({ recurring: "Mujor", one_time: "Një herë" }, "Lloj i panjohur");
export const privacyTypeLabel = word(
  {
    export: "Eksport i të dhënave",
    correction: "Korrigjim i të dhënave",
    withdrawal: "Tërheqje e pëlqimit",
    contact: "Kontakt për privatësinë",
  },
  "Kërkesë tjetër",
);
export const channelLabel = word(
  { inapp: "Brenda portalit", email: "Email", sms: "SMS", push: "Njoftim push", phone: "Telefon" },
  "Kanal i panjohur",
);
export const languageLabel = word({ sq: "Shqip", sr: "Srpski", en: "English" }, "Gjuhë tjetër");
export const surfaceLabel = word(
  { public: "Faqja publike", member: "Portali i anëtarit", resources: "Burimet e anëtarit" },
  "Vend tjetër",
);
export const roleLabel = word(
  { coordinator: "Koordinim", finance: "Financa", privacy: "Privatësi", auditor: "Auditim" },
  "Rol tjetër",
);
export const ballotLabel = word({ secret: "Sekrete", identified: "E identifikuar" }, "Lloj i panjohur");
export const resultRuleLabel = word(
  { after_close: "Pas mbylljes", after_audit: "Pas miratimit të auditit" },
  "Rregull i panjohur",
);
export const exportTypeLabel = word(
  { accounting: "Eksport kontabiliteti", legal: "Përmbledhje mujore", settlements: "Pajtimi ditor" },
  "Eksport",
);

/** The name of a Center or Point; an id that is not in the catalogue is described, not printed. */
export function unitName(unitId: string | null | undefined, fallback = "Njësi e panjohur") {
  if (!unitId) return fallback;
  return organizationUnit(unitId)?.name ?? fallback;
}

/** A unit in a choice list: Points read "Pika …" once, whatever the stored name already says. */
export function unitOptionName(name: string, type?: string | null) {
  return type === "point" && !/^pika\b/i.test(name.trim()) ? `Pika ${name}` : name;
}

export function municipalityName(centerId: string | null | undefined, fallback = "Pa qendër") {
  if (!centerId) return fallback;
  return organizationUnit(centerId)?.municipality ?? unitName(centerId, fallback);
}

/** "Emri Mbiemri", or the fallback when the record carries no name. */
export function personName(first?: string | null, last?: string | null, fallback = "") {
  return [first, last].filter(Boolean).join(" ").trim() || fallback;
}

/**
 * The moment a calendar date and a clock time name in Kosovo, as a timestamp.
 * A date picker gives "2026-12-19" and "18:00" without a zone; the browser of
 * an administrator abroad must not shift the event.
 */
export function kosovoTimestamp(date: string, time: string): number | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const clock = /^(\d{2}):(\d{2})$/.exec(time);
  if (!day || !clock) return null;
  const wanted = Date.UTC(+day[1], +day[2] - 1, +day[3], +clock[1], +clock[2]);
  // Read the guess back in Kosovo time and move it by the difference.
  const seen = dateParts(wanted);
  if (!seen) return null;
  const shown = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute);
  const moment = wanted - (shown - wanted);
  return Number.isFinite(moment) ? moment : null;
}

/** How far a day is from today; the portal uses the same words, so the helper lives with the formats. */
export { relativeDay } from "@/lib/format";

/* The audit log stores a short code for every action; the console shows what happened in words. */
const AUDIT_ACTIONS: Record<string, string> = {
  "application.submitted": "Aplikim i dorëzuar",
  "application.reviewed": "Vendim për aplikim",
  "application.information_provided": "Përgjigje e aplikantit për informatat e kërkuara",
  "activation.requested": "Kërkesë aktivizimi",
  "activation.reviewed": "Vendim për aktivizim",
  "auth.account_created": "Llogari e krijuar",
  "campaign.portal_delivered": "Njoftim i dërguar në portal",
  "campaign.test_created": "Provë njoftimi, pa dërgim",
  "cms.draft_created": "Draft përmbajtjeje i krijuar",
  "cms.version_created": "Version i ri i përmbajtjes",
  "cms.content_published": "Përmbajtje e publikuar",
  "cms.content_withdrawn": "Përmbajtje e tërhequr nga publikimi",
  "contribution.simulated": "Kontribut i simuluar",
  "event.draft_created": "Draft ngjarjeje i krijuar",
  "event.published": "Ngjarje e publikuar",
  "event.draft_edited": "Draft ngjarjeje i ndryshuar",
  "event.cancelled": "Ngjarje e anuluar",
  "event.rsvp_changed": "Regjistrim në ngjarje i ndryshuar",
  "finance.export_generated": "Eksport financiar i gjeneruar",
  "notifications.read": "Njoftime të shënuara si të lexuara",
  "poll.created": "Votim i hapur",
  "poll.ballot_cast": "Votë e regjistruar",
  "poll.results_released": "Rezultate votimi të liruara",
  "poll.closed_early": "Votim i mbyllur para kohe",
  "population.plan_created": "Plan i thatë i të dhënave",
  "preferences.updated": "Preferenca të ndryshuara",
  "privacy.request_created": "Kërkesë privatësie e hapur",
  "privacy.request_updated": "Kërkesë privatësie e përditësuar",
  "privacy.request_answered": "Përgjigje për kërkesën e privatësisë",
  "privacy.request_noted": "Shënim i brendshëm për kërkesën e privatësisë",
  "privacy.profile_corrected": "Të dhëna profili të korrigjuara",
  "privacy.subject_exported": "Kopje e të dhënave e përgatitur",
  "qa.fixture_pack_installed": "Pako provash e instaluar",
  "qa.synthetic_history": "Histori sintetike provash",
  "suggestion.submitted": "Ide e dërguar",
  "suggestion.assigned": "Ide e caktuar",
  "suggestion.answered": "Ide me përgjigje",
  "suggestion.closed": "Ide e mbyllur",
  "volunteer.interest_registered": "Interes për vullnetarizëm",
  "volunteer.interest_withdrawn": "Interes për vullnetarizëm i tërhequr",
};
export function auditActionLabel(action: string) {
  return AUDIT_ACTIONS[action] ?? "Veprim tjetër i regjistruar";
}

/** The glyph of the kind of work an audit entry records, read from the area its code starts with. */
const AUDIT_ICONS: Record<string, ShellIconName> = {
  application: "clipboard",
  activation: "key",
  auth: "user",
  campaign: "megaphone",
  cms: "document",
  contribution: "banknote",
  event: "calendar",
  finance: "banknote",
  notifications: "bell",
  poll: "ballot",
  population: "database",
  preferences: "user",
  privacy: "shield",
  qa: "grid",
  suggestion: "lightbulb",
  volunteer: "heart",
};
export function auditIcon(action: string): ShellIconName {
  return AUDIT_ICONS[action.split(".")[0]] ?? "activity";
}

/** The areas the log can be narrowed to; `query` is the text the server searches for. */
export const AUDIT_AREAS: Array<{ id: string; label: string; query: string }> = [
  { id: "all", label: "Të gjitha", query: "" },
  { id: "application", label: "Aplikime", query: "application." },
  { id: "activation", label: "Aktivizime", query: "activation." },
  { id: "event", label: "Ngjarje", query: "event." },
  { id: "poll", label: "Votime", query: "poll." },
  { id: "cms", label: "Përmbajtje", query: "cms." },
  { id: "campaign", label: "Komunikim", query: "campaign." },
  { id: "finance", label: "Financa", query: "finance." },
  { id: "privacy", label: "Privatësi", query: "privacy." },
  { id: "suggestion", label: "Ide", query: "suggestion." },
  { id: "population", label: "Të dhënat", query: "population." },
];

export const auditTargetLabel = word(
  {
    membership_application: "Aplikim",
    activation_request: "Kërkesë aktivizimi",
    auth_account: "Llogari",
    campaign: "Njoftim",
    content_item: "Përmbajtje",
    contribution: "Kontribut",
    event: "Ngjarje",
    export: "Eksport",
    poll: "Votim",
    data_operation: "Operacion të dhënash",
    privacy_request: "Kërkesë privatësie",
    qa_fixture_pack: "Pako provash",
    suggestion: "Ide",
    notification: "Njoftim",
    preferences: "Preferenca",
    member_preferences: "Preferencat e anëtarit",
    volunteer_interest: "Interes vullnetar",
    opportunity: "Mundësi vullnetare",
  },
  "Objekt tjetër",
);

const yesNo = (value: unknown) => (value ? "Po" : "Jo");
const AUDIT_FIELDS: Record<string, [label: string, read: (value: unknown) => string]> = {
  status: ["Gjendja e re", (value) => anyState(String(value))],
  fromStatus: ["Gjendja e mëparshme", (value) => anyState(String(value))],
  publicReason: ["Arsyeja publike", String],
  reason: ["Arsyeja", String],
  role: ["Roli", (value) => roleLabel(String(value))],
  reference: ["Referenca", String],
  centerId: ["Qendra", (value) => (value ? unitName(String(value)) : "Niveli kombëtar")],
  pointId: ["Pika", (value) => unitName(String(value))],
  targetUnitId: ["Njësia", (value) => unitName(String(value))],
  scope: [
    "Fusha e rolit",
    (value) =>
      Array.isArray(value) && value.length ? value.map((id) => unitName(String(id))).join(", ") : "Kombëtare",
  ],
  channel: ["Kanali", (value) => channelLabel(String(value))],
  language: ["Gjuha", (value) => languageLabel(String(value))],
  surface: ["Vendi i publikimit", (value) => surfaceLabel(String(value))],
  visibility: ["Dukshmëria", (value) => visibilityLabel(String(value))],
  capacity: ["Kapaciteti", (value) => formatNumber(Number(value))],
  recipientCount: ["Marrës", (value) => formatNumber(Number(value))],
  period: ["Periudha", (value) => (value === "all" ? "Gjithë regjistri" : String(value))],
  notified: ["Të regjistruar të njoftuar", (value) => formatNumber(Number(value))],
  fromWaitlist: ["Nga lista e pritjes", yesNo],
  deliveryPerformed: ["Dërgim i kryer", yesNo],
  amountCents: ["Shuma", (value) => formatCents(Number(value), { cents: "always" })],
  paymentMoved: ["Lëvizje parash", yesNo],
  requestType: ["Lloji i kërkesës", (value) => privacyTypeLabel(String(value))],
  category: ["Kategoria", String],
  ballotType: ["Lloji i ballotës", (value) => ballotLabel(String(value))],
  optionCount: ["Alternativa", (value) => formatNumber(Number(value))],
  audience: [
    "Audienca",
    (value) => (value === "all_active" ? "Të gjithë anëtarët aktivë" : "Anëtarët aktivë të një Qendre"),
  ],
  durationDays: ["Kohëzgjatja", (value) => `${Number(value)} ditë`],
  resultVisibility: ["Rezultatet", (value) => resultRuleLabel(String(value))],
  eligibilityCount: ["Anëtarë me të drejtë vote", (value) => formatNumber(Number(value))],
  eligibilityFrozenAt: ["Lista u ngri më", (value) => formatDateTime(Number(value), "short")],
  scheduledClose: ["Mbyllja e planifikuar", (value) => formatDateTime(Number(value), "short")],
  secondPersonApproval: ["Miratim nga një person i dytë", yesNo],
  exportType: ["Lloji i eksportit", (value) => exportTypeLabel(String(value))],
  filename: ["Skedari", String],
  sha256: ["Gjurma SHA-256", String],
  rowCount: ["Rreshta", (value) => formatNumber(Number(value))],
  complete: ["Eksport i plotë", yesNo],
  targetRows: ["Rreshta të synuar", (value) => formatNumber(Number(value))],
  batchSize: ["Madhësia e pakos", (value) => formatNumber(Number(value))],
  dryRun: ["Plan i thatë", yesNo],
  dataImported: ["Të dhëna të importuara", yesNo],
  version: ["Versioni", (value) => `v${Number(value)}`],
  humanDecision: ["Vendim njerëzor", yesNo],
  memberNumber: ["Numri i anëtarësisë", String],
  field: ["Fusha e korrigjuar", (value) => PROFILE_FIELDS[String(value)] ?? "Fushë tjetër"],
  memberNotified: ["Anëtari u njoftua", yesNo],
  messageLength: ["Gjatësia e mesazhit", (value) => `${formatNumber(Number(value))} shenja`],
  length: ["Gjatësia e tekstit", (value) => `${formatNumber(Number(value))} shenja`],
  kind: ["Lloji", (value) => (value === "answer" ? "Përgjigje për anëtarin" : "Shënim i brendshëm")],
};
const PROFILE_FIELDS: Record<string, string> = {
  phone: "Telefoni",
  first_name: "Emri",
  last_name: "Mbiemri",
  address: "Adresa",
};

function anyState(code: string) {
  return (
    APPLICATION_STATES[code]?.label ??
    [privacyState, activationState, eventState, suggestionState, rsvpState]
      .map((read) => read(code).label)
      .find((label) => label !== UNKNOWN.label) ??
    UNKNOWN.label
  );
}

/**
 * What an audit entry stored about the action, as label and value pairs.
 * Only fields this file can describe are shown; the stored text is never printed raw.
 */
export function auditDetails(metadata: string): Array<[string, string]> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(metadata);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
  const details: Array<[string, string]> = [];
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    const field = AUDIT_FIELDS[key];
    if (!field || value === null || value === undefined || value === "") continue;
    details.push([field[0], field[1](value)]);
  }
  return details;
}

/** "Anëtarët aktivë të Qendrës Prishtinë" or the national audience, from a poll's stored rule. */
export function pollAudienceLabel(rule: { audience?: string; centerId?: string | null }) {
  if (rule.audience === "all_active") return "Të gjithë anëtarët aktivë, në nivel kombëtar";
  if (rule.audience === "center") return `Anëtarët aktivë · ${unitName(rule.centerId, "Qendra e rolit")}`;
  return "Audiencë e përcaktuar në sistem";
}
