"use client";

import { MouseEvent, ReactNode, useState } from "react";

export function LogoutControl({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function logout(event: MouseEvent<HTMLAnchorElement>) {
    if (!href.startsWith("/api/hostinger-auth")) {
      clearEnrollmentStorage();
      return;
    }
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const target = new URL(href, window.location.origin);
      const returnTo = target.searchParams.get("return_to") || "/login";
      const response = await fetch("/api/hostinger-auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "logout", returnTo }),
      });
      const payload = (await response.json()) as { redirectTo?: string; error?: string };
      if (!response.ok || !payload.redirectTo) throw new Error(payload.error || "Dalja nuk përfundoi.");
      clearEnrollmentStorage();
      window.location.assign(payload.redirectTo);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Dalja nuk përfundoi.");
      setPending(false);
    }
  }

  return (
    <>
      <a className={className} href={href} onClick={logout} aria-busy={pending}>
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
