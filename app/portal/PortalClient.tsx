"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SafeLink as Link } from "../components/SafeLink";
import { ProductShell, ShellNavItem } from "../components/ProductShell";
import { organizationUnit } from "@/lib/organization";
import { useModuleNavigation } from "../components/useModuleNavigation";
import { MemberEvents, RsvpResult } from "./MemberEvents";
import { PrivacyRequestComposer } from "./PrivacyRequestComposer";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  applicationState,
  ApplicationHistory,
  ChannelPreferences,
  emptyPortalData,
  errorText,
  initialsOf,
  isActiveStatus,
  isPendingStatus,
  MemberAccount,
  MemberEvent,
  noChannels,
  PortalData,
  PortalError,
  postDemo,
  PrivacyRequest,
  PublishedContent,
  readDemo,
  VotingData,
} from "./portal-data";
import { Contributions } from "./Contributions";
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
  events: ["Ngjarjet", "Shiko kalendarin dhe regjistrimet e tua në takime."],
  notifications: ["Njoftimet", "Njoftimet e ekipit dhe përgjigjet për kërkesat e tua."],
  ideas: ["Ide dhe propozime", "Paraqit një propozim dhe ndiq përgjigjen e ekipit."],
  voting: [
    "Votime dhe konsultime",
    "Shiko konsultimet ku ke të drejtë pjesëmarrjeje dhe statusin e votës tënde.",
  ],
  volunteer: ["Mundësi vullnetare", "Zgjidh aktivitetin, vendin dhe kohën."],
  contributions: ["Kontributet", "Histori e kontributeve vullnetare, pa ndryshim të të drejtave."],
  privacy: ["Profili dhe privatësia", "Përditëso preferencat dhe ndiq kërkesat për të dhënat e tua."],
};

const languageName = (code: string) =>
  ({ sr: "serbisht", en: "anglisht", sq: "shqip" })[code.toLowerCase()] ?? "gjuhën e zgjedhur";

type Notice = { id: number; message: string; type: "success" | "error" };
/** Data older than this is read again when the person comes back to the tab. */
const STALE_AFTER_MS = 60_000;
const SUCCESS_NOTICE_MS = 7000;

