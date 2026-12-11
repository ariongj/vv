"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { SafeLink as Link } from "../components/SafeLink";
import { ProductShell, ShellNavItem } from "../components/ProductShell";
import { organizationUnit } from "@/lib/organization";
import { useModuleNavigation } from "../components/useModuleNavigation";
import { MemberEvents, RsvpResult } from "./MemberEvents";
import { PrivacyRequestComposer } from "./PrivacyRequestComposer";
import { downloadText } from "@/lib/download-text";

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

type Rsvp = { event_id: string; status: string };
type Suggestion = {
  id: string;
  category: string;
  title: string;
  status: string;
  private_submission: number;
  updated_at: number;
};
type Contribution = {
  id: string;
  transaction_reference: string;
  amount_cents: number;
  payment_type: string;
  status: string;
  created_at: number;
};
type Notification = {
  id: string;
  notification_type: string;
  title: string;
  body: string;
  target_unit_id?: string | null;
  created_at: number;
  read_at?: number | null;
};
type VolunteerInterest = { opportunity_id: string; status: string };
type PrivacyRequest = {
  details?: string;
  id: string;
  reference_number: string;
  request_type: string;
  status: string;
  created_at: number;
};
type ChannelPreferences = { email: boolean; sms: boolean; phone: boolean; push: boolean };
type MemberEvent = {
  id: string;
  title: string;
  description: string;
  location: string;
  event_date: number;
  visibility: string;
  capacity: number;
  target_unit_id?: string | null;
};
type PublishedContent = {
  language?: string;
  id: string;
  title: string;
  body: string;
  surface: string;
  version: number;
  updated_at: number;
};
type MemberAccount = {
  id: string;
  reference_number: string;
  status: string;
  assigned_center_id?: string | null;
  assigned_point_id?: string | null;
  submitted_at?: number | null;
  updated_at: number;
  first_name: string;
  last_name: string;
  birth_date: string;
  municipality: string;
  country: string;
  phone: string;
  preferred_language: string;
};
type ApplicationHistory = {
  id: string;
  from_status?: string | null;
  to_status: string;
  public_reason?: string | null;
  created_at: number;
};
type DemoData = {
  contentLanguage?: { requested: string; resolved: string; fallback: boolean };
  hasActiveMembership: boolean;
  account: MemberAccount | null;
  applicationHistory: ApplicationHistory[];
  rsvps: Rsvp[];
  suggestions: Suggestion[];
  contributions: Contribution[];
  annualContributionTotalCents: number;
  notifications: Notification[];
  volunteerInterests: VolunteerInterest[];
  privacyRequests: PrivacyRequest[];
  preferences: { channels: ChannelPreferences; mfaEnabled: boolean } | null;
  events: MemberEvent[];
  content: PublishedContent[];
};
const emptyData: DemoData = {
  hasActiveMembership: false,
  account: null,
  applicationHistory: [],
  rsvps: [],
  suggestions: [],
  contributions: [],
  annualContributionTotalCents: 0,
  notifications: [],
  volunteerInterests: [],
  privacyRequests: [],
  preferences: null,
  events: [],
  content: [],
};

