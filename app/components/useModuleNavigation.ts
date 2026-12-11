"use client";

import { useCallback, useSyncExternalStore } from "react";

function subscribe(callback: () => void) {
  window.addEventListener("hashchange", callback);
  window.addEventListener("popstate", callback);
  return () => {
    window.removeEventListener("hashchange", callback);
    window.removeEventListener("popstate", callback);
  };
}

export function useModuleNavigation(allowed: string[]) {
  const snapshot = useCallback(() => {
    const id = window.location.hash.slice(1);
    return allowed.includes(id) ? id : "dashboard";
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
