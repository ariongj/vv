"use client";

import { AnchorHTMLAttributes, MouseEvent, ReactNode, useState } from "react";

const LOGOUT_FAILED = "Dalja nuk përfundoi.";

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
  const response = await fetch("/api/hostinger-auth", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "logout", returnTo }),
  });
  const payload = (await response.json()) as { redirectTo?: string; error?: string };
  if (!response.ok || !payload.redirectTo) throw new Error(payload.error || LOGOUT_FAILED);
  clearEnrollmentStorage();
  window.location.assign(payload.redirectTo);
}

export function logoutMessage(caught: unknown) {
  return caught instanceof Error && caught.message ? caught.message : LOGOUT_FAILED;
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
      {error ? (
        <span className="logout-error" role="alert">
          {error}
        </span>
      ) : null}
    </>
  );
}

function clearEnrollmentStorage() {
  try {
    for (let index = window.sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = window.sessionStorage.key(index);
      if (key?.startsWith("vv-qa-application-draft-v2") || key?.startsWith("vv-enrollment-prefill-v2")) {
        window.sessionStorage.removeItem(key);
      }
    }
  } catch {
    // Browser storage is optional; server-side session revocation already succeeded.
  }
}
