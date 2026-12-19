"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Art, type ArtName } from "../components/Art";
import { SignInAgain } from "../components/SessionExpired";
import type { Problem, Tone } from "./portal-data";

/**
 * The time now, read again every half minute, so a deadline passes on screen
 * while the page stays open. The server stays the authority.
 */
export function useNow(interval = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), interval);
    return () => window.clearInterval(timer);
  }, [interval]);
  return now;
}

/** A state in one or two words. The colour repeats what the words already say. */
export function Chip({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`pt-chip pt-chip-${tone}`}>{children}</span>;
}

/**
 * A message that belongs to the control next to it. Errors interrupt
 * (role alert); confirmations and explanations are announced politely.
 */
export function Note({
  tone = "info",
  children,
  id,
  quiet = false,
}: {
  tone?: "info" | "success" | "error" | "warning";
  children: ReactNode;
  id?: string;
  /** A standing explanation that is not the result of an action. */
  quiet?: boolean;
}) {
  return (
    <div
      className={`pt-note pt-note-${tone}`}
      id={id}
      role={quiet ? undefined : tone === "error" ? "alert" : "status"}
    >
      {children}
    </div>
  );
}

/**
 * An action that did not go through, next to the control that sent it. When
 * the session has ended, the way forward is signing in again and coming back
 * to the same module; kept says what waits there, such as the text written.
 */
export function ProblemNote({
  problem,
  module,
  kept,
}: {
  problem: Problem;
  /** The portal module to return to after signing in again. */
  module: string;
  kept?: string;
}) {
  return (
    <Note tone="error">
      {problem.message}
      {problem.signedOut && (
        <>
          {kept ? <p>{kept}</p> : null}
          <div className="pt-actions pt-note-actions">
            <SignInAgain returnTo={`/portal#${module}`} />
          </div>
        </>
      )}
    </Note>
  );
}

/** Something could not be read. Says so, and offers the way to try again. */
export function Failure({
  title,
  message,
  onRetry,
  retrying = false,
  signedOut = false,
  module = "dashboard",
}: {
  title: string;
  message: string;
  onRetry: () => void;
  retrying?: boolean;
  signedOut?: boolean;
  /** The portal module to return to after signing in again. */
  module?: string;
}) {
  return (
    <div className="pt-state pt-state-failed" role="alert">
      <span className="pt-state-mark" aria-hidden="true">
        !
      </span>
      <div>
        <strong>{title}</strong>
        <p>{message}</p>
        {signedOut ? (
          <SignInAgain returnTo={`/portal#${module}`} />
        ) : (
          <button className="pt-btn" type="button" onClick={onRetry} disabled={retrying}>
            {retrying ? "Duke provuar…" : "Provo përsëri"}
          </button>
        )}
      </div>
    </div>
  );
}

/** Placeholder rows while a module reads its data. */
export function Loading({ label }: { label: string }) {
  return (
    <div className="pt-state pt-state-loading" role="status">
      <span className="pt-spinner" aria-hidden="true" />
      <strong>{label}</strong>
    </div>
  );
}

/**
 * Nothing to list yet: a picture, one line that says so, and the way on. note: a short line under it, only where the
 * empty list needs a reason.
 */
export function EmptyState({
  art,
  title,
  note,
  action,
  live = false,
}: {
  art: ArtName;
  title: ReactNode;
  note?: ReactNode;
  action?: ReactNode;
  /** The list emptied because of something the person did, such as a search: said politely. */
  live?: boolean;
}) {
  return (
    <div className="empty-state pt-empty" role={live ? "status" : undefined}>
      <Art name={art} className="pt-empty-art" sizes="(max-width: 760px) 50vw, 220px" />
      <strong>{title}</strong>
      {note ? <p>{note}</p> : null}
      {action}
    </div>
  );
}

/**
 * A module that opens with active membership. Says what it is for, why it is
 * closed for this account and what the person can do now.
 */
export function Gate({
  title,
  purpose,
  reason,
  action,
  art,
}: {
  title: string;
  /** What the module is for, in one sentence. */
  purpose: string;
  /** Why it is closed for this account right now. */
  reason: string;
  action: ReactNode;
  /** The picture of what opens, shown muted beside the reason. */
  art?: ArtName;
}) {
  return (
    <section className={art ? "pt-gate has-art" : "pt-gate"}>
      {art && <Art name={art} className="pt-gate-art" eager sizes="(max-width: 760px) 100vw, 300px" />}
      <span className="pt-gate-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
          <path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7" strokeLinecap="round" />
        </svg>
      </span>
      <div>
        <span className="pt-eyebrow">Hapet me anëtarësi aktive</span>
        <h2>{title}</h2>
        <p>{purpose}</p>
        <p className="pt-gate-reason">{reason}</p>
        <div className="pt-actions">{action}</div>
        <small>Pjesëmarrja nuk varet nga asnjë kontribut financiar.</small>
      </div>
    </section>
  );
}
