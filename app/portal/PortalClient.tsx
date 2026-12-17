"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SafeLink as Link } from "../components/SafeLink";
import { ProductShell, ShellNavItem } from "../components/ProductShell";
import { SignInAgain } from "../components/SessionExpired";
import { itemForHash, moduleOfView, useModuleNavigation } from "../components/useModuleNavigation";
import { MemberEvents } from "./MemberEvents";
import {
  PrivacyRequestComposer,
  PrivacyRequestType,
  SavedPrivacyRequest,
  SentPrivacyRequest,
} from "./PrivacyRequestComposer";
import { Home } from "./Home";
import { Profile } from "./Profile";
import { Requests, RequestsFocus } from "./Requests";
import {
  applicationState,
  ChannelPreferences,
  emptyPortalData,
  initialsOf,
  isActiveStatus,
  isPendingStatus,
  PortalData,
  PortalError,
  postDemo,
  problemOf,
  readDemo,
  VotingData,
} from "./portal-data";
import { Contributions } from "./Contributions";
import { clearDraft, dropOtherDrafts, readDraft, writeDraft } from "./drafts";
import { Ideas } from "./Ideas";
import { MarkReadResult, Notifications, NoticeTarget } from "./Notifications";
import { portalCommands } from "./paletteCommands";
import { readEventsSeenAt, writeEventsSeenAt } from "./seenEvents";
import { Gate } from "./ui";
import { Volunteer } from "./Volunteer";
import { Voting } from "./Voting";

// The phone bar shows the first four and "Tjera": voting sits in the bar with
// its own badge, the requests are one tap away, and the bell in the phone
// topbar covers the notifications, which are also under "Tjera".
const baseNav: ShellNavItem[] = [
  { id: "dashboard", label: "Përmbledhja", short: "Kreu" },
  { id: "events", label: "Ngjarjet", short: "Ngjarje" },
  { id: "voting", label: "Votime dhe konsultime", short: "Voto" },
  { id: "requests", label: "Kërkesat e mia", short: "Kërkesat" },
  { id: "notifications", label: "Njoftimet", short: "Njoftime" },
  { id: "ideas", label: "Ide dhe propozime", short: "Ide" },
  { id: "volunteer", label: "Vullnetarizmi", short: "Vullnetar" },
  { id: "contributions", label: "Kontributet", short: "Kontribute" },
  { id: "privacy", label: "Profili dhe privatësia", short: "Privatësia" },
];
const moduleIds = baseNav.map((item) => item.id);
const titles: Record<string, [string, string]> = {
  dashboard: ["Portali yt", "Aplikimi yt, njoftimet dhe takimet e ardhshme."],
  events: ["Ngjarjet", "Shiko kalendarin e takimeve dhe regjistrimet e tua."],
  notifications: ["Njoftimet", "Njoftimet e ekipit dhe përgjigjet për kërkesat e tua."],
  ideas: ["Ide dhe propozime", "Paraqit një propozim dhe ndiq përgjigjen e ekipit."],
  voting: [
    "Votime dhe konsultime",
    "Shiko konsultimet ku ke të drejtë pjesëmarrjeje dhe statusin e votës tënde.",
  ],
  volunteer: ["Vullnetarizmi", "Shpreh interes për një mundësi shembull; ruhet vetëm interesi yt."],
  contributions: ["Kontributet", "Histori e kontributeve vullnetare, pa ndryshim të të drejtave."],
  requests: ["Kërkesat e mia", "Bëj një kërkesë te ekipi dhe ndiq përgjigjen deri në fund."],
  privacy: ["Profili dhe privatësia", "Të dhënat e tua, kanalet e kontaktit dhe hyrja."],
};

