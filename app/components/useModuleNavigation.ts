"use client";

import { useCallback, useRef, useSyncExternalStore } from "react";

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  window.addEventListener("popstate", callback);
  return () => {
    window.removeEventListener("hashchange", callback);
    window.removeEventListener("popstate", callback);
  };
}

/**
 * The module an address hash opens. A hash that names no module, such as a
 * link to a form field or to the content, keeps the module that is open, so
 * an in-page link never closes a form and what was typed in it; an empty
 * hash is the dashboard.
 */
export function moduleForHash(hash: string, allowed: string[], current: string) {
  const id = hash.replace(/^#/, "");
  if (allowed.includes(id)) return id;
  if (!id) return "dashboard";
  return allowed.includes(current) ? current : "dashboard";
}

export function useModuleNavigation(allowed: string[]) {
  const current = useRef("dashboard");
  const snapshot = useCallback(() => {
    current.current = moduleForHash(window.location.hash, allowed, current.current);
    return current.current;
  }, [allowed]);
  const active = useSyncExternalStore(subscribe, snapshot, () => "dashboard");
  const navigate = useCallback(
    (id: string) => {
      if (!allowed.includes(id) || window.location.hash === `#${id}`) return;
      window.history.pushState(null, "", `#${id}`);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    },
    [allowed],
  );
  return [active, navigate] as const;
}
