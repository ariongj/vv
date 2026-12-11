"use client";

import { useEffect, useRef, useState } from "react";
import { publicContent } from "@/lib/content";
import { SafeLink as Link } from "./SafeLink";

export function PublicMobileNavigation() {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && open) {
        setOpen(false);
        toggleRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);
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
        id="public-mobile-navigation"
        className="public-mobile-navigation"
        aria-label="Navigimi mobil"
        hidden={!open}
      >
        {publicContent.sq.nav.map((item) => (
          <a href={item.href} key={item.href} onClick={() => setOpen(false)}>
            {item.label}
          </a>
        ))}
        <a className="mobile-donations" href="/donacione" onClick={() => setOpen(false)}>
          <span>Donacione</span>
          <small>Kontribo edhe ti</small>
        </a>
        <Link href="/login?mode=register&return_to=/apliko" onClick={() => setOpen(false)}>
          Apliko / krijo llogari
        </Link>
        <Link href="/login?return_to=/portal" onClick={() => setOpen(false)}>
          Portali i anëtarit
        </Link>
        <Link href="/login?mode=admin&return_to=/admin" onClick={() => setOpen(false)}>
          Administrata
        </Link>
      </nav>
    </>
  );
}
