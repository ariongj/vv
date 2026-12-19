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
 * Addresses of one item inside a module: #ngjarja-<event id> opens the events
 * with that event in view, #votimi-<poll id> opens that ballot.
 */
export const ITEM_HASHES: Record<string, string> = { "ngjarja-": "events", "votimi-": "voting" };

/** Addresses of one view inside a module: #kalendari opens the events on their month view. */
export const VIEW_HASHES: Record<string, string> = { kalendari: "events" };

/** The module a view address opens, or null. */
export function moduleOfView(hash: string): string | null {
  const id = hash.replace(/^#/, "");
  return Object.hasOwn(VIEW_HASHES, id) ? VIEW_HASHES[id] : null;
}

/** The item an address hash names, with the module that shows it, or null. */
export function itemForHash(hash: string): { module: string; id: string } | null {
  const value = hash.replace(/^#/, "");
  for (const [prefix, module] of Object.entries(ITEM_HASHES)) {
    if (!value.startsWith(prefix)) continue;
    const id = value.slice(prefix.length);
    return /^[\w.:-]{1,56}$/.test(id) ? { module, id } : null;
  }
  return null;
}

/**
 * The module an address hash opens. A hash that names no module, such as a
 * link to a form field or to the content, keeps the module that is open, so
 * an in-page link never closes a form and what was typed in it; an empty
 * hash is the dashboard. A hash that names one item or one view opens its module.
 */
export function moduleForHash(hash: string, allowed: string[], current: string) {
  const id = hash.replace(/^#/, "");
  if (allowed.includes(id)) return id;
  const view = moduleOfView(hash);
  if (view && allowed.includes(view)) return view;
  const item = itemForHash(hash);
  if (item && allowed.includes(item.module)) return item.module;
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