/** The module a request form was opened from; leaving it unsent goes back there. */
type RequestOrigin = "requests" | "privacy" | "dashboard";
/** The privacy request being written: its type, the text so far and the sentence it started from. */
type RequestDraft = {
  type: PrivacyRequestType;
  details: string;
  template: string;
  /** Set once the request is stored: the module then shows its confirmation. */
  sent?: SentPrivacyRequest | null;
  /** Absent from a draft kept before the requests had their own module: it came from the profile's list. */
  from?: RequestOrigin;
};
const REQUEST_DRAFT = "privacy-request";
const requestTypes: PrivacyRequestType[] = ["export", "correction", "withdrawal", "contact"];
const requestOrigins: RequestOrigin[] = ["requests", "privacy", "dashboard"];
/** What the form's way back names, by the module it returns to. */
const originLabels: Record<RequestOrigin, string> = {
  requests: "Kërkesat e mia",
  privacy: "Profili dhe privatësia",
  dashboard: "Përmbledhja",
};
const isRequestDraft = (value: unknown): value is RequestDraft => {
  const draft = value as Partial<RequestDraft> | null;
  return (
    requestTypes.includes(draft?.type as PrivacyRequestType) &&
    typeof draft?.details === "string" &&
    typeof draft.template === "string" &&
    (draft.from === undefined || requestOrigins.includes(draft.from))
  );
};

const languageName = (code: string) =>
  ({ sr: "serbisht", en: "anglisht", sq: "shqip" })[code.toLowerCase()] ?? "gjuhën e zgjedhur";

/** Data older than this is read again when the person comes back to the tab. */
const STALE_AFTER_MS = 60_000;
/** While the member waits for a place and looks at the events or the home, a freed place shows within this time. */
const PLACE_CHECK_MS = 120_000;
/** How often the palette's "Sot", "Nesër" and closing times are brought up to the clock. */
const CLOCK_MS = 30_000;

