// The polls whose results a member has looked at, so the home stops pointing
// to them. Kept in this browser only, under the account, and only the poll
// ids: never a choice, a receipt or anything else about a ballot.

import { useMemo, useSyncExternalStore } from "react";

const PREFIX = "anetari:votime-pare";
/** Said in the same tab when the list changes; other tabs hear the storage event. */
const CHANGED = "anetari:votime-pare-changed";
/** The oldest ids give way first, so the list stays small. */
const KEEP = 200;

const keyOf = (accountId: string) => `${PREFIX}:${accountId}`;

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readIds(accountId: string): string[] | null {
  try {
    const store = storage();
    if (!store) return null;
    const parsed: unknown = JSON.parse(store.getItem(keyOf(accountId)) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return null;
  }
}

/** Notes that the member has seen the results of this poll. Storage is optional. */
export function markPollSeen(accountId: string, pollId: string) {
  const seen = readIds(accountId);
  if (!seen || seen.includes(pollId)) return;
  try {
    storage()?.setItem(keyOf(accountId), JSON.stringify([...seen, pollId].slice(-KEEP)));
    window.dispatchEvent(new Event(CHANGED));
  } catch {
    // Without storage the home keeps pointing to the results; nothing is lost.
  }
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGED, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGED, callback);
  };
}

/**
 * The ids of the polls whose results this account has seen in this browser.
 * Null when that cannot be known: no account, no storage, or the first render
 * on the server. The home then points to no results at all, rather than to
 * every result again and again.
 */
export function useSeenPolls(accountId: string | null | undefined): string[] | null {
  const text = useSyncExternalStore(
    subscribe,
    () => {
      if (!accountId) return null;
      const seen = readIds(accountId);
      return seen ? JSON.stringify(seen) : null;
    },
    () => null,
  );
  return useMemo(() => (text === null ? null : (JSON.parse(text) as string[])), [text]);
}