export function MemberPortal({
  session,
  logoutHref,
}: {
  session: { displayName: string; email: string };
  logoutHref: string;
}) {
  const [active, setActive] = useModuleNavigation(moduleIds);
  const [data, setData] = useState<PortalData>(emptyPortalData);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<PortalError | null>(null);
  const [voting, setVoting] = useState<VotingData | null>(null);
  const [votingError, setVotingError] = useState<PortalError | null>(null);
  const [busy, setBusy] = useState("");
  const [privacyType, setPrivacyType] = useState("");
  const [channels, setChannels] = useState<ChannelPreferences>(noChannels);
  const noticeTimer = useRef(0);
  const noticeCount = useRef(0);
  const loadedAt = useRef(0);
  const [configuredTitle, subtitle] = titles[active] ?? titles.dashboard;
  const profileReady = !loading && !loadError;
  const title = !profileReady
    ? "Portali yt"
    : active === "dashboard"
      ? `Mirë se erdhe, ${(data.account?.first_name || session.displayName).split(" ")[0]}.`
      : configuredTitle;

  /**
   * Reads everything the portal shows. Member data decides whether the portal
   * can be used at all; the voting list fails on its own, inside its module.
   * A quiet read keeps what is on screen when it fails.
   */
  const load = useCallback(async (options?: { quiet?: boolean }) => {
    const [memberResult, votingResult] = await Promise.allSettled([
      readDemo<PortalData>("member"),
      readDemo<VotingData>("voting"),
    ]);
    if (votingResult.status === "fulfilled") {
      setVoting({
        polls: votingResult.value.polls ?? [],
        pollOptions: votingResult.value.pollOptions ?? [],
        pollVotes: votingResult.value.pollVotes ?? [],
      });
      setVotingError(null);
    } else if (!options?.quiet) {
      setVotingError(
        votingResult.reason instanceof PortalError
          ? votingResult.reason
          : new PortalError("Votimet nuk u ngarkuan. Provo përsëri."),
      );
    }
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
    setChannels(next.preferences?.channels ?? noChannels);
    setLoadError(null);
    setLoading(false);
    loadedAt.current = Date.now();
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load().catch(() => undefined), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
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
  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  /** A confirmation leaves by itself; a failure stays until it is closed or replaced. */
  function flash(message: string, type: "success" | "error" = "success") {
    window.clearTimeout(noticeTimer.current);
    noticeCount.current += 1;
    setNotice({ id: noticeCount.current, message, type });
    if (type === "success") noticeTimer.current = window.setTimeout(() => setNotice(null), SUCCESS_NOTICE_MS);
  }
  function retryLoad() {
    setLoading(true);
    setLoadError(null);
    void load().catch(() => undefined);
  }
  async function act(key: string, body: Record<string, unknown>, success: string) {
    if (busy) return false;
    setBusy(key);
    try {
      await postDemo(body);
      try {
        await load({ quiet: true });
        flash(success);
      } catch {
        flash(`${success} Pamja nuk u rifreskua vetë; rifresko faqen për të parë gjendjen e re.`);
      }
      return true;
    } catch (error) {
      flash(errorText(error, "Veprimi nuk u krye. Provo përsëri."), "error");
      return false;
    } finally {
      setBusy("");
    }
  }
  async function changeRsvp(id: string, status: string): Promise<RsvpResult> {
    try {
      const result = await postDemo({ action: "rsvp", eventId: id, status });
      const saved = String(result.status);
      setData((current) => ({
        ...current,
        rsvps: [...current.rsvps.filter((item) => item.event_id !== id), { event_id: id, status: saved }],
      }));
      const message =
        saved === "waitlist"
          ? "Vendet janë plotësuar. Je në listën e pritjes dhe njoftohesh në portal nëse lirohet një vend."
          : saved === "cancelled"
            ? "Regjistrimi u anulua. Vendi yt u lirua."
            : "Pjesëmarrja jote u konfirmua.";
      void load({ quiet: true }).catch(() => undefined);
      return { ok: true, status: saved, message };
    } catch (error) {
      return { ok: false, message: errorText(error, "Regjistrimi nuk u ruajt. Provo përsëri.") };
    }
  }
  async function createPrivacyRequest(details: string) {
    const result = await postDemo({ action: "create_privacy_request", requestType: privacyType, details });
    if (typeof result.reference !== "string")
      throw new PortalError("Mungon konfirmimi i kërkesës. Kontrollo listën para se të provosh sërish.");
    void load({ quiet: true }).catch(() => undefined);
    return result.reference;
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
      return {
        ok: false,
        message: errorText(error, "Njoftimet nuk u shënuan si të lexuara. Provo përsëri."),
      };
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
  async function registerInterest(opportunityId: string) {
    await send({ action: "volunteer_interest", opportunityId });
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
  const nav = baseNav.map((item) =>
    item.id === "notifications"
      ? { ...item, count: unread || undefined }
      : item.id === "voting"
        ? { ...item, count: openPolls || undefined }
        : item,
  );
  const eventStatus = Object.fromEntries(data.rsvps.map((item) => [item.event_id, item.status]));

  const profileName = !profileReady
    ? loading
      ? "Duke ngarkuar…"
      : "Profili nuk u ngarkua"
    : data.account
      ? `${data.account.first_name} ${data.account.last_name}`
      : session.displayName;
  const profileInitials = !profileReady ? "…" : initialsOf(profileName);
  const profileRole = !profileReady
    ? "Statusi po verifikohet"
    : isActiveStatus(data.account?.status)
      ? "Anëtar testues · aktiv"
      : data.account
        ? `Aplikim · ${applicationState(data.account.status).label.toLocaleLowerCase("sq")}`
        : "Pa aplikim";

  // Why the member-only modules are closed for this account, and the way out.
  const accountStatus = data.account?.status;
  const lockReason = !data.account
    ? "Kjo llogari nuk ka ende një aplikim për anëtarësim. Plotëso aplikimin; pasi ta aprovojë një person i administratës, kjo hapësirë hapet vetë."
    : isPendingStatus(accountStatus)
      ? `Aplikimi yt ${data.account.reference_number} është në shqyrtim nga një person i administratës. Sapo të aprovohet, kjo hapësirë hapet vetë dhe merr njoftim në portal.`
      : accountStatus === "suspended"
        ? "Anëtarësia jote është e pezulluar, prandaj kjo hapësirë është e mbyllur. Arsyen e gjen te përmbledhja."
        : accountStatus === "declined"
          ? "Aplikimi yt nuk u aprovua, prandaj kjo hapësirë mbetet e mbyllur. Arsyen e gjen te përmbledhja."
          : "Anëtarësia jote nuk është aktive, prandaj kjo hapësirë është e mbyllur.";
  const lockAction = !data.account ? (
    <Link className="button" href="/apliko">
      Fillo aplikimin
    </Link>
  ) : (
    <button className="button" type="button" onClick={() => setActive("dashboard")}>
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
      {/* Both regions exist from the start, so what appears in them is announced. */}
      <div className="pt-notices" role="status" aria-live="polite">
        {notice?.type === "success" && (
          <div className="pt-toast" key={notice.id}>
            <span aria-hidden="true">✓</span>
            <p>{notice.message}</p>
            <button type="button" aria-label="Mbyll njoftimin" onClick={() => setNotice(null)}>
              ×
            </button>
          </div>
        )}
      </div>
      <div className="pt-notices" role="alert">
        {notice?.type === "error" && (
          <div className="pt-toast pt-toast-error" key={notice.id}>
            <span aria-hidden="true">!</span>
            <p>{notice.message}</p>
            <button type="button" aria-label="Mbyll njoftimin" onClick={() => setNotice(null)}>
              ×
            </button>
          </div>
        )}
      </div>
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
              <a className="pt-btn" href="/login?return_to=/portal">
                Kyçu përsëri
              </a>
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
            <>
              <MemberAffiliation account={data.account} />
              <Dashboard
                onNavigate={setActive}
                unread={unread}
                ideas={data.suggestions.length}
                openPolls={openPolls}
                account={data.account}
                history={data.applicationHistory}
                session={session}
                content={data.content}
                events={data.events}
              />
            </>
          )}
          {active === "events" && (
            <MemberEvents items={data.events} eventStatus={eventStatus} onStatus={changeRsvp} />
          )}
          {active === "notifications" && (
            <Notifications
              items={data.notifications}
              onMarkRead={markNotificationsRead}
              onNavigate={setActive}
            />
          )}
          {active === "ideas" &&
            (data.hasActiveMembership ? (
              <Ideas items={data.suggestions} onSubmit={submitIdea} />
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
              <Voting data={voting} error={votingError} onReload={() => load()} onVoted={voteStored} />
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
                onInterest={registerInterest}
                onNavigate={setActive}
              />
            ) : (
              <Gate
                title="Mundësitë vullnetare"
                purpose="Këtu anëtarët shprehin interes për aktivitetet vullnetare të Qendrës së tyre."
                reason={lockReason}
                action={lockAction}
              />
            ))}
          {active === "contributions" && (
            <Contributions
              records={data.contributions}
              annualTotalCents={data.annualContributionTotalCents}
              onSimulate={simulateContribution}
            />
          )}
          {active === "privacy" &&
            (privacyType ? (
              <PrivacyRequestComposer
                key={privacyType}
                type={privacyType}
                onBack={() => setPrivacyType("")}
                onSave={createPrivacyRequest}
              />
            ) : (
              <Privacy
                channels={channels}
                setChannels={setChannels}
                requests={data.privacyRequests}
                busy={busy}
                onSave={() =>
                  act(
                    "preferences",
                    { action: "update_preferences", channels },
                    "Preferencat u ruajtën dhe u audituan.",
                  )
                }
                onRequest={setPrivacyType}
              />
            ))}
        </div>
      )}
    </ProductShell>
  );
}

