"use client";

import { formatCents, formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { privacyDeadline } from "@/lib/privacy-deadline";
import {
  PENDING_APPLICATION_STATES,
  activationState,
  applicationState,
  auditActionLabel,
  auditTargetLabel,
  contributionState,
  municipalityName,
  paymentTypeLabel,
  personName,
  privacyState,
  privacyTypeLabel,
  suggestionState,
  type StateText,
} from "./adminText";
import type { AdminData, AdminRole } from "./adminTypes";
import { SectionHead, StatePill, useNow } from "./AdminUi";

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
  target: string;
  /** What opening the item means: "Shqyrto" for a decision, "Hap" for reading. */
  verb: string;
  /** Older or more urgent work first. */
  sortKey: number;
  /** The record the button opens, where the module can open one. */
  open?: { id: string; reference: string };
};

const WAITING_IDEAS = ["submitted", "in_review"];

/*
 * The first screen of the console: the totals that matter to the active role,
 * the work that waits for it and the last recorded actions. Every number is a
 * total read from the database; nothing here is an index or a placeholder.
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

  const figures = [
    can("applications") && {
      id: "applications",
      label: "Aplikime në pritje",
      value: formatNumber(data.population.application_pending),
      note: `nga ${formatNumber(data.population.application_total)} aplikime gjithsej`,
      alert: data.population.application_pending > 0,
    },
    can("activations") && {
      id: "activations",
      label: "Aktivizime për verifikim",
      value: formatNumber(pendingActivations.length),
      note: "Lidhje llogarie me anëtarësi ekzistuese",
      alert: pendingActivations.length > 0,
    },
    can("members") && {
      id: "members",
      label: "Anëtarë në regjistër",
      value: formatNumber(data.population.demo_member_total),
      note: "Aktivë dhe të pezulluar, pa ata që kanë dalë",
    },
    can("events") && {
      id: "events",
      label: "Ngjarje të ardhshme",
      value: formatNumber(upcomingEvents.length),
      note:
        draftEvents.length === 1
          ? "Një draft pret publikimin"
          : draftEvents.length
            ? `${formatNumber(draftEvents.length)} drafte presin publikimin`
            : "Asnjë draft në pritje",
    },
    can("suggestions") && {
      id: "suggestions",
      label: "Ide për moderim",
      value: formatNumber(waitingIdeas.length),
      note: "Të reja ose në shqyrtim",
    },
    can("finance") && {
      id: "finance",
      label: "Kontribute vullnetare",
      value: formatCents(Number(data.financeSummary?.amount_cents ?? 0)),
      note:
        Number(data.financeSummary?.record_count ?? 0) === 1
          ? "Një regjistrim, i simuluar"
          : `${formatNumber(Number(data.financeSummary?.record_count ?? 0))} regjistrime, të simuluara`,
    },
    can("privacy") && {
      id: "privacy",
      label: "Kërkesa privatësie të hapura",
      value: formatNumber(openPrivacy.length),
      note: overduePrivacy.length
        ? `${formatNumber(overduePrivacy.length)} me afat të kaluar`
        : "Asnjë me afat të kaluar",
      alert: overduePrivacy.length > 0,
    },
  ].filter((item): item is Exclude<typeof item, false> => Boolean(item));

  const work: WorkItem[] = [];
  if (can("applications"))
    for (const row of (data.pendingApplications ?? data.applications).filter((item) =>
      PENDING_APPLICATION_STATES.includes(item.status),
    ))
      work.push({
        id: `application-${row.id}`,
        title: personName(row.first_name, row.last_name, row.reference_number),
        detail: `Aplikim · ${municipalityName(row.assigned_center_id, row.municipality || "Pa Qendër")} · dorëzuar më ${formatDate(row.submitted_at, "short")}`,
        state: applicationState(row.status),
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
        detail: `Aktivizim · ${row.member_number} · kërkuar më ${formatDate(row.created_at, "short")}`,
        state: activationState(row.status),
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
        detail: `Ide · ${row.category}`,
        state: suggestionState(row.status),
        target: "suggestions",
        verb: "Hap",
        sortKey: row.created_at ?? row.updated_at,
      });
  work.sort((left, right) => left.sortKey - right.sortKey);
  const shownWork = work.slice(0, 6);

  const recentContributions = role === "finance" ? data.contributions.slice(0, 6) : [];
  const recentAudits = data.audits.slice(0, 6);

  return (
    <div className="admin-dashboard-view">
      {figures.length > 0 && (
        <section className="figure-row" aria-label="Përmbledhja e rolit">
          {figures.map((item) => (
            <button
              type="button"
              key={item.id}
              className={item.alert ? "figure alert" : "figure"}
              onClick={() => onNavigate(item.id)}
            >
              <span>{item.label}</span>
              <strong>{item.value}</strong>
              <small>{item.note}</small>
            </button>
          ))}
        </section>
      )}

      <div className="dashboard-columns">
        <section className="admin-panel dashboard-work">
          {role === "finance" ? (
            <>
              <SectionHead
                title="Kontributet e fundit"
                note="Regjistrimet më të reja të regjistrit financiar."
              >
                <button type="button" className="admin-button" onClick={() => onNavigate("finance")}>
                  Hap financat
                </button>
              </SectionHead>
              {recentContributions.length ? (
                <ul className="work-list">
                  {recentContributions.map((row) => (
                    <li key={row.transaction_reference}>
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
                <div className="empty-state">
                  <strong>Ende nuk ka kontribute.</strong>
                  <p>Kontributet e simuluara nga portali i anëtarit shfaqen këtu.</p>
                </div>
              )}
            </>
          ) : (
            <>
              <SectionHead
                title="Puna në pritje"
                note={
                  work.length > shownWork.length
                    ? `${formatNumber(work.length)} çështje presin; këtu janë më të vjetrat.`
                    : "Çështjet që presin një vendim ose një përgjigje, më e vjetra në krye."
                }
              />
              {shownWork.length ? (
                <ul className="work-list">
                  {shownWork.map((item) => (
                    <li key={item.id}>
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
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="empty-state">
                  <strong>Asgjë nuk pret veprim tani.</strong>
                  <p>Aplikimet, kërkesat dhe idetë e reja shfaqen këtu sapo të dorëzohen.</p>
                </div>
              )}
            </>
          )}
        </section>

        <section className="admin-panel dashboard-activity">
          <SectionHead
            title="Veprimet e fundit"
            note={
              role === "auditor"
                ? "Gjurma e të gjithë konsolës, më e reja në krye."
                : "Veprimet e kësaj llogarie, më e reja në krye."
            }
          >
            {can("security") && (
              <button type="button" className="admin-button" onClick={() => onNavigate("security")}>
                Hap auditin
              </button>
            )}
          </SectionHead>
          {recentAudits.length ? (
            <ul className="activity-list">
              {recentAudits.map((entry) => (
                <li key={entry.id}>
                  <strong>{auditActionLabel(entry.action)}</strong>
                  <small>
                    {auditTargetLabel(entry.target_type)} ·{" "}
                    <time dateTime={new Date(entry.created_at).toISOString()}>
                      {formatDateTime(entry.created_at, "short")}
                    </time>
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty-state">
              <strong>Ende asnjë veprim i regjistruar.</strong>
              <p>Çdo vendim dhe çdo publikim ruhet në audit dhe shfaqet këtu.</p>
            </div>
          )}
        </section>
      </div>

      <section className="admin-panel dashboard-role">
        <div>
          <h2>{roleLabel}</h2>
          <p>{roleDescription}</p>
        </div>
        <dl className="record-facts">
          <div>
            <dt>Fusha e rolit</dt>
            <dd>{scopeLabel}</dd>
          </div>
          <div>
            <dt>Shkrime</dt>
            <dd>{role === "auditor" ? "Vetëm lirimi i rezultateve të votimeve" : "Sipas lejeve të rolit"}</dd>
          </div>
          {can("population") && (
            <div>
              <dt>Objektivi i kapacitetit</dt>
              <dd>
                {formatNumber(data.capacity.target_population)} rekorde · objektiv teknik, jo numër i
                verifikuar anëtarësh
              </dd>
            </div>
          )}
        </dl>
      </section>
    </div>
  );
}
