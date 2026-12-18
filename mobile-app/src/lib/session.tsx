// The member's app session: signing in, creating an account and signing out, and
// the token kept in the phone's secure storage between launches. The server keeps
// an app session for thirty days and can end it sooner; when it does, the app
// returns to the sign-in screen with a sentence that says why.

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { PortalError } from "@/app/portal/portal-data";

import { requestJson, setRequestToken } from "./api";
import { readSecret, removeSecret, writeSecret } from "./secure";

const SESSION_KEY = "anetari.app-session.v1";

export type Account = { userId: string; displayName: string; email: string };
type Stored = Account & { token: string; expiresAt: number };

export type SessionState =
  | { status: "loading" }
  | { status: "signedOut"; notice?: string }
  | { status: "signedIn"; account: Account; token: string; expiresAt: number };

type AuthAnswer = {
  token?: unknown;
  expiresAt?: unknown;
  userId?: unknown;
  displayName?: unknown;
  email?: unknown;
};

type SessionApi = {
  session: SessionState;
  signIn: (email: string, password: string) => Promise<void>;
  register: (fields: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
  }) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionApi | null>(null);

const EXPIRED = "Seanca ka përfunduar. Kyçu përsëri për të vazhduar.";
const BAD_ANSWER = "Shërbimi nuk u përgjigj si duhet. Provo përsëri pas pak.";

function storedFrom(answer: AuthAnswer): Stored {
  const { token, expiresAt, userId, displayName, email } = answer;
  if (typeof token !== "string" || typeof expiresAt !== "number" || typeof userId !== "string")
    throw new PortalError(BAD_ANSWER);
  return {
    token,
    expiresAt,
    userId,
    displayName: typeof displayName === "string" ? displayName : "",
    email: typeof email === "string" ? email : "",
  };
}

function parseStored(text: string | null): Stored | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<Stored>;
    if (
      typeof value.token !== "string" ||
      typeof value.expiresAt !== "number" ||
      typeof value.userId !== "string"
    )
      return null;
    return {
      token: value.token,
      expiresAt: value.expiresAt,
      userId: value.userId,
      displayName: typeof value.displayName === "string" ? value.displayName : "",
      email: typeof value.email === "string" ? value.email : "",
    };
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>({ status: "loading" });

  const forget = useCallback(async (notice?: string) => {
    setRequestToken(null, null);
    await removeSecret(SESSION_KEY).catch(() => undefined);
    setSession({ status: "signedOut", notice });
  }, []);

  // Every request of the app carries the token from the moment the session exists, before any screen of the
  // signed-in part asks for data; a refusal for a session that ended signs the app out.
  const enter = useCallback(
    (stored: Stored) => {
      const { token, expiresAt, ...account } = stored;
      setRequestToken(token, () => void forget(EXPIRED));
      setSession({ status: "signedIn", account, token, expiresAt });
    },
    [forget],
  );

  const keep = useCallback(
    async (stored: Stored) => {
      await writeSecret(SESSION_KEY, JSON.stringify(stored));
      enter(stored);
    },
    [enter],
  );

  useEffect(() => {
    let live = true;
    readSecret(SESSION_KEY)
      .then(parseStored)
      .catch(() => null)
      .then((stored) => {
        if (!live) return;
        if (!stored) return setSession({ status: "signedOut" });
        if (stored.expiresAt <= Date.now()) return void forget(EXPIRED);
        enter(stored);
      });
    return () => {
      live = false;
    };
  }, [forget, enter]);

  const token = session.status === "signedIn" ? session.token : null;

  const signIn = useCallback(
    async (email: string, password: string) => {
      const answer = await requestJson<AuthAnswer>("/api/hostinger-auth", {
        token: null,
        body: { action: "login", mode: "member", email: email.trim(), password },
      });
      await keep(storedFrom(answer));
    },
    [keep],
  );

  const register = useCallback<SessionApi["register"]>(
    async ({ firstName, lastName, email, password }) => {
      const displayName = `${firstName.trim()} ${lastName.trim()}`.replace(/\s+/g, " ");
      const answer = await requestJson<AuthAnswer>("/api/hostinger-auth", {
        token: null,
        body: {
          action: "register",
          mode: "member",
          firstName,
          lastName,
          displayName,
          email: email.trim(),
          password,
        },
      });
      await keep(storedFrom(answer));
    },
    [keep],
  );

  const signOut = useCallback(async () => {
    const current = token;
    await forget();
    // The server forgets the session too; leaving works the same when the phone is offline.
    if (current)
      await requestJson("/api/hostinger-auth", { token: current, body: { action: "logout" } }).catch(
        () => undefined,
      );
  }, [forget, token]);

  const value = useMemo(() => ({ session, signIn, register, signOut }), [session, signIn, register, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession is used outside SessionProvider.");
  return value;
}

/** The signed-in account; screens inside the signed-in part of the app only. */
export function useAccount(): Account {
  const { session } = useSession();
  if (session.status !== "signedIn") throw new Error("useAccount is used while signed out.");
  return session.account;
}