function MemberAffiliation({ account }: { account: MemberAccount | null }) {
  if (!account?.assigned_center_id) return null;
  return (
    <section className="member-affiliation">
      <div>
        <span>VENDOSJA JOTE ORGANIZATIVE</span>
        <h2>{organizationUnit(account.assigned_center_id)?.name ?? account.municipality}</h2>
        <p>
          {account.assigned_point_id
            ? organizationUnit(account.assigned_point_id)?.name
            : "Pika do të caktohet pas verifikimit njerëzor."}
        </p>
      </div>
      <div>
        <small>KOMUNIKIM I TARGETUAR</small>
        <strong>Kombëtar → Qendra → Pika</strong>
        <p>Sheh vetëm ngjarjet dhe njoftimet që vlejnë për nivelin tënd.</p>
      </div>
    </section>
  );
}
function Dashboard({
  onNavigate,
  unread,
  ideas,
  openPolls,
  account,
  history,
  session,
  content,
  events,
}: {
  onNavigate: (id: string) => void;
  unread: number;
  ideas: number;
  openPolls: number;
  account: MemberAccount | null;
  history: ApplicationHistory[];
  session: { displayName: string; email: string };
  content: PublishedContent[];
  events: MemberEvent[];
}) {
  const nextEvent = events[0];
  const activities = [
    {
      target: "notifications",
      label: "INFORMOHU",
      title: unread ? `${unread} njoftime të palexuara` : "Je në dijeni",
      meta: unread ? "Lexo përditësimet për ty dhe Qendrën tënde." : "Njoftimet e reja do të shfaqen këtu.",
    },
    {
      target: "events",
      label: "MERR PJESË",
      title: nextEvent?.title || "Nuk ka takim të ardhshëm",
      meta: nextEvent
        ? `${formatDateTime(nextEvent.event_date, "short")} · ${nextEvent.location}`
        : "Kontrollo ngjarjet e publikuara nga Qendra jote.",
    },
    {
      target: "voting",
      label: "JEP MENDIM",
      title: openPolls ? `${openPolls} konsultime të hapura` : "Asnjë votim në pritje",
      meta: "Shiko konsultimet ku ke të drejtë pjesëmarrjeje.",
    },
  ];
  if (!account)
    return (
      <div className="dashboard-stack">
        <section className="portal-onboarding">
          <span>HAPI I PARË</span>
          <h2>Nuk ke ende aplikim të lidhur me këtë llogari.</h2>
          <p>
            Plotëso aplikimin. Pas dorëzimit, referenca dhe çdo vendim i administratës do të shfaqen këtu.
          </p>
          <Link className="button" href="/apliko">
            Fillo aplikimin →
          </Link>
          <small>Kyçur si {session.email}</small>
        </section>
      </div>
    );
  const approved = isActiveStatus(account.status);
  return (
    <div className="dashboard-stack">
      <section className="member-status-strip">
        <div className="status-led">
          <span />
          <div>
            <small>STATUSI I APLIKIMIT</small>
            <strong>{applicationState(account.status).label}</strong>
          </div>
        </div>
        <div>
          <small>QENDRA</small>
          <strong>{account.municipality}</strong>
        </div>
        <div>
          <small>REFERENCA</small>
          <strong>{account.reference_number}</strong>
        </div>
        <button type="button" onClick={() => onNavigate("privacy")}>
          Shiko profilin →
        </button>
      </section>
      {approved && openPolls > 0 ? (
        <section className="vote-banner">
          <div>
            <span>
              {openPolls} {openPolls === 1 ? "KONSULTIM I HAPUR" : "KONSULTIME TË HAPURA"}
            </span>
            <h2>
              {openPolls === 1
                ? "Ke një votim ku je i përshtatshëm."
                : `Ke ${openPolls} votime ku je i përshtatshëm.`}
            </h2>
            <p>Për çdo votim, një anëtar i përshtatshëm mund të japë vetëm një votë.</p>
          </div>
          <button type="button" onClick={() => onNavigate("voting")}>
            Voto tani →
          </button>
        </section>
      ) : !approved ? (
        <section className="application-tracker">
          <span>GJURMIMI I APLIKIMIT</span>
          <h2>{history[0]?.public_reason || "Aplikimi është në pritje të shqyrtimit njerëzor."}</h2>
          <p>Përditësuar më {formatDateTime(account.updated_at)}.</p>
        </section>
      ) : null}
      <section className="civic-week">
        <div className="card-heading">
          <div>
            <span className="unique-label">RADHA JOTE</span>
            <h2>Çfarë mund të bësh sot</h2>
            <p>Hapat e ardhshëm, sipas aktivitetit të llogarisë tënde.</p>
          </div>
          <strong>PERSONALE</strong>
        </div>
        <div className="week-line">
          {activities.map((item) => (
            <article className="upcoming" key={item.title}>
              <div className="week-node">
                <i />
              </div>
              <div className="week-time">
                <strong>{item.label}</strong>
              </div>
              <div>
                <h3>{item.title}</h3>
                <p>{item.meta}</p>
              </div>
              <button type="button" aria-label={`Hap ${item.title}`} onClick={() => onNavigate(item.target)}>
                →
              </button>
            </article>
          ))}
        </div>
      </section>
      {content.length > 0 && (
        <section className="panel published-resources">
          <span>PËRMBAJTJE E PUBLIKUAR NGA CMS</span>
          {content.map((item) => (
            <article key={item.id}>
              <strong>{item.title}</strong>
              <p>{item.body}</p>
              <small>v{item.version}</small>
            </article>
          ))}
        </section>
      )}
      <div className="dashboard-grid">
        <section className="panel metric-panel">
          <span>NJOFTIME TË PALEXUARA</span>
          <strong>{unread}</strong>
          <p>Të ruajtura në kutinë tënde.</p>
          <button type="button" onClick={() => onNavigate("notifications")}>
            Hap kutinë →
          </button>
        </section>
        <section className="panel metric-panel accent">
          <span>IDE TË DËRGUARA</span>
          <strong>{ideas}</strong>
          <p>Me status të përcjellshëm.</p>
          <button type="button" onClick={() => onNavigate("ideas")}>
            Përcill idetë →
          </button>
        </section>
        {approved ? (
          <DigitalCard account={account} />
        ) : (
          <section className="panel application-reference">
            <span>REFERENCA E APLIKIMIT</span>
            <strong>{account.reference_number}</strong>
            <p>Ruaje për komunikim me ekipin e anëtarësimit.</p>
          </section>
        )}
      </div>
      <section className="quick-actions">
        <h2>Veprime të shpejta</h2>
        <div>
          {[
            ["ideas", "Dërgo një ide"],
            ["events", "Gjej një ngjarje"],
            ["volunteer", "Vullnetarizo"],
            ["privacy", "Kontrollo privatësinë"],
          ].map(([id, label]) => (
            <button type="button" onClick={() => onNavigate(id)} key={id}>
              <b>{label}</b>
              <i>→</i>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
function DigitalCard({ account }: { account: MemberAccount }) {
  const initials = `${account.first_name[0] || ""}${account.last_name[0] || ""}`.toUpperCase();
  return (
    <section className="digital-card" aria-label="Kartelë digjitale e anëtarit">
      <div className="card-top">
        <span>KARTELË DIGJITALE</span>
        <b>QA</b>
      </div>
      <div className="card-identity">
        <span className="card-avatar">{initials}</span>
        <div>
          <strong>
            {account.first_name} {account.last_name}
          </strong>
          <small>{account.reference_number}</small>
        </div>
      </div>
      <div className="card-bottom">
        <div>
          <small>Statusi</small>
          <strong>Aktive</strong>
        </div>
        <div>
          <small>Qendra</small>
          <strong>{account.municipality}</strong>
        </div>
        <span className="card-qa-label">
          MJEDIS
          <br />
          TESTIMI
        </span>
      </div>
      <p>Kartelë testimi. Nuk vlen si dëshmi zyrtare anëtarësimi.</p>
    </section>
  );
}

function Privacy({
  channels,
  setChannels,
  requests,
  busy,
  onSave,
  onRequest,
}: {
  channels: ChannelPreferences;
  setChannels: (v: ChannelPreferences) => void;
  requests: PrivacyRequest[];
  busy: string;
  onSave: () => void;
  onRequest: (type: string) => void;
}) {
  return (
    <div className="privacy-layout">
      <section className="privacy-score">
        <div>
          <span>QENDRA E PRIVATËSISË</span>
          <h2>Zgjedhjet e tua, në një vend.</h2>
          <p>Preferencat dhe kërkesat ruhen me audit.</p>
        </div>
        <strong aria-label="Preferenca të menaxhueshme">✓</strong>
      </section>
      <section className="settings-panel">
        <div className="panel-heading">
          <div>
            <span>KOMUNIKIMI OPSIONAL</span>
            <h2>Preferencat e kanaleve</h2>
          </div>
        </div>
        {(["email", "sms", "phone", "push"] as const).map((key) => (
          <label className="setting-row" key={key}>
            <div>
              <strong>{key === "phone" ? "Telefon" : key.toUpperCase()}</strong>
              <small>{channels[key] ? "Aktiv" : "I çaktivizuar"}</small>
            </div>
            <span className="switch">
              <input
                type="checkbox"
                checked={channels[key]}
                onChange={(event) => setChannels({ ...channels, [key]: event.target.checked })}
              />
              <i />
            </span>
          </label>
        ))}
        <button
          className="button button-small"
          type="button"
          disabled={busy === "preferences"}
          onClick={onSave}
        >
          Ruaj preferencat
        </button>
      </section>
      <section className="settings-panel">
        <div className="panel-heading">
          <div>
            <span>SIGURIA</span>
            <h2>Seancat dhe hyrja</h2>
          </div>
        </div>
        <div className="session-row">
          <span>PAJISJA AKTUALE</span>
          <div>
            <strong>Shfletuesi aktual</strong>
            <small>Seancë aktive në mjedisin QA</small>
          </div>
          <b>AKTIVE</b>
        </div>
        <div className="field-note">
          <strong>Verifikimi me dy hapa: i pakonfiguruar</strong>
          <p>
            MFA nuk është aktiv në këtë mjedis. Kërkohet konfigurimi i shërbimit të identitetit para
            përdorimit real.
          </p>
        </div>
      </section>
      <section className="privacy-actions">
        {[
          ["export", "Kërko kopjen e të dhënave", "Eksport me shqyrtim njerëzor"],
          ["correction", "Kërko korrigjim", "Raporto të dhëna të pasakta"],
          ["withdrawal", "Tërhiq anëtarësimin", "Proces njerëzor"],
          ["contact", "Kontakto privatësinë", "Dërgo kërkesë te DPO"],
        ].map(([type, label, meta]) => (
          <button
            type="button"
            disabled={busy === `privacy-${type}`}
            onClick={() => onRequest(type)}
            key={type}
          >
            <div>
              <strong>{label}</strong>
              <small>{meta}</small>
            </div>
            <i>→</i>
          </button>
        ))}
      </section>
      {requests.length > 0 && (
        <section className="settings-panel">
          <div className="panel-heading">
            <div>
              <span>KËRKESAT E MIA</span>
              <h2>Status i përcjellshëm</h2>
            </div>
          </div>
          {requests.map((request) => (
            <div className="session-row" key={request.id}>
              <span>{request.request_type.toUpperCase()}</span>
              <div>
                <strong>{request.reference_number}</strong>
                {request.details && <p className="privacy-request-description">{request.details}</p>}
                <small>{formatDate(request.created_at)}</small>
              </div>
              <b>{request.status}</b>
            </div>
          ))}
        </section>
      )}
      <section className="retention-note">
        <strong>Jo çdo rekord fshihet menjëherë.</strong>
        <p>Ruajtja mund të kërkohet nga detyrime ligjore ose legal hold.</p>
      </section>
    </div>
  );
}
