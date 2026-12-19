// Where an account stands on its road into membership, in the words of the website's
// application pages (copied from app/apliko/ApplicationStatus.tsx, which the app may
// not import): the Albanian names of the stored states, and the card shown instead of
// the wizard to an account that has just applied, already applied, is already a member
// or waits for an activation decision.

import type { ApplicationHistory } from "@/app/portal/portal-data";

import type { ArtName } from "~/ui/Art";
import type { IconName } from "~/ui/Icon";
import type { Tone } from "~/ui/theme";

export type StatusKind =
  | "submitted"
  | "duplicate"
  | "in_review"
  | "needs_information"
  | "approved"
  | "suspended"
  | "declined"
  | "closed"
  | "linked"
  | "activation_pending";

const STATUS_NAMES: Record<string, string> = {
  submitted: "e dorëzuar",
  local_review: "në shqyrtim",
  under_local_review: "në shqyrtim",
  additional_information_requested: "pret informata shtesë",
  approved: "e miratuar",
  suspended: "e pezulluar",
  declined: "e refuzuar",
  withdrawn: "e tërhequr",
  archived: "e arkivuar",
};

/** The status of an application in Albanian; never the stored code. */
export function applicationStatusName(status: string | undefined) {
  return (status && STATUS_NAMES[status]) || "në shqyrtim";
}

export function kindForApplicationStatus(status: string): StatusKind {
  // A membership linked from the registry is the only record the server reports as active.
  if (status === "active") return "linked";
  if (status === "approved") return "approved";
  if (status === "suspended") return "suspended";
  if (status === "declined") return "declined";
  if (status === "withdrawn" || status === "archived") return "closed";
  if (status === "additional_information_requested") return "needs_information";
  return "in_review";
}

export const STATUS_VIEWS: Record<
  StatusKind,
  { kicker: string; title: string; body: string; tone: Tone; mark: IconName; art: ArtName }
> = {
  submitted: {
    kicker: "Aplikimi u dorëzua",
    title: "Aplikimi yt u dorëzua.",
    body: "Statusin dhe çdo kërkesë për informata shtesë i gjen në portal. Vendimin e merr një person i autorizuar i Qendrës sate.",
    tone: "success",
    mark: "check",
    art: "aplikimi",
  },
  duplicate: {
    kicker: "Aplikim ekzistues",
    title: "Ke tashmë një aplikim.",
    body: "Nuk u krijua aplikim i dytë: kjo llogari e kishte dorëzuar aplikimin më parë.",
    tone: "neutral",
    mark: "info",
    art: "aplikimi",
  },
  in_review: {
    kicker: "Llogaria jote",
    title: "Aplikimi yt është në shqyrtim.",
    body: "Nuk nevojitet aplikim tjetër. Vendimi dhe çdo kërkesë për informata shtesë shfaqen te «Aplikimi yt».",
    tone: "neutral",
    mark: "info",
    art: "aplikimi",
  },
  needs_information: {
    kicker: "Llogaria jote",
    title: "Aplikimi yt pret informata shtesë.",
    body: "Qendra ka kërkuar informata shtesë para vendimit. Përgjigju te «Aplikimi yt».",
    tone: "warning",
    mark: "alert",
    art: "njoftimet",
  },
  approved: {
    kicker: "Llogaria jote",
    title: "Je anëtar aktiv.",
    body: "Aplikimi yt u miratua, ndaj nuk nevojitet aplikim tjetër. Në portal gjen Qendrën, ngjarjet dhe votimet e tua.",
    tone: "success",
    mark: "check",
    art: "mbremja",
  },
  suspended: {
    kicker: "Llogaria jote",
    title: "Anëtarësia jote është e pezulluar.",
    body: "Nga kjo llogari nuk mund të dërgohet aplikim i ri. Për rishqyrtim, dërgo një kërkesë te «Kërkesat e mia».",
    tone: "warning",
    mark: "alert",
    art: "njoftimet",
  },
  declined: {
    kicker: "Llogaria jote",
    title: "Aplikimi yt nuk u miratua.",
    body: "Nga kjo llogari nuk mund të dërgohet aplikim i dytë. Për rishqyrtim nga një person tjetër, dërgo një kërkesë te «Kërkesat e mia».",
    tone: "warning",
    mark: "alert",
    art: "njoftimet",
  },
  closed: {
    kicker: "Llogaria jote",
    title: "Aplikimi yt është mbyllur.",
    body: "Nga kjo llogari nuk mund të dërgohet aplikim i dytë. Për pyetje, dërgo një kërkesë te «Kërkesat e mia».",
    tone: "neutral",
    mark: "info",
    art: "njoftimet",
  },
  linked: {
    kicker: "Llogaria jote",
    title: "Je anëtar: anëtarësia është e lidhur.",
    body: "Kjo llogari është lidhur me një anëtarësi ekzistuese, ndaj nuk nevojitet aplikim.",
    tone: "success",
    mark: "check",
    art: "mbremja",
  },
  activation_pending: {
    kicker: "Llogaria jote",
    title: "Ke një kërkesë aktivizimi në verifikim.",
    body: "Derisa të merret vendimi për të, nga kjo llogari nuk mund të dërgohet aplikim i ri.",
    tone: "neutral",
    mark: "clock",
    art: "qendra",
  },
};

/** The kinds whose card shows what the reviewer wrote with the decision. */
const WITH_REASON: ReadonlySet<StatusKind> = new Set([
  "declined",
  "needs_information",
  "suspended",
  "approved",
]);

/** The heading over the reviewer's words, as the website names it for each kind. */
export function reasonLabel(kind: StatusKind): string | null {
  if (!WITH_REASON.has(kind)) return null;
  if (kind === "needs_information") return "Çfarë kërkon Qendra";
  if (kind === "approved") return "Shënimi i Qendrës me vendimin";
  return "Arsyeja e vendimit";
}

/**
 * The reviewer's words that set the current status, and when: the latest entry of the
 * history that led to it, as the website's account road reads it.
 */
export function decisionOf(status: string, history: ApplicationHistory[]) {
  const entry = history.find((item) => item.to_status === status);
  return { reason: entry?.public_reason?.trim() || null, decidedAt: entry?.created_at ?? null };
}
