// What the member portal reads from the data API, how it talks to it, and the
// words it uses for the states the API reports. Nothing here renders anything.

import { organizationUnit } from "@/lib/organization";

export type Rsvp = { event_id: string; status: string };
export type Suggestion = {
  id: string;
  category: string;
  title: string;
  description?: string | null;
  status: string;
  private_submission: number;
  /** The coordinator's reply, written when the idea is answered or closed. */
  response_text?: string | null;
  responded_at?: number | null;
  created_at?: number;
  updated_at: number;
};
export type Contribution = {
  id: string;
  transaction_reference: string;
  amount_cents: number;
  payment_type: string;
  status: string;
  created_at: number;
};
export type PortalNotification = {
  id: string;
  notification_type: string;
  title: string;
  body: string;
  target_unit_id?: string | null;
  created_at: number;
  read_at?: number | null;
};
export type VolunteerInterest = { opportunity_id: string; status: string };
export type PrivacyRequest = {
  details?: string | null;
  id: string;
  reference_number: string;
  request_type: string;
  status: string;
  due_at?: number | null;
  created_at: number;
  updated_at?: number | null;
};
export type ChannelPreferences = { email: boolean; sms: boolean; phone: boolean; push: boolean };
export type MemberEvent = {
  id: string;
  title: string;
  description: string;
  location: string;
  event_date: number;
  visibility: string;
  capacity: number;
  target_unit_id?: string | null;
};
export type PublishedContent = {
  language?: string;
  id: string;
  title: string;
  body: string;
  surface: string;
  version: number;
  updated_at: number;
};
export type MemberAccount = {
  id: string;
  reference_number: string;
  status: string;
  assigned_center_id?: string | null;
  assigned_point_id?: string | null;
  submitted_at?: number | null;
  updated_at: number;
  first_name: string;
  last_name: string;
  birth_date: string;
  municipality: string;
  country: string;
  phone: string;
  preferred_language: string;
};
export type ApplicationHistory = {
  id: string;
  from_status?: string | null;
  to_status: string;
  public_reason?: string | null;
  created_at: number;
};
/** A request to link an existing registry membership to this account, as /aktivizo sends it. */
export type ActivationRequest = {
  id: string;
  reference_number: string;
  member_number: string;
  /** human_review while a person decides; then verified or rejected. */
  status: string;
  /** The reviewer's words, written with a refusal. */
  review_reason?: string | null;
  created_at: number;
  updated_at?: number | null;
};
export type PortalData = {
  contentLanguage?: { requested: string; resolved: string; fallback: boolean };
  hasActiveMembership: boolean;
  account: MemberAccount | null;
  applicationHistory: ApplicationHistory[];
  rsvps: Rsvp[];
  suggestions: Suggestion[];
  contributions: Contribution[];
  /** Contributions of the year, a monthly one twelve times, plus the pledge of the application. */
  annualContributionTotalCents: number;
  /** The pledge of the application, which the total above already includes. */
  annualPledgeCents: number;
  notifications: PortalNotification[];
  volunteerInterests: VolunteerInterest[];
  privacyRequests: PrivacyRequest[];
  preferences: { channels: ChannelPreferences; mfaEnabled: boolean; updatedAt?: number } | null;
  events: MemberEvent[];
  content: PublishedContent[];
  /** The account's activation requests, newest first. */
  activationRequests: ActivationRequest[];
};
export type PollRecord = {
  id: string;
  title: string;
  description: string;
  ballot_type: string;
  result_visibility: string;
  status: string;
  closes_at: number;
  has_voted: number;
  results_available: number;
  /** Set on a secret poll that closed with too few ballots to show a tally by option without revealing choices. */
  results_withheld?: number;
  ballots_cast?: number;
  receipt?: string | null;
};
export type PollOptionRecord = { id: string; poll_id: string; label: string; position: number };
export type PollVoteRecord = { poll_id: string; option_id: string; vote_count: number };
export type VotingData = {
  polls: PollRecord[];
  pollOptions: PollOptionRecord[];
  pollVotes: PollVoteRecord[];
};

export const emptyPortalData: PortalData = {
  hasActiveMembership: false,
  account: null,
  applicationHistory: [],
  rsvps: [],
  suggestions: [],
  contributions: [],
  annualContributionTotalCents: 0,
  annualPledgeCents: 0,
  notifications: [],
  volunteerInterests: [],
  privacyRequests: [],
  preferences: null,
  events: [],
  content: [],
  activationRequests: [],
};
export const noChannels: ChannelPreferences = { email: false, sms: false, phone: false, push: false };

/**
 * A refusal the person can read. The message is always an Albanian sentence:
 * either the one the data API wrote for this case, or one of the sentences
 * below. Exception text of the browser or the server never reaches the page.
 */
