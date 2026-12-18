// The member's data for every screen of the app: what the portal shows (the
// application, meetings, requests, notices, ideas, contributions, preferences) and
// the consultations. It is read when the app opens, again when it comes back to the
// front after a while, on pull to refresh, and after every action the member takes.

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";

import { emptyPortalData, type PortalData, PortalError, type VotingData } from "@/app/portal/portal-data";

import { readScope, sendAction } from "./api";

/** Data older than this is read again when the app comes back to the front. */
const STALE_AFTER_MS = 60_000;
/** How often the clock of the screens moves on: "sot", closing times, meetings under way. */
const CLOCK_MS = 30_000;

type PortalApi = {
  data: PortalData;
  voting: VotingData | null;
  loading: boolean;
  /** Set when the last reading of the portal failed; the data shown is the last that arrived. */
  error: PortalError | null;
  votingError: PortalError | null;
  refreshing: boolean;
  now: number;
  refresh: () => Promise<void>;
  /** Sends one action, then reads the portal again (and the consultations when asked). */
  act: <T = Record<string, unknown>>(
    body: Record<string, unknown>,
    options?: { voting?: boolean },
  ) => Promise<T & Record<string, unknown>>;
};

const PortalContext = createContext<PortalApi | null>(null);

const asError = (error: unknown) =>
  error instanceof PortalError
    ? error
    : new PortalError("Shërbimi nuk u përgjigj si duhet. Provo përsëri pas pak.");

export function PortalProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<PortalData>(emptyPortalData);
  const [voting, setVoting] = useState<VotingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<PortalError | null>(null);
  const [votingError, setVotingError] = useState<PortalError | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const loadedAt = useRef(0);
  const reading = useRef<Promise<void> | null>(null);

  const readVoting = useCallback(async () => {
    try {
      const answer = await readScope<VotingData>("voting");
      setVoting({
        polls: Array.isArray(answer.polls) ? answer.polls : [],
        pollOptions: Array.isArray(answer.pollOptions) ? answer.pollOptions : [],
        pollVotes: Array.isArray(answer.pollVotes) ? answer.pollVotes : [],
      });
      setVotingError(null);
    } catch (caught) {
      setVotingError(asError(caught));
    }
  }, []);

  const readMember = useCallback(async () => {
    try {
      const answer = await readScope<PortalData>("member");
      setData({ ...emptyPortalData, ...answer });
      setError(null);
      loadedAt.current = Date.now();
    } catch (caught) {
      setError(asError(caught));
    }
  }, []);

  const load = useCallback(() => {
    // One reading at a time: a pull to refresh during the first load joins it.
    reading.current ??= Promise.all([readMember(), readVoting()])
      .then(() => undefined)
      .finally(() => {
        reading.current = null;
        setNow(Date.now());
        setLoading(false);
      });
    return reading.current;
  }, [readMember, readVoting]);

  // The member layout keys this provider by account, so another account signing in on this phone starts from nothing.
  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), CLOCK_MS);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      setNow(Date.now());
      if (Date.now() - loadedAt.current > STALE_AFTER_MS) void load();
    });
    return () => {
      clearInterval(clock);
      subscription.remove();
    };
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const act = useCallback<PortalApi["act"]>(
    async (body, options) => {
      const answer = await sendAction(body);
      await Promise.all([readMember(), options?.voting ? readVoting() : Promise.resolve()]);
      setNow(Date.now());
      return answer as never;
    },
    [readMember, readVoting],
  );

  const value = useMemo(
    () => ({ data, voting, loading, error, votingError, refreshing, now, refresh, act }),
    [data, voting, loading, error, votingError, refreshing, now, refresh, act],
  );
  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortal() {
  const value = useContext(PortalContext);
  if (!value) throw new Error("usePortal is used outside PortalProvider.");
  return value;
}
