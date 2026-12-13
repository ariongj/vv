// Text a member is writing survives switching modules and signing in again
// in the same tab. Drafts live in this tab's session storage only, under the
// account that wrote them; another account in the tab never sees them.

const PREFIX = "vv-portal-draft-v1";

const keyOf = (name: string, owner: string) => `${PREFIX}:${name}:${owner.toLocaleLowerCase("en")}`;

function storage() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** The stored draft, or null when there is none or storage is unavailable. */
export function readDraft<T>(name: string, owner: string, valid: (value: unknown) => value is T): T | null {
  try {
    const saved = storage()?.getItem(keyOf(name, owner));
    if (!saved) return null;
    const parsed: unknown = JSON.parse(saved);
    return valid(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeDraft(name: string, owner: string, value: unknown) {
  try {
    storage()?.setItem(keyOf(name, owner), JSON.stringify(value));
  } catch {
    // Storage is optional; the draft then lives only on screen.
  }
}

export function clearDraft(name: string, owner: string) {
  try {
    storage()?.removeItem(keyOf(name, owner));
  } catch {
    // Nothing to clear.
  }
}

/** Removes the drafts of every other account that used this tab. */
export function dropOtherDrafts(owner: string) {
  const store = storage();
  if (!store) return;
  const mine = `:${owner.toLocaleLowerCase("en")}`;
  try {
    for (let index = store.length - 1; index >= 0; index -= 1) {
      const key = store.key(index);
      if (key?.startsWith(`${PREFIX}:`) && !key.endsWith(mine)) store.removeItem(key);
    }
  } catch {
    // Storage is optional.
  }
}