export class PortalError extends Error {
  /** HTTP status of the answer; 0 when no answer arrived. */
  readonly status: number;
  /** The input the refusal concerns, as the data API names it. */
  readonly field?: string;
  /** Machine-readable reason, for example phone_required. */
  readonly code?: string;
  readonly details: Record<string, unknown>;
  constructor(
    message: string,
    options: { status?: number; field?: string; code?: string; details?: Record<string, unknown> } = {},
  ) {
    super(message);
    this.name = "PortalError";
    this.status = options.status ?? 0;
    this.field = options.field;
    this.code = options.code;
    this.details = options.details ?? {};
  }
  /** The session ended; signing in again is the only way forward. */
  get signedOut() {
    return this.status === 401;
  }
}

const NO_CONNECTION = "Nuk u arrit lidhja me serverin. Kontrollo internetin dhe provo përsëri.";
const TOO_SLOW = "Përgjigjja po vonon më shumë se zakonisht. Provo përsëri pas pak.";
const BAD_ANSWER = "Shërbimi nuk u përgjigj si duhet. Provo përsëri pas pak.";
const SIGNED_OUT = "Seanca ka përfunduar. Kyçu përsëri për të vazhduar.";
const REQUEST_TIMEOUT_MS = 25_000;

async function request(url: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: controller.signal });
  } catch {
    throw new PortalError(controller.signal.aborted ? TOO_SLOW : NO_CONNECTION);
  } finally {
    clearTimeout(timer);
  }
  let data: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = await response.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      data = parsed as Record<string, unknown>;
  } catch {
    data = null;
  }
  if (response.ok && data) return data;
  const written = typeof data?.error === "string" && data.error.trim() ? data.error.trim() : "";
  throw new PortalError(response.status === 401 ? SIGNED_OUT : written || BAD_ANSWER, {
    status: response.status,
    field: typeof data?.field === "string" ? data.field : undefined,
    code: typeof data?.code === "string" ? data.code : undefined,
    details: data ?? {},
  });
}

/** Reads one scope of the data API. */
export function readDemo<T>(scope: "member" | "voting") {
  return request(`/api/demo?scope=${scope}`) as Promise<T & Record<string, unknown>>;
}

