// One way to talk to the data API from the administration console. Every
// answer comes back as a value: either the data, or a sentence in Albanian
// that can be shown to the person, with the field and the code the server
// named. The raw text of a browser or parser exception never reaches the screen.

export type ApiFailure = {
  ok: false;
  status: number;
  /** A sentence for the person. */
  error: string;
  /** The input the server says the problem concerns. */
  field?: string;
  /** Machine-readable reason, for example version_conflict or center_required. */
  code?: string;
};
export type ApiSuccess<T> = { ok: true; status: number; data: T };
export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

const NO_CONNECTION = "Lidhja me serverin dështoi. Kontrollo internetin dhe provo përsëri.";
/** Status phrases a proxy or gateway may put in a body; they are never shown to a person. */
const GATEWAY_PHRASE =
  /^(bad gateway|bad request|forbidden|gateway timeout|internal server error|not found|service unavailable|too many requests|unauthorized)\.?$/i;
const SESSION_ENDED =
  "Seanca ka përfunduar. Hyr përsëri në një skedë të re; ajo që ke shkruar këtu mbetet, pastaj provo përsëri.";

/*
 * Whether the server has said the session ended. Every part of the console
 * that shows a problem reads it, so a sign-in link appears wherever the person
 * is, also inside an open dialog, and leaves once a request succeeds again.
 */
let sessionEnded = false;
const sessionListeners = new Set<() => void>();
function markSession(ended: boolean) {
  if (sessionEnded === ended) return;
  sessionEnded = ended;
  for (const listener of sessionListeners) listener();
}
export function subscribeToSession(listener: () => void) {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}
export const sessionHasEnded = () => sessionEnded;

async function settle<T>(request: Promise<Response>, fallback: string): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await request;
  } catch (caught) {
    const aborted = caught instanceof DOMException && caught.name === "AbortError";
    return { ok: false, status: 0, error: NO_CONNECTION, code: aborted ? "aborted" : "network" };
  }
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (response.status === 401) {
    // Whatever the server says, the way on is to sign in again; a retry here cannot succeed.
    markSession(true);
    return { ok: false, status: 401, error: SESSION_ENDED, code: "session_ended" };
  }
  if (!response.ok) {
    const given = body && typeof body.error === "string" ? body.error.trim() : "";
    const stated = GATEWAY_PHRASE.test(given) ? "" : given;
    return {
      ok: false,
      status: response.status,
      error: stated || fallback,
      field: body && typeof body.field === "string" ? body.field : undefined,
      code: body && typeof body.code === "string" ? body.code : undefined,
    };
  }
  markSession(false);
  if (!body || typeof body !== "object") return { ok: false, status: response.status, error: fallback };
  return { ok: true, status: response.status, data: body as T };
}

/** Reads from the data API. `fallback` is shown when the server gives no usable sentence. */
export function adminRead<T>(query: URLSearchParams | string, fallback: string, signal?: AbortSignal) {
  return settle<T>(fetch(`/api/demo?${query.toString()}`, { signal, cache: "no-store" }), fallback);
}

/** Sends one action to the data API. */
export function adminWrite<T = Record<string, unknown>>(body: Record<string, unknown>, fallback: string) {
  return settle<T>(
    fetch("/api/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    fallback,
  );
}