async function postDemo(body: Record<string, unknown>) {
  const response = await fetch("/api/demo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json()) as { error?: string; [key: string]: unknown };
  if (!response.ok) throw new Error(data.error || "Veprimi nuk u krye.");
  return data;
}
export function MemberPortal({
  session,
  logoutHref,
}: {
  session: { displayName: string; email: string };
  logoutHref: string;
}) {
  const [active, setActive] = useModuleNavigation(baseNav.map((item) => item.id));
  const [data, setData] = useState<DemoData>(emptyData);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(""),
    [openPolls, setOpenPolls] = useState(0);
  const [busy, setBusy] = useState("");
  const [privacyType, setPrivacyType] = useState("");
  const [contribution, setContribution] = useState(12);
  const [channels, setChannels] = useState<ChannelPreferences>({
    email: false,
    sms: false,
    phone: false,
    push: false,
  });
  const [configuredTitle, subtitle] = titles[active] ?? titles.dashboard;
  const profileReady = !loading && !loadError;
  const title = !profileReady
    ? "Portali yt"
    : active === "dashboard"
      ? `Mirë se erdhe, ${(data.account?.first_name || session.displayName).split(" ")[0]}.`
      : configuredTitle;
  const load = useCallback(async (options?: { preserveOnError?: boolean }) => {
    if (!options?.preserveOnError) setLoadError("");
    try {
      const [memberResult, votingResult] = await Promise.allSettled([
        fetch("/api/demo?scope=member").then(async (response) => ({
          response,
          body: (await response.json()) as DemoData & { error?: string },
        })),
        fetch("/api/demo?scope=voting").then(async (response) => ({
          response,
          body: (await response.json()) as {
            polls?: Array<{ status: string; has_voted: number }>;
            error?: string;
          },
        })),
      ]);
      if (memberResult.status === "rejected") throw memberResult.reason;
      const { response: memberResponse, body: next } = memberResult.value;
      if (!memberResponse.ok) throw new Error(next.error || "Të dhënat e portalit nuk u ngarkuan.");
      setData({ ...emptyData, ...next });
      setChannels(next.preferences?.channels ?? { email: false, sms: false, phone: false, push: false });
      if (votingResult.status === "fulfilled" && votingResult.value.response.ok) {
        setOpenPolls(
          (votingResult.value.body.polls ?? []).filter((poll) => poll.status === "open" && !poll.has_voted)
            .length,
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Të dhënat e portalit nuk u ngarkuan.";
      if (!options?.preserveOnError) setLoadError(message);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load().catch(() => undefined), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  function flash(message: string, type: "success" | "error" = "success") {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 4200);
  }
  async function act(key: string, body: Record<string, unknown>, success: string) {
    setBusy(key);
    try {
      await postDemo(body);
      try {
        await load({ preserveOnError: true });
        flash(success);
      } catch {
        flash(
          `${success} Pamja nuk u rifreskua automatikisht; të dhënat e ruajtura do të shfaqen pas rifreskimit.`,
        );
      }
      return true;
    } catch (error) {
      flash(error instanceof Error ? error.message : "Gabim", "error");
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
          ? "Je në listën e pritjes. Nuk nevojitet regjistrim tjetër."
          : saved === "cancelled"
            ? "Regjistrimi u anulua."
            : "Pjesëmarrja jote u konfirmua dhe u ruajt.";
      try {
        await load({ preserveOnError: true });
      } catch {
        return {
          ok: true,
          status: saved,
          message: message + " Pamja e përgjithshme nuk u rifreskua; konfirmimi mbetet i vlefshëm.",
        };
      }
      return { ok: true, status: saved, message };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : "Regjistrimi nuk u ruajt. Provo përsëri.",
      };
    }
  }
  async function createPrivacyRequest(details: string) {
    const result = await postDemo({ action: "create_privacy_request", requestType: privacyType, details });
    if (typeof result.reference !== "string")
      throw new Error("Mungon konfirmimi i kërkesës. Kontrollo listën para se të provosh sërish.");
    try {
      await load({ preserveOnError: true });
    } catch {
      flash("Kërkesa u ruajt. Rifresko portalin për të parë listën e përditësuar.");
    }
    return result.reference;
  }
  const unread = data.notifications.filter((item) => !item.read_at).length;
  const nav = baseNav.map((item) =>
    item.id === "notifications"
      ? { ...item, count: unread || undefined }
      : item.id === "voting"
        ? { ...item, count: openPolls }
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
  const profileInitials = !profileReady
    ? "…"
    : profileName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase() || "AN";
  const profileRole = !profileReady
    ? "Statusi po verifikohet"
    : data.account?.status === "approved" || data.account?.status === "active"
      ? "Anëtar testues · aktiv"
      : data.account
        ? `Aplikant · ${data.account.status}`
        : "Pa aplikim";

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
      {toast && (
        <div className={`toast ${toast.type}`} role={toast.type === "error" ? "alert" : "status"}>
          <span>{toast.type === "error" ? "!" : "✓"}</span>
          {toast.message}
        </div>
      )}
      {loading ? (
        <div className="admin-load-panel" role="status">
          <span className="admin-loader" />
          <div>
            <strong>Duke ngarkuar portalin tënd…</strong>
            <p>Po përgatisim statusin, njoftimet dhe preferencat e tua.</p>
          </div>
        </div>
      ) : loadError ? (
        <div className="admin-load-panel error" role="alert">
          <span>!</span>
          <div>
            <strong>Portali nuk u ngarkua.</strong>
            <p>{loadError}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void load().catch(() => undefined);
              }}
            >
              Provo përsëri →
            </button>
          </div>
        </div>
      ) : (
        <>
          {data.contentLanguage?.fallback && (
            <p className="inline-outcome" role="status">
              Përmbajtja nuk është ende e disponueshme në {data.contentLanguage.requested.toUpperCase()}. Po
              shfaqet versioni shqip (SQ); përkthimi nuk është automatik.
            </p>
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
              busy={busy}
              onRead={(id) =>
                act(
                  `notification-${id || "all"}`,
                  { action: "mark_notifications_read", notificationId: id || undefined },
                  "Njoftimet u shënuan si të lexuara.",
                )
              }
            />
          )}
          {active === "ideas" &&
            (data.hasActiveMembership ? (
              <Ideas
                items={data.suggestions}
                busy={busy === "idea"}
                onSubmit={(body) =>
                  act(
                    "idea",
                    { action: "submit_suggestion", ...body },
                    "Ideja u ruajt dhe ka status të përcjellshëm.",
                  )
                }
              />
            ) : (
              <MembershipGate title="Idetë hapen pas aktivizimit." onStatus={() => setActive("dashboard")} />
            ))}
          {active === "voting" && (
            <Voting
              onDone={flash}
              onVoteCommitted={() => setOpenPolls((current) => Math.max(0, current - 1))}
            />
          )}
          {active === "volunteer" &&
            (data.hasActiveMembership ? (
              <Volunteer
                interests={data.volunteerInterests}
                busy={busy}
                onInterest={(id) =>
                  act(
                    `volunteer-${id}`,
                    { action: "volunteer_interest", opportunityId: id },
                    "Interesi u regjistrua.",
                  )
                }
              />
            ) : (
              <MembershipGate
                title="Angazhimi vullnetar fillon me anëtarësi aktive."
                onStatus={() => setActive("dashboard")}
              />
            ))}
          {active === "contributions" && (
            <Contributions
              records={data.contributions}
              annualTotalCents={data.annualContributionTotalCents}
              amount={contribution}
              setAmount={setContribution}
              busy={busy === "contribution"}
              onSimulate={() =>
                act(
                  "contribution",
                  { action: "simulate_contribution", amount: contribution, cadence: "monthly" },
                  "Kontributi u simulua. Asnjë pagesë nuk u bë.",
                )
              }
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
        </>
      )}
    </ProductShell>
  );
}

const memberStatusLabels: Record<string, string> = {
  submitted: "Dorëzuar",
  under_local_review: "Në shqyrtim lokal",
  local_review: "Në shqyrtim lokal",
  additional_information_requested: "Kërkohen informata",
  approved: "Aprovuar",
  active: "Aktiv",
  declined: "Refuzuar",
  withdrawn: "Tërhequr",
  suspended: "Pezulluar",
  archived: "Arkivuar",
};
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
        ? `${new Date(nextEvent.event_date).toLocaleString("sq-AL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · ${nextEvent.location}`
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
  const approved = account.status === "approved" || account.status === "active";
  return (
    <div className="dashboard-stack">
      <section className="member-status-strip">
        <div className="status-led">
          <span />
          <div>
            <small>STATUSI I APLIKIMIT</small>
            <strong>{memberStatusLabels[account.status] || account.status}</strong>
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
          <p>Përditësuar më {new Date(account.updated_at).toLocaleString("sq-AL")}.</p>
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

function Notifications({
  items,
  busy,
  onRead,
}: {
  items: Notification[];
  busy: string;
  onRead: (id?: string) => void;
}) {
  const [filter, setFilter] = useState("all");
  const visible = items.filter((item) => filter !== "unread" || !item.read_at);
  return (
    <section className="inbox">
      <div className="inbox-toolbar">
        <div>
          <button className={filter === "all" ? "active" : ""} type="button" onClick={() => setFilter("all")}>
            Të gjitha
          </button>
          <button
            className={filter === "unread" ? "active" : ""}
            type="button"
            onClick={() => setFilter("unread")}
          >
            Të palexuara
          </button>
        </div>
        <button type="button" disabled={busy === "notification-all"} onClick={() => onRead()}>
          Shëno të gjitha si të lexuara
        </button>
      </div>
      {visible.length ? (
        visible.map((item) => (
          <article className={!item.read_at ? "unread" : ""} key={item.id}>
            {!item.read_at && <i />}
            <div className="notification-type">{item.notification_type.slice(0, 1)}</div>
            <div>
              <span>
                {item.notification_type} · {new Date(item.created_at).toLocaleDateString("sq-AL")}
              </span>
              <h2>{item.title}</h2>
              <p>{item.body}</p>
            </div>
            <button
              type="button"
              aria-label={`Shëno ${item.title} si të lexuar`}
              disabled={Boolean(item.read_at)}
              onClick={() => onRead(item.id)}
            >
              {item.read_at ? "✓" : "→"}
            </button>
          </article>
        ))
      ) : (
        <div className="empty-state">
          <strong>Nuk ka njoftime në këtë filtër.</strong>
        </div>
      )}
    </section>
  );
}

function Ideas({
  items,
  busy,
  onSubmit,
}: {
  items: Suggestion[];
  busy: boolean;
  onSubmit: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const [show, setShow] = useState(false),
    [title, setTitle] = useState(""),
    [category, setCategory] = useState("Shërbime lokale"),
    [description, setDescription] = useState(""),
    [isPrivate, setPrivate] = useState(true);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const saved = await onSubmit({ title, category, description, isPrivate, publishAnonymously: !isPrivate });
    if (saved) {
      setTitle("");
      setDescription("");
      setShow(false);
    }
  }
  return (
    <div className="ideas-layout">
      <section>
        <div className="module-intro">
          <div>
            <span className="section-kicker">PJESËMARRJE E STRUKTURUAR</span>
            <h2>Zëri yt, me status të qartë.</h2>
            <p>Identiteti nuk publikohet pa pëlqim specifik.</p>
          </div>
          <button className="button" type="button" onClick={() => setShow((current) => !current)}>
            {show ? "Mbyll" : "+ Ide e re"}
          </button>
        </div>
        {show && (
          <form className="idea-form" onSubmit={submit}>
            <label>
              Titulli
              <input value={title} onChange={(event) => setTitle(event.target.value)} required />
            </label>
            <label>
              Kategoria
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option>Shërbime lokale</option>
                <option>Organizim</option>
                <option>Politika publike</option>
                <option>Tjetër</option>
              </select>
            </label>
            <label>
              Përshkrimi
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={5}
                required
              />
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(event) => setPrivate(event.target.checked)}
              />
              <span>
                <strong>Mbaje paraqitjen private</strong>
              </span>
            </label>
            <button className="button" disabled={busy}>
              {busy ? "Duke ruajtur…" : "Dërgo idenë →"}
            </button>
          </form>
        )}
        <div className="ideas-table">
          <div className="table-head">
            <span>IDEJA</span>
            <span>STATUSI</span>
            <span>PËRDITËSIMI</span>
            <span />
          </div>
          {items.map((item) => (
            <details key={item.id}>
              <summary>
                <div>
                  <strong>{item.title}</strong>
                  <small>
                    {item.category} · {item.private_submission ? "Private" : "Anonime"}
                  </small>
                </div>
                <span className="status-chip amber">{item.status}</span>
                <span>{new Date(item.updated_at).toLocaleDateString("sq-AL")}</span>
                <b>→</b>
              </summary>
              <p>Identifikuesi QA: {item.id}. Çdo ndryshim statusi ruhet në auditim.</p>
            </details>
          ))}
        </div>
      </section>
      <aside className="guideline-card">
        <span>PARA SE TË DËRGOSH</span>
        <h3>Ideja më e dobishme është konkrete.</h3>
        <ol>
          <li>
            <span>Përshkruaj problemin pa ekspozuar persona.</span>
          </li>
          <li>
            <span>Trego kujt i ndihmon.</span>
          </li>
          <li>
            <span>Sugjero një hap të realizueshëm.</span>
          </li>
        </ol>
        <Link href="/legal">Udhëzimet e komunitetit →</Link>
      </aside>
    </div>
  );
}

const opportunities = [
  {
    id: "volunteer-welcome",
    date: "24 SHT · 10:00",
    title: "Mirëpritje në forum lokal",
    meta: "Prishtinë · 2 orë",
    type: "Organizim",
  },
  {
    id: "volunteer-access",
    date: "26 SHT · 16:00",
    title: "Mbështetje për qasshmëri",
    meta: "Prishtinë · 3 orë",
    type: "Logjistikë",
  },
  {
    id: "volunteer-digital",
    date: "02 TET · 12:00",
    title: "Përgatitje e materialeve publike",
    meta: "Online · 90 min",
    type: "Digjitale",
  },
];
function Volunteer({
  interests,
  busy,
  onInterest,
}: {
  interests: VolunteerInterest[];
  busy: string;
  onInterest: (id: string) => void;
}) {
  const [filter, setFilter] = useState("all");
  const visible = opportunities.filter((item) => filter === "all" || item.meta.includes(filter));
  const registered = new Set(interests.map((item) => item.opportunity_id));
  return (
    <>
      <div className="filter-bar">
        {[
          ["all", "Të gjitha"],
          ["Prishtinë", "Prishtinë"],
          ["Online", "Online"],
        ].map(([id, label]) => (
          <button
            className={filter === id ? "active" : ""}
            type="button"
            key={id}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="volunteer-grid">
        {visible.map((item) => (
          <article key={item.id}>
            <span>{item.date}</span>
            <h2>{item.title}</h2>
            <p>{item.meta}</p>
            <div>
              <small>{item.type}</small>
              <small>Udhëzime pas konfirmimit</small>
            </div>
            <button
              type="button"
              disabled={registered.has(item.id) || busy === `volunteer-${item.id}`}
              onClick={() => onInterest(item.id)}
            >
              {registered.has(item.id)
                ? "✓ Interesi u regjistrua"
                : busy === `volunteer-${item.id}`
                  ? "Duke ruajtur…"
                  : "Shpreh interes →"}
            </button>
          </article>
        ))}
      </div>
      <section className="no-scoring">
        <strong>Pa pikë besnikërie. Pa profilizim ideologjik.</strong>
        <p>Regjistrohet vetëm interesi operativ.</p>
      </section>
    </>
  );
}

type PollRecord = {
  id: string;
  title: string;
  description: string;
  ballot_type: string;
  result_visibility: string;
  status: string;
  closes_at: number;
  has_voted: number;
  results_available: number;
  receipt?: string;
};
type PollOptionRecord = { id: string; poll_id: string; label: string; position: number };
type PollVoteRecord = { poll_id: string; option_id: string; vote_count: number };
function Voting({
  onDone,
  onVoteCommitted,
}: {
  onDone: (message: string, type?: "success" | "error") => void;
  onVoteCommitted: () => void;
}) {
  const [polls, setPolls] = useState<PollRecord[]>([]),
    [options, setOptions] = useState<PollOptionRecord[]>([]),
    [votes, setVotes] = useState<PollVoteRecord[]>([]),
    [activePollId, setActivePollId] = useState(""),
    [selected, setSelected] = useState(""),
    [confirming, setConfirming] = useState(false),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const activePollIdRef = useRef("");
  const load = useCallback(async (options?: { preserveOnError?: boolean }) => {
    if (!options?.preserveOnError) setError("");
    try {
      const response = await fetch("/api/demo?scope=voting");
      const data = (await response.json()) as {
        polls?: PollRecord[];
        pollOptions?: PollOptionRecord[];
        pollVotes?: PollVoteRecord[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "Votimet nuk u ngarkuan.");
      const nextPolls = data.polls ?? [];
      setPolls(nextPolls);
      setOptions(data.pollOptions ?? []);
      setVotes(data.pollVotes ?? []);
      const currentPollId = activePollIdRef.current;
      const nextPollId =
        currentPollId && nextPolls.some((item) => item.id === currentPollId)
          ? currentPollId
          : ((
              nextPolls.find((item) => item.status === "open" && !item.has_voted) ??
              nextPolls.find((item) => item.status === "open") ??
              nextPolls[0]
            )?.id ?? "");
      if (nextPollId !== currentPollId) {
        activePollIdRef.current = nextPollId;
        setActivePollId(nextPollId);
        setSelected("");
        setConfirming(false);
      }
    } catch (caught) {
      if (!options?.preserveOnError)
        setError(caught instanceof Error ? caught.message : "Votimet nuk u ngarkuan.");
      throw caught;
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load().catch(() => undefined), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  const poll = polls.find((item) => item.id === activePollId),
    pollOptions = options.filter((item) => item.poll_id === poll?.id);
  function choosePoll(pollId: string) {
    activePollIdRef.current = pollId;
    setActivePollId(pollId);
    setSelected("");
    setConfirming(false);
  }
  async function cast() {
    if (!poll || !selected) return;
    setBusy(true);
    try {
      const response = await postDemo({ action: "vote", pollId: poll.id, optionId: selected });
      const receipt = typeof response.receipt === "string" ? response.receipt : poll.receipt;
      setPolls((current) =>
        current.map((item) => (item.id === poll.id ? { ...item, has_voted: 1, receipt } : item)),
      );
      onVoteCommitted();
      setSelected("");
      setConfirming(false);
      try {
        await load({ preserveOnError: true });
        onDone("Vota u regjistrua. Fatura e pjesëmarrjes nuk lidhet me alternativën sekrete.");
      } catch {
        onDone("Vota u regjistrua. Pamja nuk u rifreskua automatikisht, por dorëzimi është ruajtur.");
      }
    } catch (caught) {
      onDone(caught instanceof Error ? caught.message : "Votimi dështoi.", "error");
    } finally {
      setBusy(false);
    }
  }
  if (loading)
    return (
      <div className="empty-state" role="status">
        <strong>Duke ngarkuar votimet e tua…</strong>
      </div>
    );
  if (error)
    return (
      <div className="empty-state" role="alert">
        <strong>{error}</strong>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void load().catch(() => undefined);
          }}
        >
          Provo përsëri
        </button>
      </div>
    );
  if (!poll)
    return (
      <div className="empty-state">
        <strong>Nuk ka konsultime ku je i përshtatshëm.</strong>
        <p>Vetëm votimet e audiencës sate shfaqen këtu.</p>
      </div>
    );
  const voted = Boolean(poll.has_voted),
    open = poll.status === "open";
  const resultsPanel = poll.results_available ? (
    <div className="ballot-results">
      <strong>Rezultatet</strong>
      {pollOptions.map((option) => (
        <div key={option.id}>
          <span>{option.label}</span>
          <b>
            {Number(
              votes.find((vote) => vote.poll_id === poll.id && vote.option_id === option.id)?.vote_count ?? 0,
            ).toLocaleString("sq-AL")}
          </b>
        </div>
      ))}
      <small>
        {votes.some((vote) => vote.poll_id === poll.id)
          ? "Numërim përfundimtar sipas rregullit të publikimit."
          : "Votimi u mbyll pa vota të regjistruara."}
      </small>
    </div>
  ) : null;
  return (
    <>
      <div
        className="filter-bar poll-selector-bar"
        role="group"
        aria-label="Zgjidh votimin që dëshiron të hapësh"
      >
        {polls.map((item) => (
          <button
            type="button"
            aria-pressed={item.id === poll.id}
            className={item.id === poll.id ? "active" : ""}
            disabled={busy}
            onClick={() => choosePoll(item.id)}
            key={item.id}
          >
            {item.title} · {item.has_voted ? "Votuar" : item.status === "open" ? "I hapur" : "I mbyllur"}
          </button>
        ))}
      </div>
      <div className="voting-layout">
        <section className="ballot-card" aria-live="polite">
          <div className="ballot-header">
            <span>{open ? "VOTIM I HAPUR · QA" : "VOTIM I MBYLLUR · QA"}</span>
            <div>
              <b>{poll.ballot_type === "secret" ? "VOTË SEKRETE" : "VOTË E IDENTIFIKUAR"}</b>
              <small>
                {open ? "Mbyllet" : "U mbyll"} më {new Date(poll.closes_at).toLocaleDateString("sq-AL")}
              </small>
            </div>
          </div>
          <h2>{poll.title}</h2>
          <p>{poll.description}</p>
          {voted ? (
            <div className="ballot-success">
              <span>✓</span>
              <h3>Vota jote është regjistruar.</h3>
              <p>Fatura provon vetëm pjesëmarrjen; nuk zbulon alternativën.</p>
              <strong>{poll.receipt || "Faturë e ruajtur"}</strong>
            </div>
          ) : !open ? (
            <div className="empty-state">
              <strong>Ky votim është mbyllur.</strong>
              <p>
                {poll.results_available
                  ? "Rezultatet janë publikuar më poshtë."
                  : "Rezultatet mbeten të fshehura sipas rregullit të votimit."}
              </p>
            </div>
          ) : (
            <>
              <fieldset>
                <legend>Zgjidh vetëm një alternativë</legend>
                {pollOptions.map((option) => (
                  <label className={selected === option.id ? "selected" : ""} key={option.id}>
                    <input
                      type="radio"
                      name={`poll-option-${poll.id}`}
                      checked={selected === option.id}
                      onChange={() => {
                        setSelected(option.id);
                        setConfirming(false);
                      }}
                    />
                    <span>
                      <strong>{option.label}</strong>
                    </span>
                  </label>
                ))}
              </fieldset>
              {confirming ? (
                <div className="ballot-confirm">
                  <strong>Konfirmo votën</strong>
                  <p>Pas dorëzimit nuk mund ta ndryshosh.</p>
                  <div>
                    <button type="button" disabled={busy} onClick={() => setConfirming(false)}>
                      Kthehu
                    </button>
                    <button className="button button-small" type="button" disabled={busy} onClick={cast}>
                      {busy ? "Duke regjistruar…" : "Konfirmo votën"}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="button ballot-submit"
                  type="button"
                  disabled={!selected}
                  onClick={() => setConfirming(true)}
                >
                  Vazhdo te konfirmimi →
                </button>
              )}
            </>
          )}
          {resultsPanel}
        </section>
        <aside className="ballot-trust">
          <span>SI MBROHET VOTA</span>
          <h3>Një anëtar. Një votë. Pa profil publik.</h3>
          <ol>
            <li>
              <p>Përshtatshmëria kontrollohet para ballotës.</p>
            </li>
            <li>
              <p>Pjesëmarrja ndahet nga zgjedhja.</p>
            </li>
            <li>
              <p>Rezultatet fshihen deri në rregullin e publikimit.</p>
            </li>
          </ol>
        </aside>
      </div>
    </>
  );
}

function Contributions({
  records,
  annualTotalCents,
  amount,
  setAmount,
  busy,
  onSimulate,
}: {
  records: Contribution[];
  annualTotalCents: number;
  amount: number;
  setAmount: (n: number) => void;
  busy: boolean;
  onSimulate: () => void;
}) {
  const [downloadState, setDownloadState] = useState<{ message: string; error: boolean } | null>(null);
  function download(filename: string, content: string) {
    try {
      downloadText(filename, content);
      setDownloadState({
        message: "Shkarkimi u nis. Kontrollo dosjen Shkarkime të shfletuesit.",
        error: false,
      });
    } catch {
      setDownloadState({
        message: "Shkarkimi nuk u nis. Provo përsëri ose kontrollo lejet e shfletuesit.",
        error: true,
      });
    }
  }
  const total = annualTotalCents / 100,
    remaining = Math.max(0, 2000 - total),
    percentage = Math.min(100, total / 20);
  const csv = [
    "reference,amount_eur,type,status,date",
    ...records.map(
      (item) =>
        `${item.transaction_reference},${(item.amount_cents / 100).toFixed(2)},${item.payment_type},${item.status},${new Date(item.created_at).toISOString()}`,
    ),
  ].join("\n");
  return (
    <div className="contributions-layout">
      {downloadState && (
        <p
          className={`inline-outcome download-outcome ${downloadState.error ? "error" : "success"}`}
          role={downloadState.error ? "alert" : "status"}
        >
          {downloadState.message}
        </p>
      )}
      <section className="annual-limit">
        <div>
          <span>VITI KALENDARIK {new Date().getFullYear()}</span>
          <h2>
            €{total.toFixed(2)} <small>regjistra QA</small>
          </h2>
          <p>Mbeten €{remaining.toFixed(2)} nga kufiri i konfiguruar.</p>
        </div>
        <div className="annual-ring">
          <strong>{percentage.toFixed(1)}%</strong>
          <span>e kufirit</span>
        </div>
        <div className="limit-bar">
          <i style={{ width: `${percentage}%` }} />
        </div>
      </section>
      <section className="contribution-simulator">
        <span className="demo-chip">QA · PA PAGESË</span>
        <h2>Kontribut vullnetar</h2>
        <p>€5, €12 dhe €20 janë zgjedhje vullnetare, jo klasa anëtarësimi.</p>
        <div className="amount-grid compact">
          {[5, 12, 20].map((value) => (
            <button
              className={amount === value ? "active" : ""}
              aria-pressed={amount === value}
              type="button"
              key={value}
              onClick={() => setAmount(value)}
            >
              <strong>€{value}</strong>
              <small>në muaj</small>
            </button>
          ))}
        </div>
        <label>
          Ose shumë tjetër
          <input
            type="number"
            min="1"
            max={remaining}
            value={amount}
            onChange={(event) => setAmount(Number(event.target.value))}
          />
        </label>
        <button
          className="button"
          type="button"
          disabled={busy || amount < 1 || amount > remaining}
          onClick={onSimulate}
        >
          {busy ? "Duke ruajtur…" : "Regjistro provën QA →"}
        </button>
      </section>
      <section className="history-panel">
        <div className="panel-heading">
          <div>
            <span>HISTORIA</span>
            <h2>Regjistrat e fundit</h2>
          </div>
          {records.length > 0 && (
            <button type="button" onClick={() => download("kontributet-qa.csv", csv)}>
              Shkarko regjistrat
            </button>
          )}
        </div>
        <div className="history-table">
          {records.map((item) => (
            <article key={item.id}>
              <div>
                <strong>{item.transaction_reference}</strong>
                <small>{new Date(item.created_at).toLocaleDateString("sq-AL")}</small>
              </div>
              <span>Kontribut vullnetar</span>
              <b>€{(item.amount_cents / 100).toFixed(2)}</b>
              <i>{item.status}</i>
              <a className="receipt-link" href={`/portal/receipt?id=${encodeURIComponent(item.id)}`}>
                Fatura →
              </a>
            </article>
          ))}
          {records.length === 0 && (
            <div className="empty-state">
              <strong>Nuk ka regjistra kontributi këtë vit.</strong>
            </div>
          )}
        </div>
      </section>
    </div>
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
                <small>{new Date(request.created_at).toLocaleDateString("sq-AL")}</small>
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

function MembershipGate({ title, onStatus }: { title: string; onStatus: () => void }) {
  return (
    <section className="membership-gate">
      <span className="section-kicker">HAPI I RADHËS · AKTIVIZIMI</span>
      <h2>{title}</h2>
      <p>
        Kjo hapësirë është për anëtarët aktivë. Aplikimi yt duhet të shqyrtohet dhe të aprovohet përpara se të
        dërgosh ide ose interes vullnetar.
      </p>
      <ol>
        <li>Dorëzo aplikimin</li>
        <li>Ndiq shqyrtimin njerëzor</li>
        <li>Angazhohu nga portali</li>
      </ol>
      <button type="button" className="button" onClick={onStatus}>
        Shiko statusin dhe hapin tënd →
      </button>
      <small>Nuk nevojitet kontribut financiar për të marrë pjesë.</small>
    </section>
  );
}
