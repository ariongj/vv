// The words and rules of the member's requests to the privacy team, as the website
// has them. Copied from app/portal/Requests.tsx, app/portal/PrivacyRequestComposer.tsx,
// app/portal/Profile.tsx and lib/privacy-deadline.ts, which the app may not import;
// when a sentence or a rule changes there, change it here too.

import { router } from "expo-router";

import type { PrivacyNote, PrivacyRequest } from "@/app/portal/portal-data";

import type { IconName } from "~/ui/Icon";

export type RequestType = "export" | "correction" | "withdrawal" | "contact";

export const REQUEST_TYPES: readonly RequestType[] = ["export", "correction", "contact", "withdrawal"];

export const isRequestType = (value: unknown): value is RequestType =>
  typeof value === "string" && (REQUEST_TYPES as readonly string[]).includes(value);

/** The data API keeps at most this many open privacy requests per account. */
export const OPEN_REQUEST_LIMIT = 5;
/** The team answers a privacy request within this many days. */
export const PRIVACY_ANSWER_DAYS = 30;
export const DETAILS_MIN = 10;
export const DETAILS_MAX = 2000;

/** The start of the sentence the profile prepares when SMS or calls need a correct number. */
export const PHONE_CORRECTION =
  "Numri i telefonit në profil mungon ose është i pasaktë. Numri i saktë është: ";

/** The kinds of request a person can make, with the website's explanation of each. */
export const REQUEST_ACTIONS: readonly { type: RequestType; title: string; hint: string }[] = [
  {
    type: "export",
    title: "Kërko një kopje të të dhënave",
    hint: "Ekipi përgatit kopjen dhe të njofton kur është gati.",
  },
  {
    type: "correction",
    title: "Kërko korrigjim",
    hint: "Për një të dhënë të pasaktë ose që mungon.",
  },
  {
    type: "contact",
    title: "Bëj një pyetje për privatësinë",
    hint: "E lexon vetëm ekipi i autorizuar i privatësisë.",
  },
  {
    type: "withdrawal",
    title: "Tërhiqu nga anëtarësimi",
    hint: "Kërkesë që e shqyrton një person; asgjë nuk fshihet menjëherë.",
  },
];

/** Correcting or withdrawing needs an application to act on. */
export const offeredActions = (hasAccount: boolean) =>
  REQUEST_ACTIONS.filter(
    (action) => hasAccount || (action.type !== "correction" && action.type !== "withdrawal"),
  );

/** The form of each kind of request, in the website's words. */
export const REQUEST_FORMS: Record<
  RequestType,
  { title: string; lead: string; label: string; placeholder: string; send: string }
> = {
  export: {
    title: "Kërko një kopje të të dhënave",
    lead: "Ekipi i privatësisë përgatit kopjen e të dhënave që ruhen për ty dhe të njofton kur është gati. Kërkesa nuk nis një shkarkim të menjëhershëm.",
    label: "Shënim për ekipin",
    placeholder: "Për shembull: më nevojiten vetëm të dhënat e profilit.",
    send: "Dërgo kërkesën",
  },
  correction: {
    title: "Kërko korrigjim të të dhënave",
    lead: "Trego cila e dhënë është e pasaktë ose mungon dhe çfarë vlere duhet të ketë. Ndryshimin e bën një person i autorizuar, pasi ta verifikojë.",
    label: "Çfarë duhet korrigjuar",
    placeholder: "Për shembull: numri i telefonit duhet të jetë +383 44 123 456.",
    send: "Dërgo kërkesën",
  },
  withdrawal: {
    title: "Tërhiqu nga anëtarësimi",
    lead: "Kjo hap një kërkesë që e shqyrton një person i ekipit. Asgjë nuk fshihet menjëherë dhe llogaria jote mbetet e hapur derisa të marrësh përgjigje.",
    label: "Arsyeja",
    placeholder: "Nëse dëshiron, trego arsyen e tërheqjes.",
    send: "Dërgo kërkesën për tërheqje",
  },
  contact: {
    title: "Bëj një pyetje për privatësinë",
    lead: "Shkruaj pyetjen ose shqetësimin tënd. E lexon vetëm ekipi i autorizuar i privatësisë.",
    label: "Pyetja jote",
    placeholder: "Për shembull: kush i sheh preferencat e mia të komunikimit?",
    send: "Dërgo pyetjen",
  },
};

/** A correction or a question says nothing without a description; the others may go without one. */
export const needsDetails = (type: RequestType) => type === "correction" || type === "contact";

/** The drawing for a kind of request, the same on the website's home and requests. */
export function requestIcon(type: string): IconName {
  return type === "export"
    ? "download"
    : type === "correction"
      ? "pencil"
      : type === "withdrawal"
        ? "logout"
        : "chat";
}

/**
 * Whether the answer is awaited by its deadline or the deadline has passed, by the rule the console uses
 * (lib/privacy-deadline.ts). Nothing for a request no longer waiting: completed, or with restricted processing.
 */
export function requestDeadline(
  request: Pick<PrivacyRequest, "status" | "due_at">,
  now: number,
): "due" | "overdue" | null {
  const dueAt = request.due_at;
  if (!dueAt) return null;
  if (request.status === "completed" || request.status === "restricted") return null;
  if (!Number.isFinite(dueAt) || dueAt <= 0) return null;
  return dueAt < now ? "overdue" : "due";
}

/** What the team wrote to the member about one request, newest first. */
export function teamMessages(notes: PrivacyNote[], requestId: string) {
  return notes
    .filter((note) => note.request_id === requestId && note.body.trim())
    .sort((a, b) => b.created_at - a.created_at);
}

/** Opens a new request of a kind, as a sheet over the screen the member is on. */
export function openNewRequest(type?: RequestType, template?: "phone") {
  const params: Record<string, string> = {};
  if (type) params.type = type;
  if (template) params.template = template;
  router.push({ pathname: "/request/new", params });
}

/** Opens one request with the team's messages. */
export function openRequest(id: string) {
  router.push({ pathname: "/request/[id]", params: { id } });
}

/** Back to the requests tab from a screen or a sheet opened over the tabs. */
export function showRequestsTab() {
  if (router.canDismiss()) router.dismissAll();
  router.navigate("/requests");
}