export function MemberPortal({
  session,
  logoutHref,
}: {
  session: { displayName: string; email: string };
  logoutHref: string;
}) {
  const [active, setActive] = useModuleNavigation(moduleIds);
  const [data, setData] = useState<PortalData>(emptyPortalData);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<PortalError | null>(null);
  const [voting, setVoting] = useState<VotingData | null>(null);
  const [votingError, setVotingError] = useState<PortalError | null>(null);
  const [requestDraft, setRequestDraft] = useState<RequestDraft | null>(null);
  const [requestsFocus, setRequestsFocus] = useState<RequestsFocus>(null);
  const [eventFocus, setEventFocus] = useState<{ id: string } | null>(null);
  const [eventsView, setEventsView] = useState<{ view: "calendar" } | null>(null);
  const [pollFocus, setPollFocus] = useState<{ id: string } | null>(null);
  const [ideaFocus, setIdeaFocus] = useState<{ id: string } | null>(null);
  const [cardFocus, setCardFocus] = useState<{ card: true } | null>(null);
  // When this account last left the events in this browser; events published later are new.
  const [eventsSeen, setEventsSeen] = useState<{ accountId: string; at: number } | null>(null);
  const loadedAt = useRef(0);
  // The clock the palette's items are told by: a meeting under way or a poll past its closing time drops out of it
  // while the page stays open. Kept here, not through the modules' own clock, so the loading render needs nothing more.
  const [now, setNow] = useState(() => Date.now());
  const [configuredTitle, configuredSubtitle] = titles[active] ?? titles.dashboard;
  const profileReady = !loading && !loadError;
  // An account without an application whose request to link an existing membership waits for a person.
  const activationPending = profileReady && !data.account && data.activation?.status === "human_review";
  const subtitle =
    active !== "dashboard"
      ? configuredSubtitle
      : !profileReady
        ? "Statusi, njoftimet dhe takimet e tua."
        : data.hasActiveMembership
          ? "Ajo që pret veprim nga ti, takimet e ardhshme dhe materialet e ekipit."
          : data.account
            ? "Ecuria e aplikimit tënd dhe ajo që mund të bësh ndërkohë."
            : activationPending
              ? "Kërkesa jote për aktivizim po verifikohet."
              : "Fillo me aplikimin për anëtarësim.";
  // A module keeps its own name while it loads; the greeting waits for the
  // account, so no name or status flashes before it is known.
  const title =
    active !== "dashboard"
      ? configuredTitle
      : profileReady
        ? `Mirë se erdhe, ${(data.account?.first_name || session.displayName).split(" ")[0]}.`
        : "Portali yt";

  /**
   * Reads everything the portal shows. Member data decides whether the portal
   * can be used at all; the voting list fails on its own, inside its module.
   * A quiet read keeps what is on screen when it fails.
   */
  const applyVoting = useCallback(
    (result: PromiseSettledResult<VotingData & Record<string, unknown>>, quiet?: boolean) => {
      if (result.status === "fulfilled") {
        setVoting({
          polls: result.value.polls ?? [],
          pollOptions: result.value.pollOptions ?? [],
          pollVotes: result.value.pollVotes ?? [],
        });
        setVotingError(null);
      } else if (!quiet) {
        setVotingError(
          result.reason instanceof PortalError
            ? result.reason
            : new PortalError("Votimet nuk u ngarkuan. Provo përsëri."),
        );
      }
    },
    [],
  );
  const load = useCallback(
    async (options?: { quiet?: boolean }) => {
      const [memberResult, votingResult] = await Promise.allSettled([
        readDemo<PortalData>("member"),
        readDemo<VotingData>("voting"),
      ]);
      applyVoting(votingResult, options?.quiet);
      if (memberResult.status === "rejected") {
        const failure =
          memberResult.reason instanceof PortalError
            ? memberResult.reason
            : new PortalError("Të dhënat e portalit nuk u ngarkuan. Provo përsëri.");
        if (!options?.quiet) setLoadError(failure);
        setLoading(false);
        throw failure;
      }
      const next = memberResult.value;
      setData({ ...emptyPortalData, ...next });
      setLoadError(null);
      setLoading(false);
      loadedAt.current = Date.now();
    },
    [applyVoting],
  );
  /**
   * Reads the voting list alone. A failure here belongs to the voting module
   * and never replaces the portal; a quiet read keeps what is on screen.
   */
  const reloadVoting = useCallback(
    async (options?: { quiet?: boolean }) => {
      const [result] = await Promise.allSettled([readDemo<VotingData>("voting")]);
      applyVoting(result, options?.quiet);
      if (result.status === "rejected") throw result.reason;
    },
    [applyVoting],
  );
  useEffect(() => {
    const timer = window.setTimeout(() => {
      // A request written before signing in again in this tab waits where it was left.
      dropOtherDrafts(session.email);
      const draft = readDraft(REQUEST_DRAFT, session.email, isRequestDraft);
      if (draft) setRequestDraft(draft);
      void load().catch(() => undefined);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load, session.email]);
  // Coming back to the tab after a while shows the current state, not the one
  // from when the tab was left: a decision, a new notification, a closed poll.
  useEffect(() => {
    function refreshWhenStale() {
      if (document.visibilityState !== "visible" || !loadedAt.current) return;
      if (Date.now() - loadedAt.current < STALE_AFTER_MS) return;
      loadedAt.current = Date.now();
      void load({ quiet: true }).catch(() => undefined);
    }
    document.addEventListener("visibilitychange", refreshWhenStale);
    return () => document.removeEventListener("visibilitychange", refreshWhenStale);
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => window.clearInterval(timer);
  }, []);

  // A place on a waiting list can turn into a place at the meeting while the page is open: while the member waits
  // for one and the events or the home are on screen, the data is read again quietly every two minutes.
  const waitingForPlace =
    profileReady &&
    (active === "events" || active === "dashboard") &&
    data.rsvps.some(
      (item) => item.status === "waitlist" && data.events.some((event) => event.id === item.event_id),
    );
  useEffect(() => {
    if (!waitingForPlace) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      loadedAt.current = Date.now();
      void load({ quiet: true }).catch(() => undefined);
    }, PLACE_CHECK_MS);
    return () => window.clearInterval(timer);
  }, [waitingForPlace, load]);

  /**
   * Opens a module from a link inside the content. It opens at the top, as it
   * does from the menu, instead of at the scroll position of the module left.
   */
  function openModule(id: string) {
    setActive(id);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  /** Opens the events with one event brought into view and its action focused. */
  function openEvent(eventId: string) {
    setEventFocus({ id: eventId });
    openModule("events");
  }
  // Spent once shown: the events opened later from the menu start at the top.
  const eventFocused = useCallback(() => setEventFocus(null), []);
  /** Opens the voting on one ballot, with its heading focused. */
  function openPoll(pollId: string) {
    setPollFocus({ id: pollId });
    openModule("voting");
  }
  // Spent once shown, like the event focus: the voting opened later from the menu starts on the poll that waits first.
  const pollFocused = useCallback(() => setPollFocus(null), []);
  // Spent once shown, like the event focus: the events opened later from the menu start on the coming ones.
  const eventsViewShown = useCallback(() => setEventsView(null), []);
  /** Opens the events on their month view, as the calendar shortcut of the public site does. */
  function openCalendar() {
    setEventsView({ view: "calendar" });
    openModule("events");
  }
  // An address can name one event or one poll (#ngjarja-…, #votimi-…): the
  // module opens with that item in view. #kalendari opens the events on their
  // month view. The address stays, so a reload shows the item again. Read in
  // an effect, after the first render.
  useEffect(() => {
    function showItem() {
      const item = itemForHash(window.location.hash);
      if (item?.module === "events") setEventFocus({ id: item.id });
      if (item?.module === "voting") setPollFocus({ id: item.id });
      if (moduleOfView(window.location.hash) === "events") setEventsView({ view: "calendar" });
    }
    const timer = window.setTimeout(showItem, 0);
    window.addEventListener("hashchange", showItem);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", showItem);
    };
  }, []);
  // Without active membership the voting shows its gate: a poll pointed to is spent with no effect.
  const votingGated = profileReady && !data.hasActiveMembership;
  useEffect(() => {
    if (!pollFocus || !votingGated) return;
    const timer = window.setTimeout(() => setPollFocus(null), 0);
    return () => window.clearTimeout(timer);
  }, [pollFocus, votingGated]);
  /**
   * Opens the home with the member card brought into view and focused. On a
   * phone the card sits below the home's other cards, so the top of the home
   * would not show it.
   */
  function openCard() {
    setCardFocus({ card: true });
    openModule("dashboard");
  }
  // Spent once shown, like the event focus: the home opened later starts at the top.
  const cardFocused = useCallback(() => setCardFocus(null), []);
  /** Opens the ideas with one idea brought into view and its title focused, where the team's reply shows. */
  function openIdea(ideaId: string) {
    setIdeaFocus({ id: ideaId });
    openModule("ideas");
  }
  // Spent once shown, like the event focus.
  const ideaFocused = useCallback(() => setIdeaFocus(null), []);
  /** Opens «Kërkesat e mia» with one request brought into view and focused. */
  function openRequestRow(reference: string) {
    setRequestsFocus({ kind: "row", reference });
    openModule("requests");
  }
  /** Opens «Kërkesat e mia» at the list of sent requests, which sits below the request buttons on a phone. */
  function openRequestList() {
    setRequestsFocus({ kind: "list" });
    openModule("requests");
  }
  // Spent once shown: the requests opened later from the menu start at the top.
  const requestsFocused = useCallback(() => setRequestsFocus(null), []);
  /** Opens the item a notice is about: the event, the ballot, the idea with its reply or the request. */
  function openTarget(target: NoticeTarget) {
    if (target.type === "event") openEvent(target.id);
    else if (target.type === "poll") openPoll(target.id);
    else if (target.type === "idea") openIdea(target.id);
    else if (target.type === "privacy_request") {
      // The notice names the request; the list shows it by its reference.
      const request = data.privacyRequests.find((item) => item.id === target.id);
      if (request) openRequestRow(request.reference_number);
      else openModule("requests");
    }
  }

  // Events published since the last visit are marked "E re". The visit ends when the member leaves the events
  // or the page, so the marks stay while they look. Storage is read in effects only, after the account is known.
  const accountId = profileReady ? (data.account?.id ?? "") : "";
  useEffect(() => {
    if (!accountId) return;
    const timer = window.setTimeout(() => {
      const stored = readEventsSeenAt(accountId);
      // Without storage nothing is marked; on the first visit in this browser, nothing is new yet.
      if (stored === null) return;
      const at = stored ?? Date.now();
      if (stored === undefined) writeEventsSeenAt(accountId, at);
      setEventsSeen({ accountId, at });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [accountId]);
  const shownModule = useRef(active);
  useEffect(() => {
    const left = shownModule.current === "events" && active !== "events";
    shownModule.current = active;
    if (!left || !accountId) return;
    const at = Date.now();
    if (!writeEventsSeenAt(accountId, at)) return;
    const timer = window.setTimeout(() => setEventsSeen({ accountId, at }), 0);
    return () => window.clearTimeout(timer);
  }, [active, accountId]);
  useEffect(() => {
    if (active !== "events" || !accountId) return;
    const leave = () => void writeEventsSeenAt(accountId, Date.now());
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  }, [active, accountId]);
  const eventsSeenAt = eventsSeen && eventsSeen.accountId === accountId ? eventsSeen.at : null;

  function retryLoad() {
    setLoading(true);
    setLoadError(null);
    void load().catch(() => undefined);
  }
  /** Stores a registration and answers with the state the server keeps: going, waitlist or cancelled. */
  async function changeRsvp(eventId: string, status: "going" | "cancelled") {
    const result = await postDemo({ action: "rsvp", eventId, status });
    const saved = typeof result.status === "string" ? result.status : status;
    setData((current) => ({
      ...current,
      rsvps: [
        ...current.rsvps.filter((item) => item.event_id !== eventId),
        { event_id: eventId, status: saved },
      ],
    }));
    void load({ quiet: true }).catch(() => undefined);
    return saved;
  }
  async function createPrivacyRequest(
    type: PrivacyRequestType,
    details: string,
  ): Promise<SavedPrivacyRequest> {
    const result = await postDemo({ action: "create_privacy_request", requestType: type, details });
    if (typeof result.reference !== "string")
      throw new PortalError("Mungon konfirmimi i kërkesës. Kontrollo listën para se të provosh sërish.");
    void load({ quiet: true }).catch(() => undefined);
    return {
      reference: result.reference,
      existing: result.existing === true,
      dueAt: typeof result.dueAt === "number" ? result.dueAt : null,
    };
  }
  /**
   * Sends the answer to the administration's request for information. It joins
   * the application's history and the application goes back to its reviewer at
   * once on screen, before the quiet read confirms it.
   */
  async function answerInformationRequest(details: string) {
    const result = await postDemo({ action: "answer_information_request", details });
    const status = typeof result.status === "string" ? result.status : "under_local_review";
    // The data API records the same words again for a later request; should an answer ever come back as already
    // given while the application still waits, the form says so instead of claiming the answer was sent.
    const waiting = status === "additional_information_requested";
    if (!waiting)
      setData((current) =>
        current.account
          ? { ...current, account: { ...current.account, status, updated_at: Date.now() } }
          : current,
      );
    void load({ quiet: true }).catch(() => undefined);
    return { existing: result.existing === true, waiting };
  }
  async function savePreferences(channels: ChannelPreferences) {
    // An answer with existing: true means these channels were stored already: a success too.
    await postDemo({ action: "update_preferences", channels });
    await load({ quiet: true }).catch(() => undefined);
  }
  /**
   * Opens the request form in «Kërkesat e mia», from that module or from another one; leaving it unsent goes
   * back to where it was opened.
   */
  function openRequest(type: PrivacyRequestType, details = "", from: RequestOrigin = "requests") {
    const draft: RequestDraft = { type, details, template: details, from };
    setRequestsFocus(null);
    setRequestDraft(draft);
    writeDraft(REQUEST_DRAFT, session.email, draft);
    openModule("requests");
  }
  /** Keeps the text being written, so it is there after another module or a new sign-in. */
  function changeRequest(details: string) {
    if (!requestDraft) return;
    const draft = { ...requestDraft, details };
    setRequestDraft(draft);
    writeDraft(REQUEST_DRAFT, session.email, draft);
  }
  function closeRequest(focus: RequestsFocus) {
    setRequestsFocus(focus);
    setRequestDraft(null);
    clearDraft(REQUEST_DRAFT, session.email);
  }
  /**
   * Leaves the form unsent: back to the button that opened it in «Kërkesat e mia», or back to the module it
   * was opened from, which then opens at its top as from the menu.
   */
  function leaveRequest(draft: RequestDraft) {
    const from = draft.from ?? "requests";
    if (from === "requests") closeRequest({ kind: "action", type: draft.type });
    else {
      closeRequest(null);
      openModule(from);
    }
  }
  async function markNotificationsRead(id?: string): Promise<MarkReadResult> {
    const flipped = data.notifications
      .filter((item) => !item.read_at && (!id || item.id === id))
      .map((item) => item.id);
    const readAt = Date.now();
    const withReadAt = (value: number | null) => (current: PortalData) => ({
      ...current,
      notifications: current.notifications.map((item) =>
        flipped.includes(item.id) ? { ...item, read_at: value } : item,
      ),
    });
    // Shown as read at once; put back if the server refuses.
    setData(withReadAt(readAt));
    try {
      const result = await postDemo({ action: "mark_notifications_read", notificationId: id || undefined });
      void load({ quiet: true }).catch(() => undefined);
      return { ok: true, updated: Number(result.updated ?? flipped.length) };
    } catch (error) {
      setData(withReadAt(null));
      return { ok: false, ...problemOf(error, "Njoftimet nuk u shënuan si të lexuara. Provo përsëri.") };
    }
  }
  /** Sends an action, then shows the stored state. A failed refresh is not a failed action. */
  async function send(body: Record<string, unknown>) {
    const result = await postDemo(body);
    await load({ quiet: true }).catch(() => undefined);
    return result;
  }
  async function submitIdea(body: Record<string, unknown>) {
    await send({ action: "submit_suggestion", ...body });
  }
  /** Stores an interest or its withdrawal and shows the state the server keeps at once. */
  async function changeInterest(opportunityId: string, withdraw: boolean) {
    const result = await postDemo({
      action: "volunteer_interest",
      opportunityId,
      ...(withdraw ? { withdraw: true } : {}),
    });
    const status = typeof result.status === "string" ? result.status : withdraw ? "withdrawn" : "interested";
    setData((current) => ({
      ...current,
      volunteerInterests: [
        ...current.volunteerInterests.filter((item) => item.opportunity_id !== opportunityId),
        { opportunity_id: opportunityId, status },
      ],
    }));
    void load({ quiet: true }).catch(() => undefined);
  }
  async function simulateContribution(amount: number, cadence: "one_time" | "monthly") {
    const result = await send({ action: "simulate_contribution", amount, cadence });
    return { id: String(result.id ?? ""), reference: String(result.reference ?? "") };
  }
  async function voteStored(pollId: string, receipt: string | null) {
    setVoting((current) =>
      current
        ? {
            ...current,
            polls: current.polls.map((item) =>
              item.id === pollId ? { ...item, has_voted: 1, receipt: receipt ?? item.receipt } : item,
            ),
          }
        : current,
    );
    await load({ quiet: true }).catch(() => undefined);
  }
  const unread = data.notifications.filter((item) => !item.read_at).length;
  const openPolls = (voting?.polls ?? []).filter((poll) => poll.status === "open" && !poll.has_voted).length;
  const newEvents =
    eventsSeenAt === null
      ? 0
      : data.events.filter(
          (event) => typeof event.published_at === "number" && event.published_at > eventsSeenAt,
        ).length;
  // Counts are shown only next to an account that was read: after a failed
  // read they would describe an account the portal could not confirm.
  const nav = baseNav.map((item) =>
    !profileReady
      ? item
      : item.id === "notifications"
        ? { ...item, count: unread || undefined }
        : item.id === "voting"
          ? { ...item, count: openPolls || undefined }
          : item.id === "events"
            ? { ...item, count: newEvents || undefined }
            : item,
  );

  // The palette also finds the member's own meetings, the votes waiting for them and their requests, in what the
  // portal has read, and opens each where it lives. Built once the account is read, so loading needs none of it.
  const paletteItems = profileReady
    ? portalCommands(
        {
          events: data.events,
          rsvps: data.rsvps,
          polls: data.hasActiveMembership ? (voting?.polls ?? []) : [],
          requests: data.privacyRequests,
          now,
        },
        { openEvent, openPoll, openRequest: openRequestRow },
      )
    : undefined;

  const profileName = !profileReady
    ? loading
      ? "Duke ngarkuar…"
      : "Profili nuk u ngarkua"
    : data.account
      ? `${data.account.first_name} ${data.account.last_name}`
      : session.displayName;
  const profileInitials = !profileReady ? "…" : initialsOf(profileName);
  const profileRole = !profileReady
    ? loading
      ? "Statusi po verifikohet"
      : "Statusi nuk u lexua"
    : isActiveStatus(data.account?.status)
      ? "Anëtar testues · aktiv"
      : data.account
        ? `Aplikim · ${applicationState(data.account.status).label.toLocaleLowerCase("sq")}`
        : activationPending
          ? "Aktivizim · në verifikim"
          : "Pa aplikim";

  // Why the member-only modules are closed for this account, and the way out.
  const accountStatus = data.account?.status;
  const lockReason = activationPending
    ? `Kërkesa jote për aktivizim ${data.activation?.reference_number ?? ""} po verifikohet nga një person i administratës. Sapo të miratohet, kjo hapësirë hapet vetë dhe merr njoftim në portal.`
    : !data.account
      ? "Kjo llogari nuk ka ende një aplikim për anëtarësim. Plotëso aplikimin; pasi ta aprovojë një person i administratës, kjo hapësirë hapet vetë."
      : isPendingStatus(accountStatus)
        ? `Aplikimi yt ${data.account.reference_number} është në shqyrtim nga një person i administratës. Sapo të aprovohet, kjo hapësirë hapet vetë dhe merr njoftim në portal.`
        : accountStatus === "suspended"
          ? "Anëtarësia jote është e pezulluar, prandaj kjo hapësirë është e mbyllur. Arsyen e gjen te përmbledhja."
          : accountStatus === "declined"
            ? "Aplikimi yt nuk u aprovua, prandaj kjo hapësirë mbetet e mbyllur. Arsyen e gjen te përmbledhja."
            : "Anëtarësia jote nuk është aktive, prandaj kjo hapësirë është e mbyllur.";
  const lockAction = activationPending ? (
    <Link className="button" href="/aktivizo">
      Shiko kërkesën për aktivizim
    </Link>
  ) : !data.account ? (
    <Link className="button" href="/apliko">
      Fillo aplikimin
    </Link>
  ) : (
    <button className="button" type="button" onClick={() => openModule("dashboard")}>
      Shiko statusin e aplikimit
    </button>
  );

  return (
    <ProductShell
      variant="member"
      active={active}
      onChange={setActive}
      nav={nav}
      title={title}
      subtitle={subtitle}
      logoutHref={logoutHref}
      notificationCount={unread}
      commands={paletteItems}
      profile={{ initials: profileInitials, name: profileName, role: profileRole }}
    >
      {loading ? (
        <div className="pt-state pt-state-loading" role="status">
          <span className="pt-spinner" aria-hidden="true" />
          <div>
            <strong>Duke ngarkuar portalin tënd…</strong>
            <p>Po lexojmë statusin, njoftimet dhe preferencat e tua.</p>
          </div>
        </div>
      ) : loadError ? (
        <div className="pt-state pt-state-failed" role="alert">
          <span className="pt-state-mark" aria-hidden="true">
            !
          </span>
          <div>
            <strong>Portali nuk u ngarkua.</strong>
            <p>{loadError.message}</p>
            {loadError.signedOut ? (
              <SignInAgain returnTo={`/portal#${active}`} />
            ) : (
              <button className="pt-btn" type="button" onClick={retryLoad}>
                Provo përsëri
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="pt-portal">
          {data.contentLanguage?.fallback && (
            <div className="pt-note pt-portal-language" role="status">
              Përmbajtja nuk është ende e disponueshme në {languageName(data.contentLanguage.requested)}. Po
              shfaqet versioni në shqip; nuk përkthehet automatikisht.
            </div>
          )}
          {active === "dashboard" && (
            <Home
              data={data}
              voting={voting}
              session={session}
              onNavigate={openModule}
              onOpenEvent={openEvent}
              onOpenCalendar={openCalendar}
              onOpenPoll={openPoll}
              onRsvp={changeRsvp}
              eventsSeenAt={eventsSeenAt}
              onRequest={(type, details) => openRequest(type, details, "dashboard")}
              onOpenRequest={openRequestRow}
              onOpenRequests={openRequestList}
              onOpenIdea={openIdea}
              votingError={votingError}
              onRetryVoting={() => reloadVoting()}
              onAnswer={answerInformationRequest}
              onReload={() => load({ quiet: true })}
              focusCard={cardFocus}
              onCardFocused={cardFocused}
            />
          )}
          {active === "events" && (
            <MemberEvents
              items={data.events}
              rsvps={data.rsvps}
              onStatus={changeRsvp}
              onNavigate={openModule}
              focus={eventFocus}
              onFocused={eventFocused}
              viewRequest={eventsView}
              onViewShown={eventsViewShown}
              seenAt={eventsSeenAt}
              cancelledEvents={data.cancelledEvents}
              pastEvents={data.pastEvents}
            />
          )}
          {active === "notifications" && (
            <Notifications
              items={data.notifications}
              member={data.hasActiveMembership}
              onMarkRead={markNotificationsRead}
              onNavigate={openModule}
              onOpenCard={openCard}
              onOpenTarget={openTarget}
              activationRefused={!data.hasActiveMembership && data.activation?.status === "rejected"}
            />
          )}
          {active === "ideas" &&
            (data.hasActiveMembership ? (
              <Ideas
                items={data.suggestions}
                owner={session.email}
                onSubmit={submitIdea}
                focus={ideaFocus}
                onFocused={ideaFocused}
              />
            ) : (
              <Gate
                title="Idetë dhe propozimet"
                art="ideja"
                purpose="Këtu anëtarët i dërgojnë ekipit propozime dhe ndjekin përgjigjen për secilin."
                reason={lockReason}
                action={lockAction}
              />
            ))}
          {active === "voting" &&
            (data.hasActiveMembership ? (
              <Voting
                data={voting}
                error={votingError}
                onReload={reloadVoting}
                onVoted={voteStored}
                focus={pollFocus}
                onFocused={pollFocused}
                onNavigate={openModule}
                onOpenCalendar={openCalendar}
                accountId={data.account?.id}
              />
            ) : (
              <Gate
                title="Votimet dhe konsultimet"
                art="votimi"
                purpose="Këtu anëtarët votojnë në konsultimet e Qendrës së tyre dhe shohin rezultatet kur publikohen."
                reason={lockReason}
                action={lockAction}
              />
            ))}
          {active === "volunteer" &&
            (data.hasActiveMembership ? (
              <Volunteer
                interests={data.volunteerInterests}
                onInterest={(opportunityId) => changeInterest(opportunityId, false)}
                onWithdraw={(opportunityId) => changeInterest(opportunityId, true)}
                onNavigate={openModule}
              />
            ) : (
              <Gate
                title="Vullnetarizmi"
                art="vullnetaret"
                purpose="Këtu anëtarët shprehin interes për mundësitë shembull të vullnetarizmit."
                reason={lockReason}
                action={lockAction}
              />
            ))}
          {active === "contributions" && (
            <Contributions
              records={data.contributions}
              annualTotalCents={data.annualContributionTotalCents}
              annualPledgeCents={data.annualPledgeCents}
              onSimulate={simulateContribution}
            />
          )}
          {active === "requests" &&
            (requestDraft ? (
              <PrivacyRequestComposer
                key={requestDraft.type}
                type={requestDraft.type}
                initialDetails={requestDraft.details}
                template={requestDraft.template}
                sent={requestDraft.sent}
                backLabel={originLabels[requestDraft.from ?? "requests"]}
                onSent={(sent) => {
                  setRequestDraft({ ...requestDraft, sent });
                  clearDraft(REQUEST_DRAFT, session.email);
                }}
                onChange={changeRequest}
                onBack={() => leaveRequest(requestDraft)}
                onDone={(reference) => closeRequest({ kind: "requests", reference })}
                onSave={createPrivacyRequest}
              />
            ) : (
              <Requests
                account={data.account}
                requests={data.privacyRequests}
                notes={data.privacyNotes}
                activation={data.activation}
                focus={requestsFocus}
                onFocused={requestsFocused}
                onRequest={(type) => openRequest(type)}
              />
            ))}
          {active === "privacy" && (
            <Profile
              account={data.account}
              session={session}
              preferences={data.preferences}
              onSavePreferences={savePreferences}
              onRequest={(type, details) => openRequest(type, details, "privacy")}
              onOpenRequests={() => openModule("requests")}
            />
          )}
        </div>
      )}
    </ProductShell>
  );
}
