"use client";

import { Art } from "../components/Art";
import { formatCents, formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { privacyDeadline } from "@/lib/privacy-deadline";
import {
  APPLICATION_STATES,
  PENDING_APPLICATION_STATES,
  activationState,
  applicationState,
  auditActionLabel,
  auditIcon,
  auditTargetLabel,
  contributionState,
  municipalityName,
  paymentTypeLabel,
  personName,
  privacyState,
  privacyTypeLabel,
  relativeDay,
  suggestionState,
  type StateText,
} from "./adminText";
import type { AdminData, AdminRole } from "./adminTypes";
import { BarChart, WeekColumns, daysBetween, type BarRow } from "./DashboardCharts";
import { EmptyState, SectionHead, ShellIcon, StatePill, useNow, type ShellIconName } from "./AdminUi";

type DashboardProps = {
  role: AdminRole;
  roleLabel: string;
  roleDescription: string;
  modules: string[];
  /** Opens a module; for an application, the record itself. */
  onNavigate: (id: string, open?: { id: string; reference: string }) => void;
  data: AdminData;
  scopeLabel: string;
};

type WorkItem = {
  id: string;
  title: string;
  detail: string;
  state: StateText;
  icon: ShellIconName;
  target: string;
  /** What opening the item means: "Shqyrto" for a decision, "Hap" for reading. */
  verb: string;
  /** Older or more urgent work first. */
  sortKey: number;
  /** The record the button opens, where the module can open one. */
  open?: { id: string; reference: string };
};

/** A queue of the role: how much waits in it, and the item that waits longest. */
type Queue = {
  id: string;
  icon: ShellIconName;
  label: string;
  count: number;
  detail: string;
  alert?: boolean;
};

type Total = { id: string; icon: ShellIconName; label: string; value: string; note: string };

const WAITING_IDEAS = ["submitted", "in_review"];
/** The calendar weeks the event chart shows, this one included. */
const EVENT_WEEKS = 6;

/** Calendar days waited, in the bands the age chart counts. */
const AGE_BANDS: Array<{ key: string; label: string; from: number; to: number }> = [
  { key: "today", label: "Sot", from: 0, to: 0 },
  { key: "week", label: "1–7 ditë", from: 1, to: 7 },
  { key: "month", label: "8–30 ditë", from: 8, to: 30 },
  { key: "older", label: "Mbi 30 ditë", from: 31, to: Number.POSITIVE_INFINITY },
];

/** The earliest of the known moments, or 0 when none is known. */
function earliest(values: Array<number | null | undefined>) {
  const known = values.filter((value): value is number => typeof value === "number" && value > 0);
  return known.length ? Math.min(...known) : 0;
}

/*
 * The first screen of the console: who works here and where, the queues that
 * wait for this role, the totals it may read, a few charts drawn from the same
 * records, and the last recorded actions. Every number is a total read from the
 * database; nothing here is an index or a placeholder.
 */
export function AdminDashboard({
  role,
  roleLabel,
  roleDescription,
  modules,
  onNavigate,
  data,
  scopeLabel,
}: DashboardProps) {
  const now = useNow();
  const can = (module: string) => modules.includes(module);
  const pendingActivations = data.activationRequests.filter((row) => row.status === "human_review");
  const waitingIdeas = data.suggestions.filter((row) => WAITING_IDEAS.includes(row.status));
  const openPrivacy = data.privacyRequests.filter(
    (row) => row.status === "open" || row.status === "in_progress",
  );
  const overduePrivacy = openPrivacy.filter((row) => privacyDeadline(row.status, row.due_at, now).overdue);
  const upcomingEvents = data.adminEvents.filter(
    (row) => row.status === "published" && row.event_date >= now,
  );
  const draftEvents = data.adminEvents.filter((row) => row.status === "draft" && row.event_date >= now);
  const pendingApplications = (data.pendingApplications ?? data.applications).filter((item) =>
    PENDING_APPLICATION_STATES.includes(item.status),
  );
  const financeCount = Number(data.financeSummary?.record_count ?? 0);
  const pendingTotal = data.population.application_pending;

  /* The queues: what waits for a person, with the item that waits longest. */
  const queues: Queue[] = [];
  if (can("applications")) {
    const since = earliest(pendingApplications.map((row) => row.submitted_at));
    queues.push({
      id: "applications",
      icon: "clipboard",
      label: "Aplikime në pritje",
      count: pendingTotal,
      detail: !pendingTotal
        ? "Asnjë nuk pret vendim"
        : since
          ? `Më i vjetri u dorëzua ${relativeDay(since, now)}`
          : `Nga ${formatNumber(data.population.application_total)} gjithsej`,
      alert: pendingTotal > 0,
    });
  }
  if (can("activations")) {
    const since = earliest(pendingActivations.map((row) => row.created_at));
    queues.push({
      id: "activations",
      icon: "key",
      label: "Aktivizime për verifikim",
      count: pendingActivations.length,
      detail: since ? `Më e vjetra u kërkua ${relativeDay(since, now)}` : "Asnjë kërkesë në pritje",
      alert: pendingActivations.length > 0,
    });
  }
  if (can("suggestions")) {
    const since = earliest(waitingIdeas.map((row) => row.created_at ?? row.updated_at));
    queues.push({
      id: "suggestions",
      icon: "lightbulb",
      label: "Ide për moderim",
      count: waitingIdeas.length,
      detail: since ? `Më e vjetra u dërgua ${relativeDay(since, now)}` : "Asnjë ide në pritje",
    });
  }
  if (can("events") && role === "coordinator") {
    const next = earliest(draftEvents.map((row) => row.event_date));
    queues.push({
      id: "events",
      icon: "calendar",
      label: "Drafte ngjarjesh",
      count: draftEvents.length,
      detail: next ? `E para mbahet më ${formatDate(next, "short")}` : "Asnjë draft pa publikuar",
    });
  }
  if (can("privacy")) {
    const due = earliest(openPrivacy.map((row) => row.due_at));
    queues.push({
      id: "privacy",
      icon: "shield",
      label: "Kërkesa privatësie të hapura",
      count: openPrivacy.length,
      detail: overduePrivacy.length
        ? `${formatNumber(overduePrivacy.length)} me afat të kaluar`
        : due
          ? `Afati më i afërt: ${formatDate(due, "short")}`
          : "Asnjë me afat të kaluar",
      alert: overduePrivacy.length > 0,
    });
  }

  /* The totals: records the role may read, each a way into its module. */
  const totals: Total[] = [];
  if (can("members"))
    totals.push({
      id: "members",
      icon: "users",
      label: "Anëtarë në regjistër",
      value: formatNumber(data.population.demo_member_total),
      note: "Aktivë dhe të pezulluar",
    });
  if (can("applications"))
    totals.push({
      id: "applications",
      icon: "layers",
      label: "Aplikime gjithsej",
      value: formatNumber(data.population.application_total),
      note: "Në të gjitha gjendjet",
    });
  if (can("events"))
    totals.push({
      id: "events",
      icon: "calendar",
      label: "Ngjarje të ardhshme",
      value: formatNumber(upcomingEvents.length),
      note: "Të publikuara",
    });
  if (can("finance"))
    totals.push({
      id: "finance",
      icon: "banknote",
      label: "Kontribute vullnetare",
      value: formatCents(Number(data.financeSummary?.amount_cents ?? 0)),
      note:
        financeCount === 1
          ? "Një regjistrim, i simuluar"
          : `${formatNumber(financeCount)} regjistrime, të simuluara`,
    });
  if (role === "finance" && data.contributions[0])
    totals.push({
      id: "finance",
      icon: "clock",
      label: "Regjistrimi i fundit",
      value: formatDate(data.contributions[0].created_at, "short"),
      note: formatCents(data.contributions[0].amount_cents, { cents: "always" }),
    });
  if (role === "privacy")
    totals.push({
      id: "privacy",
      icon: "check",
      label: "Kërkesa të mbyllura",
      value: formatNumber(
        data.privacyRequests.filter((row) => row.status === "completed" || row.status === "restricted")
          .length,
      ),
      note: "Të përfunduara ose të kufizuara",
    });

  /* The oldest items of every queue, each a way to its record. */
  const work: WorkItem[] = [];
  if (can("applications"))
    for (const row of pendingApplications)
      work.push({
        id: `application-${row.id}`,
        title: personName(row.first_name, row.last_name, row.reference_number),
        detail: row.submitted_at
          ? `${municipalityName(row.assigned_center_id, row.municipality || "Pa Qendër")} · dorëzuar ${relativeDay(row.submitted_at, now)}`
          : municipalityName(row.assigned_center_id, row.municipality || "Pa Qendër"),
        state: applicationState(row.status),
        icon: "clipboard",
        target: "applications",
        verb: role === "coordinator" ? "Shqyrto" : "Hap",
        sortKey: row.submitted_at ?? 0,
        open: { id: row.id, reference: row.reference_number },
      });
  if (can("activations"))
    for (const row of pendingActivations)
      work.push({
        id: `activation-${row.id}`,
        title: personName(row.first_name, row.last_name, row.member_number),
        detail: `${row.member_number} · kërkuar ${relativeDay(row.created_at, now)}`,
        state: activationState(row.status),
        icon: "key",
        target: "activations",
        verb: role === "coordinator" ? "Shqyrto" : "Hap",
        sortKey: row.created_at,
      });
  if (can("privacy"))
    for (const row of openPrivacy) {
      const deadline = privacyDeadline(row.status, row.due_at, now);
      work.push({
        id: `privacy-${row.id}`,
        title: `${privacyTypeLabel(row.request_type)} · ${row.reference_number}`,
        detail: deadline.overdue
          ? `Afati kaloi më ${formatDate(row.due_at, "short")}`
          : `Afati: ${formatDate(row.due_at, "short")}`,
        state: deadline.overdue ? { label: "Me vonesë", tone: "danger" } : privacyState(row.status),
        icon: "shield",
        target: "privacy",
        verb: role === "privacy" ? "Trajto" : "Hap",
        sortKey: row.due_at,
      });
    }
  if (can("suggestions"))
    for (const row of waitingIdeas)
      work.push({
        id: `idea-${row.id}`,
        title: row.title,
        detail: `${row.category} · dërguar ${relativeDay(row.created_at ?? row.updated_at, now)}`,
        state: suggestionState(row.status),
        icon: "lightbulb",
        target: "suggestions",
        verb: "Hap",
        sortKey: row.created_at ?? row.updated_at,
      });
  work.sort((left, right) => left.sortKey - right.sortKey);
  const shownWork = work.slice(0, 6);
  // Only the oldest pending applications are read for this list, so their total comes from the
  // counters, not from the length of the list.
  const waitingTotal = work.length - (can("applications") ? pendingApplications.length - pendingTotal : 0);

  /* The applications of the role by state, the waiting states drawn in the series colour. */
  const statusRows: BarRow[] = [];
  if (can("applications")) {
    const byLabel = new Map<string, BarRow>();
    const codes = Object.keys(APPLICATION_STATES);
    for (const row of data.applicationCounts) if (!codes.includes(row.status)) codes.push(row.status);
    for (const code of codes) {
      const count = Number(data.applicationCounts.find((row) => row.status === code)?.record_count ?? 0);
      if (!count) continue;
      const label = applicationState(code).label;
      const current = byLabel.get(label);
      if (current) current.value += count;
      else
        byLabel.set(label, {
          key: code,
          label,
          value: count,
          emphasis: PENDING_APPLICATION_STATES.includes(code),
        });
    }
    statusRows.push(...byLabel.values());
  }

  /* How long the requests the role can answer have waited, from the lists of their modules. */
  const ageSources = [
    can("activations") ? "aktivizime" : "",
    can("suggestions") ? "ide" : "",
    can("privacy") ? "kërkesa privatësie" : "",
  ].filter(Boolean);
  const waiting = [
    ...(can("activations") ? pendingActivations.map((row) => row.created_at) : []),
    ...(can("suggestions") ? waitingIdeas.map((row) => row.created_at ?? row.updated_at) : []),
    ...(can("privacy") ? openPrivacy.map((row) => row.created_at) : []),
  ];
  const ageRows: BarRow[] = AGE_BANDS.map((band) => ({
    key: band.key,
    label: band.label,
    value: waiting.filter((at) => {
      const days = daysBetween(at, now);
      return days >= band.from && days <= band.to;
    }).length,
  }));
  const ageNote = ageSources.join(", ").replace(/, ([^,]*)$/, " dhe $1");
  const showCharts = role !== "finance" && (can("applications") || can("events") || ageSources.length > 0);

  const recentContributions = role === "finance" ? data.contributions.slice(0, 6) : [];
  const recentAudits = data.audits.slice(0, 6);
  const today = formatDate(now, "weekday");
  const writes = role === "auditor" ? "Lexim dhe lirim rezultatesh" : "Shkruan sipas lejeve të rolit";

  return (
    <div className="admin-dashboard-view">
      <section className="dash-welcome" aria-labelledby="dash-role">
        <div className="dash-welcome-text">
          <p className="dash-today">{today.charAt(0).toUpperCase() + today.slice(1)}</p>
          <h2 id="dash-role">{roleLabel}</h2>
          <p className="dash-role-note">{roleDescription}</p>
          <ul className="dash-chips" aria-label="Fusha dhe lejet e rolit">
            <li>
              <ShellIcon name="pin" size={16} />
              <span className="sr-only">Fusha e rolit: </span>
              {scopeLabel}
            </li>
            <li>
              <ShellIcon name={role === "auditor" ? "eye" : "pencil"} size={16} />
              {writes}
            </li>
          </ul>
        </div>
        <Art name="qendra" className="dash-welcome-art" eager sizes="(max-width: 760px) 100vw, 420px" />
      </section>

      {queues.length > 0 && (
        <section className="dash-section">
          <SectionHead title="Puna në pritje" icon="inbox" />
          <div className="queue-tiles">
            {queues.map((queue) => (
              <button
                type="button"
                key={queue.id}
                className={["queue-tile", queue.count ? "" : "clear", queue.alert ? "alert" : ""]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => onNavigate(queue.id)}
              >
                <span className="queue-icon">
                  <ShellIcon name={queue.icon} size={20} />
                </span>
                <span className="queue-text">
                  <strong>{formatNumber(queue.count)}</strong>
                  <span>{queue.label}</span>
                  <small>
                    {queue.count ? null : <ShellIcon name="check" size={14} />}
                    {queue.detail}
                  </small>
                </span>
                <span className="queue-go">
                  <ShellIcon name="arrowRight" size={18} />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {totals.length > 0 && (
        <section className="figure-row stat-tiles" aria-label="Totalet e rolit">
          {totals.map((item) => (
            <button
              type="button"
              key={`${item.id}-${item.label}`}
              className="figure"
              onClick={() => onNavigate(item.id)}
            >
              <span className="figure-icon">
                <ShellIcon name={item.icon} size={18} />
              </span>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
              <small>{item.note}</small>
            </button>
          ))}
        </section>
      )}

      {showCharts && (
        <section className="dash-section">
          <SectionHead title="Pasqyra" icon="chart" />
          <div className="viz-grid">
            {can("applications") && (
              <BarChart
                title="Aplikimet sipas statusit"
                note="Të gjitha aplikimet brenda fushës së rolit"
                unit="aplikime"
                valueHead="Aplikime"
                rows={statusRows}
                legend={[
                  { label: "Presin vendim", tone: "series" },
                  { label: "Të vendosura", tone: "context" },
                ]}
                empty="Ende nuk ka aplikime."
              />
            )}
            {can("events") && (
              <WeekColumns
                title="Ngjarjet në javët e ardhshme"
                note="Sipas javës kur mbahen, pa të anuluarat"
                now={now}
                weeks={EVENT_WEEKS}
                names={["Të publikuara", "Drafte"]}
                items={data.adminEvents
                  .filter((row) => row.status === "published" || row.status === "draft")
                  .map((row) => ({ at: row.event_date, second: row.status === "draft" }))}
                empty="Asnjë ngjarje në këto javë."
              />
            )}
            {ageSources.length > 0 && (
              <BarChart
                title="Sa kohë presin kërkesat"
                note={`${ageNote.charAt(0).toUpperCase()}${ageNote.slice(1)} pa përgjigje, sipas ditëve`}
                unit="kërkesa"
                valueHead="Kërkesa"
                rows={ageRows}
                empty="Asnjë kërkesë nuk pret tani."
              />
            )}
          </div>
        </section>
      )}

      <div className="dashboard-columns">
        <section className="admin-panel dashboard-work">
          {role === "finance" ? (
            <>
              <SectionHead title="Kontributet e fundit" icon="banknote">
                <button type="button" className="admin-button" onClick={() => onNavigate("finance")}>
                  Hap financat
                  <ShellIcon name="arrowRight" size={16} />
                </button>
              </SectionHead>
              {recentContributions.length ? (
                <ul className="work-list">
                  {recentContributions.map((row) => (
                    <li key={row.transaction_reference}>
                      <span className="work-icon">
                        <ShellIcon name="banknote" size={18} />
                      </span>
                      <div>
                        <strong>{formatCents(row.amount_cents, { cents: "always" })}</strong>
                        <small>
                          {paymentTypeLabel(row.payment_type)} · {row.transaction_reference} ·{" "}
                          {formatDate(row.created_at, "short")}
                        </small>
                      </div>
                      <StatePill state={contributionState(row.status)} />
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState art="stenda" title="Ende nuk ka kontribute." compact />
              )}
            </>
          ) : (
            <>
              <SectionHead
                title="Më të vjetrat në radhë"
                icon="clock"
                note={
                  waitingTotal > shownWork.length
                    ? `${formatNumber(waitingTotal)} çështje presin; këtu janë më të vjetrat.`
                    : undefined
                }
              />
              {shownWork.length ? (
                <ul className="work-list">
                  {shownWork.map((item) => (
                    <li key={item.id}>
                      <span className="work-icon">
                        <ShellIcon name={item.icon} size={18} />
                      </span>
                      <div>
                        <strong>{item.title}</strong>
                        <small>{item.detail}</small>
                      </div>
                      <StatePill state={item.state} />
                      <button
                        type="button"
                        className="admin-button"
                        onClick={() => onNavigate(item.target, item.open)}
                      >
                        {item.verb}
                        <span className="sr-only">: {item.title}</span>
                        <ShellIcon name="arrowRight" size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState art="mbremja" title="Asgjë nuk pret veprim tani." compact />
              )}
            </>
          )}
        </section>

        <section className="admin-panel dashboard-activity">
          <SectionHead title="Veprimet e fundit" icon="activity">
            {can("security") && (
              <button type="button" className="admin-button" onClick={() => onNavigate("security")}>
                Hap auditin
                <ShellIcon name="arrowRight" size={16} />
              </button>
            )}
          </SectionHead>
          {recentAudits.length ? (
            <ul className="activity-list">
              {recentAudits.map((entry) => (
                <li key={entry.id}>
                  <span className="activity-icon">
                    <ShellIcon name={auditIcon(entry.action)} size={16} />
                  </span>
                  <div>
                    <strong>{auditActionLabel(entry.action)}</strong>
                    <small>
                      {entry.target_label
                        ? `${auditTargetLabel(entry.target_type)} · ${entry.target_label}`
                        : auditTargetLabel(entry.target_type)}{" "}
                      ·{" "}
                      <time dateTime={new Date(entry.created_at).toISOString()}>
                        {formatDateTime(entry.created_at, "short")}
                      </time>
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              art="ideja"
              title={role === "auditor" ? "Ende asnjë veprim në gjurmë." : "Ende asnjë veprim yti."}
              compact
            />
          )}
        </section>
      </div>
    </div>
  );
}
