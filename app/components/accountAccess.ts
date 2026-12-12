// What the sign-in card and the landing account card share: the account rules
// the server applies (app/api/hostinger-auth/route.ts), so a form can check an
// answer before sending it, and one way of talking to the sign-in service that
// never shows a visitor engine text.

/** Test accounts may only use reserved example addresses. Same pattern as the server. */
export const QA_EMAIL = /^[a-z0-9._%+-]+@(demo\.)?example\.com$/iu;
/** A letter first, then letters, spaces, full stops, apostrophes or hyphens. Same pattern as the server. */
export const DISPLAY_NAME = /^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]{1,79}$/u;

export const EMAIL_MAX_LENGTH = 254;
export const NAME_MAX_LENGTH = 80;
export const PASSWORD_MAX_LENGTH = 128;
export const PREFILL_KEY = "vv-enrollment-prefill-v2";

/** The password requirements, each with the words shown beside its tick. */
export const PASSWORD_RULES: ReadonlyArray<{
  id: string;
  label: string;
  met: (password: string) => boolean;
}> = [
  { id: "length", label: "së paku 12 shenja", met: (password) => password.length >= 12 },
  { id: "upper", label: "një shkronjë e madhe (A–Z)", met: (password) => /[A-Z]/u.test(password) },
  { id: "lower", label: "një shkronjë e vogël (a–z)", met: (password) => /[a-z]/u.test(password) },
  { id: "digit", label: "një shifër", met: (password) => /\d/u.test(password) },
  {
    id: "symbol",
    label: "një simbol, për shembull ! ose #",
    met: (password) => /[^A-Za-z0-9]/u.test(password),
  },
];

/**
 * `qaOnly` also requires a reserved example address, as every member account has one;
 * the administrative address is set on the server and only has to look like an address.
 */
export function emailError(value: string, qaOnly = true): string | null {
  const email = value.trim();
  if (!email) return "Shkruaj adresën e emailit.";
  if (email.length > EMAIL_MAX_LENGTH || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email))
    return "Kjo nuk duket si adresë emaili. Shembull: emri@example.com.";
  if (qaOnly && !QA_EMAIL.test(email))
    return "Llogaritë e testimit përdorin vetëm adresa që mbarojnë me @example.com.";
  return null;
}

/** The name of the account as the server accepts it; `label` names the field in the message. */
export function displayNameError(value: string, label = "Emri"): string | null {
  const name = value.trim();
  if (!name) return `Shkruaj ${label === "Emri" ? "emrin" : label.toLowerCase()}.`;
  if ([...name].length < 2 || name.length > NAME_MAX_LENGTH)
    return `${label} duhet të ketë nga 2 deri në ${NAME_MAX_LENGTH} shenja.`;
  if (!DISPLAY_NAME.test(name))
    return `${label} mund të përmbajë vetëm shkronja, hapësira, pikë, apostrof ose vizë, pa shifra.`;
  return null;
}

/** One part of a name (first or last) for the landing account card. */
export function namePartError(value: string, label: "Emri" | "Mbiemri"): string | null {
  const name = value.trim();
  if (!name) return label === "Emri" ? "Shkruaj emrin." : "Shkruaj mbiemrin.";
  if ([...name].length < 2) return `${label} duhet të ketë së paku dy shkronja.`;
  if (!DISPLAY_NAME.test(name))
    return `${label} mund të përmbajë vetëm shkronja, hapësira, pikë, apostrof ose vizë, pa shifra.`;
  return null;
}

export function newPasswordError(password: string): string | null {
  if (!password) return "Zgjidh një fjalëkalim.";
  if (password.length > PASSWORD_MAX_LENGTH)
    return `Fjalëkalimi mund të ketë më së shumti ${PASSWORD_MAX_LENGTH} shenja.`;
  const missing = PASSWORD_RULES.filter((rule) => !rule.met(password)).map((rule) => rule.label);
  if (!missing.length) return null;
  return `Fjalëkalimit i mungon: ${missing.join(", ")}.`;
}

export type AuthFailure = {
  ok: false;
  /** network: nothing reached the server; unavailable: the answer was not ours to read. */
  kind: "network" | "unavailable" | "rejected";
  status: number;
  message: string;
};
export type AuthSuccess = { ok: true; redirectTo: string; userId?: string };

const NETWORK_FAILED = "Lidhja me serverin nuk u realizua. Kontrollo internetin dhe provo përsëri.";
const SERVICE_UNAVAILABLE = "Shërbimi nuk po përgjigjet për momentin. Provo përsëri pas pak.";
const REQUEST_FAILED = "Kërkesa nuk përfundoi. Provo përsëri.";

/** Reads a JSON body only when the response says it is one; anything else is null. */
export async function readJson<T>(response: Response): Promise<T | null> {
  if (!(response.headers.get("content-type") || "").toLowerCase().includes("application/json")) return null;
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Sends one sign-in, registration or sign-out request. The answer is always
 * one Albanian sentence a person can act on; text produced by the browser or
 * by a proxy in front of the application is never passed through.
 */
export async function requestAccount(body: Record<string, unknown>): Promise<AuthSuccess | AuthFailure> {
  let response: Response;
  try {
    response = await fetch("/api/hostinger-auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, kind: "network", status: 0, message: NETWORK_FAILED };
  }
  const payload = await readJson<{ error?: unknown; redirectTo?: unknown; userId?: unknown }>(response);
  if (!payload) {
    return {
      ok: false,
      kind: "unavailable",
      status: response.status,
      message: response.status >= 500 ? SERVICE_UNAVAILABLE : REQUEST_FAILED,
    };
  }
  if (response.ok && typeof payload.redirectTo === "string" && payload.redirectTo.startsWith("/")) {
    return {
      ok: true,
      redirectTo: payload.redirectTo,
      userId: typeof payload.userId === "string" ? payload.userId : undefined,
    };
  }
  return {
    ok: false,
    kind: "rejected",
    status: response.status,
    message:
      typeof payload.error === "string" && payload.error.trim()
        ? payload.error
        : response.status >= 500
          ? SERVICE_UNAVAILABLE
          : REQUEST_FAILED,
  };
}

/**
 * Hands the answers given before sign-in to the account that now owns them.
 * The application reads them once from the key bound to the account.
 */
export function transferEnrollmentPrefill(userId: string | undefined, email: string, fresh?: object) {
  try {
    const saved = fresh ? JSON.stringify(fresh) : window.sessionStorage.getItem(PREFILL_KEY);
    window.sessionStorage.removeItem(PREFILL_KEY);
    if (!saved || !userId) return;
    const prefill = JSON.parse(saved) as { email?: string };
    if (prefill.email?.trim().toLowerCase() === email.trim().toLowerCase()) {
      window.sessionStorage.setItem(`${PREFILL_KEY}:${userId}`, saved);
    }
  } catch {
    // Browser storage is optional; the account works without the prefill.
  }
}
