"use client";

import { RefObject, useEffect, useRef } from "react";

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/*
 * Behaviour every modal surface of the shell shares: the page behind stops
 * scrolling, Tab stays inside the surface, Escape closes it, and focus goes
 * back to the control that opened it. The caller marks the rest of the shell
 * `inert` and renders the surface only while it is open.
 */
export function useModalOverlay(
  surface: RefObject<HTMLElement | null>,
  onClose: () => void,
  initialFocus?: RefObject<HTMLElement | null>,
) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const container = surface.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // Lock the viewport. The width the scrollbar occupied is given back as
    // padding so the page does not jump sideways on desktop.
    const root = document.documentElement;
    const scrollbar = window.innerWidth - root.clientWidth;
    const previous = { overflow: root.style.overflow, paddingRight: root.style.paddingRight };
    root.style.overflow = "hidden";
    if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`;

    (initialFocus?.current ?? container?.querySelector<HTMLElement>(FOCUSABLE) ?? container)?.focus({
      preventScroll: true,
    });

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
        return;
      }
      if (event.key !== "Tab" || !container) return;
      const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (item) => item.tabIndex >= 0 && item.getClientRects().length > 0,
      );
      if (!items.length) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      if (!container.contains(current)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      root.style.overflow = previous.overflow;
      root.style.paddingRight = previous.paddingRight;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [surface, initialFocus]);
}
