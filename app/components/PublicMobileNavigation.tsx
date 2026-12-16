"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { publicContent, type PublicPagePath } from "@/lib/content";
import { SafeLink as Link } from "./SafeLink";
import { LogoutControl } from "./LogoutControl";
import type { PublicSession } from "./SiteChrome";

const noSubscription = () => () => {};

export function PublicMobileNavigation({
  session = null,
  current,
}: {
  session?: PublicSession | null;
  /** The page being read; its link in the menu is marked as the current page. */
  current?: PublicPagePath;
}) {
  // False in the server HTML and during hydration, true once the menu button can respond.
  const interactive = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    }
    // A tap or click anywhere outside the menu and its button closes it.
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target || panelRef.current?.contains(target) || toggleRef.current?.contains(target)) return;
      setOpen(false);
    }
    // The page behind the open menu stays where it is.
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      root.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const close = () => setOpen(false);

  // Without JavaScript, or while it is still loading, the same spot is a plain link to the
  // footer, which carries every page and account link the menu would open.
  if (!interactive) {
    return (
      <a className="public-menu-toggle" href="#footer-navigation" aria-label="Navigimi, në fund të faqes">
        <span aria-hidden="true">☰</span>
      </a>
    );
  }

  return (
    <>
      <button
        ref={toggleRef}
        className="public-menu-toggle"
        type="button"
        aria-expanded={open}
        aria-controls="public-mobile-navigation"
        aria-label={open ? "Mbyll navigimin" : "Hap navigimin"}
        onClick={() => setOpen((current) => !current)}
      >
        <span aria-hidden="true">{open ? "×" : "☰"}</span>
      </button>
      <nav
        ref={panelRef}
        id="public-mobile-navigation"
        className="public-mobile-navigation"
        aria-label="Navigimi mobil"
        hidden={!open}
      >
        {publicContent.sq.nav.map((item) => (
          <a
            href={item.href}
            key={item.href}
            onClick={close}
            aria-current={item.href === current ? "page" : undefined}
          >
            {item.label}
          </a>
        ))}
        <a className="mobile-donations" href="/donacione" onClick={() => setOpen(false)}>
          <span>Donacione</span>
          <small>Kontribuo edhe ti</small>
        </a>
        {session ? (
          <>
            <p className="mobile-account">
              <small>Je kyçur si</small>
              <strong>{session.displayName}</strong>
            </p>
            <Link href={session.admin ? "/admin" : "/portal"} onClick={close}>
              {session.admin ? "Administrata" : "Portali im"}
            </Link>
            {!session.admin && (
              <Link href="/apliko" onClick={close}>
                Aplikimi im
              </Link>
            )}
            <LogoutControl href={session.signOutHref}>Dil</LogoutControl>
          </>
        ) : (
          <>
            <Link href="/#fillo" onClick={close}>
              Apliko / krijo llogari
            </Link>
            <Link href="/login?return_to=/portal" onClick={close}>
              Portali i anëtarit
            </Link>
          </>
        )}
      </nav>
    </>
  );
}
