// How the app talks to the platform's server. Every request names the member app
// with its own header and carries the app session as a bearer token; the server
// never sets a cookie for the app. Refusals arrive as the shared PortalError, with
// the Albanian sentence the server wrote or one of the sentences below.

import Constants from "expo-constants";

import { PortalError } from "@/app/portal/portal-data";

export const APP_HEADER = "x-anetari-client";

const NO_CONNECTION = "Nuk u arrit lidhja me serverin. Kontrollo internetin dhe provo përsëri.";
const TOO_SLOW = "Përgjigjja po vonon më shumë se zakonisht. Provo përsëri pas pak.";
const BAD_ANSWER = "Shërbimi nuk u përgjigj si duhet. Provo përsëri pas pak.";
const SIGNED_OUT = "Seanca ka përfunduar. Kyçu përsëri për të vazhduar.";
const REQUEST_TIMEOUT_MS = 25_000;

/** The origin of the deployment the app opens, from app.config.ts. */
export function apiOrigin(): string {
  const configured = Constants.expoConfig?.extra?.apiUrl;
  return typeof configured === "string" && configured ? configured : "";
}

/** The address of a page of the website, for what the app leaves to the browser. */
export const webUrl = (path: string) => `${apiOrigin()}${path}`;

let currentToken: string | null = null;
let onSignedOut: (() => void) | null = null;

/** Set by the session: the token to send, and what to do when the server ends the session. */
export function setRequestToken(token: string | null, signedOut: (() => void) | null) {
  currentToken = token;
  onSignedOut = signedOut;
}

type Options = { method?: "GET" | "POST"; body?: unknown; token?: string | null; accept?: "json" | "text" };

async function send(path: string, options: Options): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const token = options.token === undefined ? currentToken : options.token;
  const headers: Record<string, string> = {
    [APP_HEADER]: "app",
    Accept: options.accept === "text" ? "text/calendar, text/plain, */*" : "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  try {
    return await fetch(`${apiOrigin()}${path}`, {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
      credentials: "omit",
    });
  } catch {
    throw new PortalError(controller.signal.aborted ? TOO_SLOW : NO_CONNECTION);
  } finally {
    clearTimeout(timer);
  }
}

async function refusal(response: Response, token: string | null): Promise<PortalError> {
  let data: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = await response.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      data = parsed as Record<string, unknown>;
  } catch {
    data = null;
  }
  const written = typeof data?.error === "string" && data.error.trim() ? data.error.trim() : "";
  // A signed-in request that the server no longer accepts ends the session in the app as well.
  if (response.status === 401 && token) onSignedOut?.();
  return new PortalError(response.status === 401 && token ? SIGNED_OUT : written || BAD_ANSWER, {
    status: response.status,
    field: typeof data?.field === "string" ? data.field : undefined,
    code: typeof data?.code === "string" ? data.code : undefined,
    details: data ?? {},
  });
}

/** Sends one request and reads the JSON answer, or throws the refusal as a PortalError. */
export async function requestJson<T = Record<string, unknown>>(
  path: string,
  options: Options = {},
): Promise<T> {
  const token = options.token === undefined ? currentToken : options.token;
  const response = await send(path, options);
  if (!response.ok) throw await refusal(response, token);
  try {
    const parsed: unknown = await response.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as T;
  } catch {
    // Read below as a bad answer.
  }
  throw new PortalError(BAD_ANSWER, { status: response.status });
}

/** Sends one request and reads a text answer, such as a calendar file. */
export async function requestText(path: string): Promise<string> {
  const response = await send(path, { accept: "text" });
  if (!response.ok) throw await refusal(response, currentToken);
  return response.text();
}

/** Reads one scope of the data API. */
export const readScope = <T>(scope: "member" | "voting" | "activation" | "session") =>
  requestJson<T & Record<string, unknown>>(`/api/demo?scope=${scope}`);

/** Sends one action of the data API. An answer with existing: true had already been applied and is a success too. */
export const sendAction = <T = Record<string, unknown>>(body: Record<string, unknown>) =>
  requestJson<T & Record<string, unknown>>("/api/demo", { body });
