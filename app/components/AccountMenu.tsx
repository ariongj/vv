"use client";

import { KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from "react";

/*
 * The avatar in the top bar opens a small menu with the profile, the way back
 * to the public site and the sign-out link. It follows the menu button pattern:
 * arrow keys move between the entries, Escape and Tab close it, and focus
 * returns to the avatar.
 */
export function AccountMenu({
  profile,
  children,
}: {
  profile: { initials: string; name: string; role: string };
  /** Menu entries; each interactive one carries role="menuitem" and tabIndex -1. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const entries = () => Array.from(root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  useEffect(() => {
    if (!open) return;
    entries()[0]?.focus();
    function onPointerDown(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = entries();
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(index + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "Tab") {
      close(false);
    }
  }

  return (
    <div
      ref={root}
      className="account-menu"
      onBlur={(event) => {
        if (open && event.relatedTarget && !root.current?.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        className="header-avatar"
        type="button"
        // The name begins with the initials the button shows, so speech input can reach it by what it says.
        aria-label={`${profile.initials} — llogaria e ${profile.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span aria-hidden="true">{profile.initials}</span>
      </button>
      {open && (
        <div
          className="account-popover"
          id={menuId}
          role="menu"
          aria-label="Llogaria"
          tabIndex={-1}
          onKeyDown={onMenuKeyDown}
          onClick={(event) => {
            // Choosing an entry closes the menu; the entry decides where focus goes next.
            if ((event.target as HTMLElement).closest('[role="menuitem"]')) setOpen(false);
          }}
        >
          <div className="account-identity" role="presentation">
            <span aria-hidden="true">{profile.initials}</span>
            <div>
              <strong>{profile.name}</strong>
              <small>{profile.role}</small>
            </div>
          </div>
          {children}
        </div>
      )}
    </div>
  );
}
