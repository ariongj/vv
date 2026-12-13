"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SafeLink as Link } from "../components/SafeLink";
import { ProductShell, ShellNavItem } from "../components/ProductShell";
import { SignInAgain } from "../components/SessionExpired";
import { useModuleNavigation } from "../components/useModuleNavigation";
import { MemberEvents } from "./MemberEvents";
import {
  PrivacyRequestComposer,
  PrivacyRequestType,
  SavedPrivacyRequest,
  SentPrivacyRequest,
} from "./PrivacyRequestComposer";
import { Home } from "./Home";
import { Profile, ProfileFocus } from "./Profile";
import {
  accountStatusLine,
  activationInView,
  ChannelPreferences,
  emptyPortalData,
  initialsOf,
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
import { MarkReadResult, Notifications } from "./Notifications";
import { Gate } from "./ui";
import { Volunteer } from "./Volunteer";
import { Voting } from "./Voting";

const baseNav: ShellNavItem[] = [
  { id: "dashboard", label: "Përmbledhja", short: "Kreu" },
  { id: "events", label: "Ngjarjet", short: "Ngjarje" },
  { id: "notifications", label: "Njoftimet", short: "Njoftime" },
  { id: "ideas", label: "Ide dhe propozime", short: "Ide" },
  { id: "voting", label: "Votime dhe konsultime", short: "Voto" },
  { id: "volunteer", label: "Vullnetarizmi", short: "Vullnetar" },
  { id: "contributions", label: "Kontributet", short: "Kontribute" },
  { id: "privacy", label: "Profili dhe privatësia", short: "Privatësia" },
];
const moduleIds = baseNav.map((item) => item.id);
const titles: Record<string, [string, string]> = {
  dashboard: ["Portali yt", "Aplikimi yt, njoftimet dhe takimet e ardhshme."],
  events: ["Ngjarjet", "Shiko takimet e ardhshme dhe regjistrimet e tua."],
  notifications: ["Njoftimet", "Njoftimet e ekipit dhe përgjigjet për kërkesat e tua."],
  ideas: ["Ide dhe propozime", "Paraqit një propozim dhe ndiq përgjigjen e ekipit."],
  voting: [
    "Votime dhe konsultime",
    "Shiko konsultimet ku ke të drejtë pjesëmarrjeje dhe statusin e votës tënde.",
  ],
  volunteer: ["Vullnetarizmi", "Shpreh interes për një aktivitet; orarin e cakton koordinatori me ty."],
  contributions: ["Kontributet", "Histori e kontributeve vullnetare, pa ndryshim të të drejtave."],
  privacy: ["Profili dhe privatësia", "Përditëso preferencat dhe ndiq kërkesat për të dhënat e tua."],
};

/** The privacy request being written: its type, the text so far and the sentence it started from. */
type RequestDraft = {
  type: PrivacyRequestType;
  details: string;
  template: string;
  /** Set once the request is stored: the module then shows its confirmation. */
  sent?: SentPrivacyRequest | null;
};
const REQUEST_DRAFT = "privacy-request";
const requestTypes: PrivacyRequestType[] = ["export", "correction", "withdrawal", "contact"];
const isRequestDraft = (value: unknown): value is RequestDraft => {
  const draft = value as Partial<RequestDraft> | null;
  return (
    requestTypes.includes(draft?.type as PrivacyRequestType) &&
    typeof draft?.details === "string" &&
    typeof draft.template === "string"
  );
};

const languageName = (code: string) =>
  ({ sr: "serbisht", en: "anglisht", sq: "shqip" })[code.toLowerCase()] ?? "gjuhën e zgjedhur";

/** Data older than this is read again when the person comes back to the tab. */
const STALE_AFTER_MS = 60_000;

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
  const [profileFocus, setProfileFocus] = useState<ProfileFocus>(null);
  const [eventFocus, setEventFocus] = useState<{ id: string } | null>(null);
  const [cardFocus, setCardFocus] = useState<{ card: true } | null>(null);
  const loadedAt = useRef(0);
  const [configuredTitle, configuredSubtitle] = titles[active] ?? titles.dashboard;
  const profileReady = !loading && !loadError;
  // An activation request waiting for its decision, or one refused, speaks in place of an application.
  const activation = activationInView(data);
  const subtitle =
    active !== "dashboard"
      ? configuredSubtitle
      : !profileReady
        ? "Statusi, njoftimet dhe takimet e tua."
        : data.hasActiveMembership
          ? "Ajo që pret veprim nga ti, takimet e ardhshme dhe materialet e ekipit."
          : activation?.status === "human_review"
            ? "Kërkesa jote për lidhjen e anëtarësisë dhe ajo që mund të bësh ndërkohë."
            : activation
              ? "Vendimi për kërkesën tënde dhe rrugët që mbeten të hapura."
              : data.account
                ? "Ecuria e aplikimit tënd dhe ajo që mund të bësh ndërkohë."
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
    return { reference: result.reference, existing: result.existing === true };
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
  /** Opens the privacy request form, from this module or from another one. */
  function openRequest(type: PrivacyRequestType, details = "") {
    const draft = { type, details, template: details };
    setProfileFocus(null);
    setRequestDraft(draft);
    writeDraft(REQUEST_DRAFT, session.email, draft);
    openModule("privacy");
  }
  /** Keeps the text being written, so it is there after another module or a new sign-in. */
  function changeRequest(details: string) {
    if (!requestDraft) return;
    const draft = { ...requestDraft, details };
    setRequestDraft(draft);
    writeDraft(REQUEST_DRAFT, session.email, draft);
  }
  function closeRequest(focus: ProfileFocus) {
    setProfileFocus(focus);
    setRequestDraft(null);
    clearDraft(REQUEST_DRAFT, session.email);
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
  // Counts are shown only next to an account that was read: after a failed
  // read they would describe an account the portal could not confirm.
  const nav = baseNav.map((item) =>
    !profileReady
      ? item
      : item.id === "notifications"
        ? { ...item, count: unread || undefined }
        : item.id === "voting"
          ? { ...item, count: openPolls || undefined }
          : item,
  );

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
    : accountStatusLine(data);

  // Why the member-only modules are closed for this account, and the way out.
  const accountStatus = data.account?.status;
  const lockReason =
    activation?.status === "human_review"
      ? `Kërkesa jote për lidhjen e anëtarësisë ${activation.member_number} është në verifikim nga një person i autorizuar. Sapo të miratohet, kjo hapësirë hapet vetë dhe merr njoftim në portal.`
      : activation
        ? "Kërkesa jote për lidhjen e anëtarësisë nuk u miratua, prandaj kjo hapësirë mbetet e mbyllur. Vendimin dhe rrugët që mbeten të hapura i gjen te përmbledhja."
        : !data.account
          ? "Kjo llogari nuk ka ende një aplikim për anëtarësim. Plotëso aplikimin; pasi ta aprovojë një person i administratës, kjo hapësirë hapet vetë."
          : isPendingStatus(accountStatus)
            ? `Aplikimi yt ${data.account.reference_number} është në shqyrtim nga një person i administratës. Sapo të aprovohet, kjo hapësirë hapet vetë dhe merr njoftim në portal.`
            : accountStatus === "suspended"
              ? "Anëtarësia jote është e pezulluar, prandaj kjo hapësirë është e mbyllur. Arsyen e gjen te përmbledhja."
              : accountStatus === "declined"
                ? "Aplikimi yt nuk u aprovua, prandaj kjo hapësirë mbetet e mbyllur. Arsyen e gjen te përmbledhja."
                : "Anëtarësia jote nuk është aktive, prandaj kjo hapësirë është e mbyllur.";
  const lockAction = activation ? (
    <button className="button" type="button" onClick={() => openModule("dashboard")}>
      Shiko statusin e kërkesës
    </button>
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
              onRequest={openRequest}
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
            />
          )}
          {active === "notifications" && (
            <Notifications
              items={data.notifications}
              member={data.hasActiveMembership}
              onMarkRead={markNotificationsRead}
              onNavigate={openModule}
              onOpenCard={openCard}
            />
          )}
          {active === "ideas" &&
            (data.hasActiveMembership ? (
              <Ideas items={data.suggestions} owner={session.email} onSubmit={submitIdea} />
            ) : (
              <Gate
                title="Idetë dhe propozimet"
                purpose="Këtu anëtarët i dërgojnë ekipit propozime dhe ndjekin përgjigjen për secilin."
                reason={lockReason}
                action={lockAction}
              />
            ))}
          {active === "voting" &&
            (data.hasActiveMembership ? (
              <Voting data={voting} error={votingError} onReload={reloadVoting} onVoted={voteStored} />
            ) : (
              <Gate
                title="Votimet dhe konsultimet"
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
                purpose="Këtu anëtarët shprehin interes për aktivitetet vullnetare të Qendrës së tyre."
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
          {active === "privacy" &&
            (requestDraft ? (
              <PrivacyRequestComposer
                key={requestDraft.type}
                type={requestDraft.type}
                initialDetails={requestDraft.details}
                template={requestDraft.template}
                sent={requestDraft.sent}
                onSent={(sent) => {
                  setRequestDraft({ ...requestDraft, sent });
                  clearDraft(REQUEST_DRAFT, session.email);
                }}
                onChange={changeRequest}
                onBack={() => closeRequest({ kind: "action", type: requestDraft.type })}
                onDone={(reference) => closeRequest({ kind: "requests", reference })}
                onSave={createPrivacyRequest}
              />
            ) : (
              <Profile
                account={data.account}
                activation={activation}
                session={session}
                preferences={data.preferences}
                requests={data.privacyRequests}
                focus={profileFocus}
                onSavePreferences={savePreferences}
                onRequest={openRequest}
              />
            ))}
        </div>
      )}
    </ProductShell>
  );
}
