// When this account last left the events in this browser, so the events
// published since then are marked "E re". Kept in this browser only, under the
// account, and only as a time: never which events were opened or registered.
// Read and written from effects and handlers only, never while rendering.

const PREFIX = "anetari:ngjarjet-pare";

const keyOf = (accountId: string) => `${PREFIX}:${accountId}`;

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The time of the last visit; undefined when this browser has none yet for
 * the account, and null when storage cannot be used.
 */
export function readEventsSeenAt(accountId: string): number | null | undefined {
  try {
    const store = storage();
    if (!store) return null;
    const stored = store.getItem(keyOf(accountId));
    if (stored === null) return undefined;
    const at = Number(stored);
    return Number.isFinite(at) && at > 0 ? at : undefined;
  } catch {
    return null;
  }
}

/** Notes the end of a visit to the events. Storage is optional. */
export function writeEventsSeenAt(accountId: string, at: number) {
  try {
    storage()?.setItem(keyOf(accountId), String(Math.round(at)));
    return true;
  } catch {
    // Without storage no event is marked new; nothing is lost.
    return false;
  }
}
