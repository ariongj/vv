"use client";

import { AnchorHTMLAttributes, MouseEvent, ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const LOGOUT_FAILED = "Dalja nuk përfundoi. Seanca është ende e hapur; provo përsëri pas pak.";
const LOGOUT_OFFLINE =
  "Dalja nuk përfundoi: lidhja me serverin dështoi. Seanca është ende e hapur; kontrollo lidhjen dhe provo përsëri.";

/** Set just before leaving, read once by the page the person lands on. */
const SIGNED_OUT_KEY = "vv-signed-out";

/** Why a sign-out did not finish, in a form the interface can name without engine text. */
class LogoutFailure extends Error {
  constructor(readonly reason: "network" | "refused") {
    super(reason);
  }
}

/**
 * True when the session lives in this app and has to be revoked with a POST.
 * Such links point to /dil, which asks for the same POST when script is off.
 */
function revokesHere(href: string) {
  return href.startsWith("/dil") || href.startsWith("/api/hostinger-auth");
}

/*
 * Ends the session and leaves the workspace. Shared by every sign-out control
 * of the shell (sidebar, account menu, phone sheet, command palette) so they
 * all revoke the server session and clear local drafts the same way.
 */
export async function signOut(href: string) {
  if (!revokesHere(href)) {
    clearEnrollmentStorage();
    window.location.assign(href);
    return;
  }
  const target = new URL(href, window.location.origin);
  const returnTo = target.searchParams.get("return_to") || "/login";
  let response: Response;
  try {
    response = await fetch("/api/hostinger-auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "logout", returnTo }),
    });
  } catch {
    throw new LogoutFailure("network");
  }
  // A proxy or an outage can answer with HTML; only our own JSON answer is read.
  const payload = (await response.json().catch(() => null)) as { redirectTo?: unknown } | null;
  if (!response.ok || typeof payload?.redirectTo !== "string") throw new LogoutFailure("refused");
  clearEnrollmentStorage();
  try {
    window.sessionStorage.setItem(SIGNED_OUT_KEY, "1");
  } catch {
    // The confirmation is a courtesy; the session is already closed.
  }
  window.location.assign(payload.redirectTo);
}

/** The sentence shown when signing out failed. Never the text of the error itself. */
export function logoutMessage(caught: unknown) {
  return caught instanceof LogoutFailure && caught.reason === "network" ? LOGOUT_OFFLINE : LOGOUT_FAILED;
}

/**
 * A failed sign-out, shown over the page at the foot of the screen, so it is
 * seen wherever the control was and does not push the header or a menu apart.
 */
export function LogoutFailureNotice({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  // One listener for the life of the notice: a menu that closes on the same
  // Escape re-renders its owner, and a listener swapped mid-event would miss it.
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  });
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") dismiss.current();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="logout-toast" role="alert">
      <p>{message}</p>
      <button type="button" onClick={onDismiss}>
        Mbyll
      </button>
    </div>,
    document.body,
  );
}

export function LogoutControl({
  href,
  className,
  children,
  ...anchor
}: {
  href: string;
  className?: string;
  children: ReactNode;
} & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "className" | "children" | "onClick">) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function logout(event: MouseEvent<HTMLAnchorElement>) {
    if (!revokesHere(href)) {
      // The link itself performs the sign-out; only local drafts are cleared here.
      clearEnrollmentStorage();
      return;
    }
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await signOut(href);
    } catch (caught) {
      setError(logoutMessage(caught));
      setPending(false);
    }
  }

  return (
    <>
      <a {...anchor} className={className} href={href} onClick={logout} aria-busy={pending}>
        {pending ? "Duke dalë…" : children}
      </a>
      {error ? <LogoutFailureNotice message={error} onDismiss={() => setError("")} /> : null}
    </>
  );
}

/**
 * "You signed out", said once on the page a sign-out leads to. Without script
 * the sign-out is a plain form and this stays silent.
 */
export function SignedOutNotice({ className }: { className?: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        if (window.sessionStorage.getItem(SIGNED_OUT_KEY)) {
          window.sessionStorage.removeItem(SIGNED_OUT_KEY);
          setShown(true);
        }
      } catch {
        // Browser storage is optional.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  // It steps aside on its own after a while; the close button ends it sooner.
  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(false), 12_000);
    return () => window.clearTimeout(timer);
  }, [shown]);
  // The live region is always there, so what appears in it is announced.
  return (
    <div className={className} role="status">
      {shown ? (
        <p className="signed-out-notice">
          <span aria-hidden="true">✓</span>
          <span>Dole nga llogaria. Seanca në këtë shfletues u mbyll.</span>
          <button type="button" onClick={() => setShown(false)} aria-label="Mbyll njoftimin e daljes">
            Mbyll
          </button>
        </p>
      ) : null}
    </div>
  );
}

/**
 * What this tab keeps of the person who signs out: the application draft, the
 * landing card's answers and the portal's drafts (app/portal/drafts.ts).
 */
const ACCOUNT_STORAGE_PREFIXES = [
  "vv-qa-application-draft-v2",
  "vv-enrollment-prefill-v2",
  "vv-portal-draft-v1",
];

function clearEnrollmentStorage() {
  try {
    for (let index = window.sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = window.sessionStorage.key(index);
      if (key && ACCOUNT_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        window.sessionStorage.removeItem(key);
      }
    }
  } catch {
    // Browser storage is optional; server-side session revocation already succeeded.
  }
}