/** Sends one action. An answer with existing: true had already been applied and is a success too. */
export function postDemo(body: Record<string, unknown>) {
  return request("/api/demo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** The sentence to show for a failure, never the text of an exception. */
export function errorText(error: unknown, fallback: string) {
  return error instanceof PortalError ? error.message : fallback;
}

/** A refused action as the person reads it, and whether signing in again is the way forward. */
export type Problem = { message: string; signedOut: boolean };
export function problemOf(error: unknown, fallback: string): Problem {
  return { message: errorText(error, fallback), signedOut: error instanceof PortalError && error.signedOut };
}

export type Tone = "neutral" | "success" | "warning" | "accent";
type StateWords = { label: string; tone: Tone };

const APPLICATION_STATES: Record<string, StateWords> = {
  submitted: { label: "Dorëzuar", tone: "warning" },
  local_review: { label: "Në shqyrtim", tone: "warning" },
  under_local_review: { label: "Në shqyrtim", tone: "warning" },
  additional_information_requested: { label: "Kërkohen të dhëna shtesë", tone: "accent" },
  approved: { label: "Aprovuar", tone: "success" },
  active: { label: "Aktive", tone: "success" },
  declined: { label: "Refuzuar", tone: "neutral" },
  withdrawn: { label: "Tërhequr", tone: "neutral" },
  suspended: { label: "Pezulluar", tone: "accent" },
  archived: { label: "Arkivuar", tone: "neutral" },
};
/** An application or membership status as a word a member reads. */
export function applicationState(status: string | null | undefined): StateWords {
  return APPLICATION_STATES[status ?? ""] ?? { label: "Në trajtim", tone: "neutral" };
}
export const isActiveStatus = (status: string | null | undefined) =>
  status === "approved" || status === "active";
/** Still waiting for a person of the administration to decide. */
export const isPendingStatus = (status: string | null | undefined) =>
  ["submitted", "local_review", "under_local_review", "additional_information_requested"].includes(
    status ?? "",
  );

/** Applications that ended; the account may then take another road into membership. */
export const isClosedStatus = (status: string | null | undefined) =>
  ["declined", "withdrawn", "archived"].includes(status ?? "");

const ACTIVATION_STATES: Record<string, StateWords> = {
  human_review: { label: "Në verifikim", tone: "warning" },
  verified: { label: "E miratuar", tone: "success" },
  rejected: { label: "E refuzuar", tone: "neutral" },
};
/** An activation request's status as a word a member reads; it agrees with "kërkesa". */
export function activationState(status: string | null | undefined): StateWords {
  return ACTIVATION_STATES[status ?? ""] ?? { label: "Në trajtim", tone: "neutral" };
}

/**
 * The activation request the portal speaks about in place of an application.
 * One still waiting for its decision is the account's road into membership, and
 * the data API refuses an application or a second activation meanwhile; it is
 * shown unless the account is already a member or has an application that has
 * not ended. A refused request is shown only to an account that never applied,
 * which may try another number or apply. A verified request has already linked
 * the account, which then reads as a member.
 */
export function activationInView(
  data: Pick<PortalData, "account" | "hasActiveMembership" | "activationRequests">,
): ActivationRequest | null {
  if (data.hasActiveMembership) return null;
  const requests = data.activationRequests ?? [];
  const waiting = requests.find((item) => item.status === "human_review");
  if (waiting) return !data.account || isClosedStatus(data.account.status) ? waiting : null;
  const latest = requests[0];
  return latest?.status === "rejected" && !data.account ? latest : null;
}

/** The line under the name in the portal header; it agrees with the card on the home. */
export function accountStatusLine(
  data: Pick<PortalData, "account" | "hasActiveMembership" | "activationRequests">,
) {
  if (isActiveStatus(data.account?.status)) return "Anëtar testues · aktiv";
  const activation = activationInView(data);
  if (activation)
    return activation.status === "human_review" ? "Aktivizim · në verifikim" : "Aktivizim · i refuzuar";
  return data.account
    ? `Aplikim · ${applicationState(data.account.status).label.toLocaleLowerCase("sq")}`
    : "Pa aplikim";
}

/** The member's own registration for an event; nothing to say when there is none. */
export function rsvpState(status: string | null | undefined): StateWords | null {
  if (status === "going") return { label: "Je regjistruar", tone: "success" };
  if (status === "waitlist") return { label: "Në listën e pritjes", tone: "warning" };
  return null;
}

const SUGGESTION_STATES: Record<string, StateWords> = {
  submitted: { label: "Dorëzuar", tone: "warning" },
  in_review: { label: "Në shqyrtim", tone: "warning" },
  assigned: { label: "Iu caktua ekipit", tone: "accent" },
  answered: { label: "Me përgjigje", tone: "success" },
  completed: { label: "E mbyllur", tone: "neutral" },
  closed: { label: "E mbyllur", tone: "neutral" },
};
export function suggestionState(status: string): StateWords {
  return SUGGESTION_STATES[status] ?? { label: "Në trajtim", tone: "neutral" };
}

/**
 * Who may come to an event, by the rule the console uses for its reach: only a
 * public event of the national level is on the public site; a public event of
 * a Centre or a Point is open to every account of that unit, and nobody else
 * sees it.
 */
export function eventAudience(event: Pick<MemberEvent, "visibility" | "target_unit_id">) {
  const unitId = event.target_unit_id || "national";
  if (unitId === "national")
    return event.visibility === "public" ? "E hapur për publikun" : "Vetëm për anëtarë";
  const type = organizationUnit(unitId)?.type;
  const unit = type === "point" ? "Pikës" : type === "center" ? "Qendrës" : "njësisë";
  return event.visibility === "public"
    ? `E hapur për të gjitha llogaritë e ${unit}`
    : `Vetëm për anëtarët e ${unit}`;
}

const PRIVACY_TYPES: Record<string, string> = {
  export: "Kopje e të dhënave",
  correction: "Korrigjim i të dhënave",
  withdrawal: "Tërheqje nga anëtarësimi",
  contact: "Pyetje për privatësinë",
};
export const privacyTypeLabel = (type: string) => PRIVACY_TYPES[type] ?? "Kërkesë privatësie";

const PRIVACY_STATES: Record<string, StateWords> = {
  open: { label: "E hapur", tone: "warning" },
  in_progress: { label: "Në trajtim", tone: "accent" },
  completed: { label: "E përfunduar", tone: "success" },
  restricted: { label: "E kufizuar", tone: "neutral" },
};
export function privacyState(status: string): StateWords {
  return PRIVACY_STATES[status] ?? { label: "Në trajtim", tone: "neutral" };
}
export const isOpenPrivacyRequest = (status: string) => status === "open" || status === "in_progress";

const CONTRIBUTION_STATES: Record<string, string> = {
  simulated: "Simulim, pa pagesë",
};
export const contributionStateLabel = (status: string) => CONTRIBUTION_STATES[status] ?? "I regjistruar";
const CONTRIBUTION_TYPES: Record<string, string> = {
  one_time: "Një herë",
  recurring: "Mujor",
};
export const contributionTypeLabel = (type: string) => CONTRIBUTION_TYPES[type] ?? "Kontribut";

export const CHANNEL_LABELS: Record<keyof ChannelPreferences, { name: string; hint: string }> = {
  email: { name: "Email", hint: "Njoftime dhe ftesa në adresën e llogarisë." },
  sms: { name: "SMS", hint: "Mesazhe të shkurtra në numrin e profilit." },
  phone: { name: "Telefonatë", hint: "Thirrje nga Qendra jote për takime dhe aktivitete." },
  push: { name: "Njoftime në pajisje", hint: "Njoftime të menjëhershme nga portali." },
};

/** "Arta Berisha" becomes "AB"; an empty name falls back to the product initials. */
export function initialsOf(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => [...part][0] ?? "")
      .join("")
      .toLocaleUpperCase("sq") || "AN"
  );
}

/** Albanian nouns agree in number: "1 njoftim", "3 njoftime". */
export const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);
