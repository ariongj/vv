"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SafeLink as Link } from "../components/SafeLink";
import { ProductShell, ShellNavItem } from "../components/ProductShell";
import { useModuleNavigation } from "../components/useModuleNavigation";
import { MemberEvents } from "./MemberEvents";
import { PrivacyRequestComposer, PrivacyRequestType, SavedPrivacyRequest } from "./PrivacyRequestComposer";
import { formatDate } from "@/lib/format";
import { Home } from "./Home";
import {
  applicationState,
  ChannelPreferences,
  emptyPortalData,
  errorText,
  initialsOf,
  isActiveStatus,
  isPendingStatus,
  noChannels,
  PortalData,
  PortalError,
  postDemo,
  PrivacyRequest,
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
  const [privacyType, setPrivacyType] = useState<PrivacyRequestType | "">("");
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
            <Home data={data} voting={voting} session={session} onNavigate={setActive} />
          )}
          {active === "events" && (
            <MemberEvents
              items={data.events}
              rsvps={data.rsvps}
              onStatus={changeRsvp}
              onNavigate={setActive}
            />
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
  onRequest: (type: PrivacyRequestType) => void;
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
            onClick={() => onRequest(type as PrivacyRequestType)}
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
