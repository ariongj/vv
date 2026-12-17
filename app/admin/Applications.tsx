"use client";

import { useEffect, useRef, useState } from "react";
import { formatDate, formatDateTime } from "@/lib/format";
import { ConfirmDialog } from "./AdminDialog";
import { adminRead } from "./adminApi";
import {
  APPLICATION_STATES,
  PENDING_APPLICATION_STATES,
  applicationState,
  municipalityName,
  personName,
  relativeDay,
  unitName,
} from "./adminText";
import type { AdminAction, AdminReload, ApiApplication, ApplicationStep, ListPage } from "./adminTypes";
import {
  AgeChip,
  AuditTrailLink,
  AdminTable,
  Pagination,
  RecordFacts,
  RecordName,
  RoleHint,
  RowToggle,
  ShellIcon,
  StatePill,
  TableToolbar,
  focusSoon,
  useNow,
  type Column,
  type FilterOption,
  type ShellIconName,
} from "./AdminUi";

type Decision = {
  status: string;
  label: string;
  title: string;
  confirm: string;
  explain: string;
  reasonLabel: string;
  reasonHint: string;
  danger?: boolean;
};

const DECISIONS: Record<string, Omit<Decision, "status">> = {
  under_local_review: {
    label: "Nis shqyrtimin",
    title: "Nis shqyrtimin e aplikimit",
    confirm: "Nis shqyrtimin",
    explain: "Aplikimi kalon në shqyrtim. Aplikanti e sheh ndryshimin dhe arsyen në portalin e tij.",
    reasonLabel: "Arsyeja publike",
    reasonHint: "Aplikanti e lexon këtë tekst.",
  },
  additional_information_requested: {
    label: "Kërko informata",
    title: "Kërko informata nga aplikanti",
    confirm: "Dërgo kërkesën",
    explain:
      "Aplikanti njoftohet në portal dhe sheh saktësisht çfarë i kërkohet. Aplikimi mbetet i hapur derisa të vendosësh përsëri.",
    reasonLabel: "Çfarë duhet të sqarojë ose të plotësojë aplikanti?",
    reasonHint: "Shkruaj një kërkesë të qartë; aplikanti e lexon fjalë për fjalë.",
  },
  approved: {
    label: "Aprovo",
    title: "Aprovo aplikimin",
    confirm: "Aprovo dhe krijo anëtarësinë",
    explain:
      "Krijohet anëtarësia me numër të ri dhe aplikanti njoftohet. Nëse llogaria e tij është tashmë anëtare, serveri e refuzon aprovimin.",
    reasonLabel: "Arsyeja publike e vendimit",
    reasonHint: "Aplikanti e lexon këtë tekst bashkë me vendimin.",
  },
  declined: {
    label: "Refuzo",
    title: "Refuzo aplikimin",
    confirm: "Refuzo aplikimin",
    explain:
      "Aplikimi mbyllet. Për ta rihapur duhet një koordinator tjetër, jo ti. Aplikanti njoftohet dhe e lexon arsyen që shkruan këtu.",
    reasonLabel: "Arsyeja publike e refuzimit",
    reasonHint: "Shkruaj arsyen konkrete; një refuzim pa arsye nuk pranohet.",
    danger: true,
  },
  withdrawn: {
    label: "Shëno tërheqjen",
    title: "Shëno aplikimin si të tërhequr",
    confirm: "Shëno tërheqjen",
    explain:
      "Përdore vetëm kur aplikanti e ka tërhequr vetë aplikimin. Nëse ishte anëtar, anëtarësia kalon joaktive.",
    reasonLabel: "Si dhe kur u tërhoq aplikanti?",
    reasonHint: "Aplikanti e lexon këtë tekst.",
    danger: true,
  },
  suspended: {
    label: "Pezullo",
    title: "Pezullo anëtarësinë",
    confirm: "Pezullo",
    explain: "Anëtarësia pezullohet derisa të rikthehet nga një koordinator. Anëtari njoftohet me arsyen.",
    reasonLabel: "Arsyeja publike e pezullimit",
    reasonHint: "Anëtari e lexon këtë tekst.",
    danger: true,
  },
  archived: {
    label: "Arkivo",
    title: "Arkivo aplikimin",
    confirm: "Arkivo",
    explain: "Aplikimi arkivohet dhe anëtarësia kalon joaktive. Ky vendim nuk kthehet nga konsola.",
    reasonLabel: "Arsyeja e arkivimit",
    reasonHint: "Anëtari e lexon këtë tekst.",
    danger: true,
  },
};

/** The glyph on each decision button, so the buttons are told apart before they are read. */
const DECISION_ICON: Record<string, ShellIconName> = {
  under_local_review: "eye",
  additional_information_requested: "mail",
  approved: "check",
  declined: "ban",
  withdrawn: "undo",
  suspended: "minusCircle",
  archived: "layers",
};

/** What a coordinator may decide from each state; the server enforces the same list. */
const TRANSITIONS: Record<string, Array<{ status: string; label?: string; explain?: string }>> = {
  submitted: [
    { status: "under_local_review" },
    { status: "additional_information_requested" },
    { status: "approved" },
    { status: "declined" },
  ],
  local_review: [
    { status: "under_local_review", label: "Vazhdo shqyrtimin" },
    { status: "additional_information_requested" },
    { status: "approved" },
    { status: "declined" },
  ],
  under_local_review: [
    { status: "additional_information_requested" },
    { status: "approved" },
    { status: "declined" },
  ],
  additional_information_requested: [
    { status: "under_local_review", label: "Rihap shqyrtimin" },
    { status: "approved" },
    { status: "declined" },
    { status: "withdrawn" },
  ],
  approved: [{ status: "suspended" }, { status: "withdrawn" }, { status: "archived" }],
  suspended: [
    { status: "approved", label: "Rikthe anëtarësinë" },
    { status: "withdrawn" },
    { status: "archived" },
  ],
  declined: [
    {
      status: "under_local_review",
      label: "Rihap për rishqyrtim",
      explain:
        "Aplikimi rihapet dhe kalon në shqyrtim. Rishqyrtimin e hap vetëm një koordinator që nuk e ka refuzuar vetë. Aplikanti njoftohet dhe e lexon arsyen.",
    },
  ],
};

/* A state appears as a filter only while some application is in it, so every chip leads somewhere. */
const FILTERS: Array<{ id: string; label: string; always?: boolean }> = [
  { id: "all", label: "Të gjitha", always: true },
  { id: "submitted", label: "Të reja", always: true },
  { id: "local_review", label: "Shqyrtim lokal" },
  { id: "under_local_review", label: "Në shqyrtim" },
  { id: "additional_information_requested", label: "Presin informata" },
  { id: "approved", label: "Aprovuar" },
  { id: "declined", label: "Refuzuar" },
  { id: "suspended", label: "Pezulluar" },
  { id: "withdrawn", label: "Tërhequr" },
  { id: "archived", label: "Arkivuar" },
];

/** Applications that wait for a person are read oldest first; finished ones newest first. */
const defaultOrder = (status: string) => (PENDING_APPLICATION_STATES.includes(status) ? "oldest" : "newest");

/** An application the dashboard asked to open. */
export type ApplicationTarget = { id: string; reference: string };

export function Applications({
  rows,
  page,
  counts,
  canAct,
  role,
  target,
  onTargetShown,
  onLoad,
  action,
}: {
  rows: ApiApplication[];
  page: ListPage;
  counts: Array<{ status: string; record_count: number }>;
  canAct: boolean;
  /** The role the console reads with; the decision history is read with the same role. */
  role: string;
  target?: ApplicationTarget | null;
  onTargetShown?: () => void;
  onLoad: AdminReload;
  action: AdminAction;
}) {
  const now = useNow();
  // The chip, the search and the order change only once the list for them has arrived, so what is
  // pressed always describes the rows on the screen.
  const [filter, setFilter] = useState(page.status || "all");
  const [order, setOrder] = useState(page.order || "newest");
  const [query, setQuery] = useState(page.query || "");
  const [applied, setApplied] = useState(page.query || "");
  const [searchProblem, setSearchProblem] = useState("");
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [opened, setOpened] = useState("");
  const [decision, setDecision] = useState<{ row: ApiApplication; decision: Decision } | null>(null);
  const shownTarget = useRef("");

  const total = counts.reduce((sum, row) => sum + Number(row.record_count || 0), 0);
  const countOf = (status: string) =>
    status === "all" ? total : Number(counts.find((row) => row.status === status)?.record_count ?? 0);
  const filters: FilterOption[] = FILTERS.filter(
    (item) => item.always || countOf(item.id) > 0 || filter === item.id,
  ).map((item) => ({ id: item.id, label: item.label, count: countOf(item.id) }));

  async function read(
    next: { filter?: string; query?: string; order?: string; cursors?: Array<string | null> },
    open = "",
  ) {
    const nextFilter = next.filter ?? filter;
    const nextQuery = next.query ?? applied;
    const nextOrder = next.order ?? order;
    const nextCursors = next.cursors ?? [null];
    setLoading(true);
    setListError("");
    const ok = await onLoad({
      applicationStatus: nextFilter,
      applicationOrder: nextOrder,
      query: nextQuery,
      cursor: nextCursors[nextCursors.length - 1],
    });
    setLoading(false);
    if (ok) {
      setFilter(nextFilter);
      setApplied(nextQuery);
      setOrder(nextOrder);
      setCursors(nextCursors);
      setOpened(open);
    } else
      setListError(
        "Lista nuk u rifreskua. Rreshtat më poshtë janë ende ata të mëparshmit. Kontrollo lidhjen dhe provo përsëri.",
      );
    return ok;
  }

  // The dashboard opens one application: the list is narrowed to its reference and the record opens.
  useEffect(() => {
    if (!target || shownTarget.current === target.id) return;
    shownTarget.current = target.id;
    const timer = window.setTimeout(() => {
      setQuery(target.reference);
      setSearchProblem("");
      void read({ filter: "all", query: target.reference, order: "newest" }, target.id).then((ok) => {
        if (ok) focusSoon(`application-${target.id}-state`, `application-${target.id}-open`);
        onTargetShown?.();
      });
    }, 0);
    return () => window.clearTimeout(timer);
    // Only a new target starts this; the read uses the state of that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  function changeFilter(next: string) {
    if (next === filter && !listError) return;
    void read({ filter: next, order: defaultOrder(next) });
  }
  function submitSearch() {
    const typed = query.trim().replace(/\s+/g, " ");
    if (typed && !/[\p{L}\p{N}]/u.test(typed)) {
      setSearchProblem(
        `Shkruaj emrin, mbiemrin ose referencën e aplikimit, për shembull Arta ose APL-QA-7K2D.${applied ? ` Lista tregon ende rezultatet për «${applied}».` : ""}`,
      );
      return;
    }
    setSearchProblem("");
    void read({ query: typed });
  }
  function clearSearch() {
    setQuery("");
    setSearchProblem("");
    void read({ query: "" });
  }

  function open(row: ApiApplication, status: string, label?: string, explain?: string) {
    const base = DECISIONS[status];
    if (!base) return;
    setDecision({
      row,
      decision: { status, ...base, label: label ?? base.label, explain: explain ?? base.explain },
    });
  }

  /** After a decision: the record's new state, or the application that took its place in the list. */
  function afterDecision(row: ApiApplication) {
    const index = rows.findIndex((item) => item.id === row.id);
    const neighbours = [rows[index + 1], rows[index - 1]]
      .filter(Boolean)
      .map((item) => `application-${item.id}-open`);
    focusSoon(`application-${row.id}-state`, ...neighbours, "applications-filter");
  }

  const columns: Column<ApiApplication>[] = [
    {
      id: "applicant",
      header: "Aplikanti",
      primary: true,
      width: "minmax(220px, 2fr)",
      cell: (row) => (
        <RecordName
          name={personName(row.first_name, row.last_name, "Pa emër në profil")}
          note={row.reference_number}
        />
      ),
    },
    {
      id: "center",
      header: "Qendra",
      cell: (row) => municipalityName(row.assigned_center_id, row.municipality || "Pa Qendër"),
    },
    {
      id: "submitted",
      header: "Dorëzuar",
      width: "minmax(130px, 0.8fr)",
      sort: {
        direction: order === "oldest" ? "ascending" : "descending",
        disabled: loading,
        onToggle: () => void read({ order: order === "oldest" ? "newest" : "oldest" }),
      },
      cell: (row) =>
        row.submitted_at ? (
          <span className="date-cell">
            {formatDate(row.submitted_at, "short")}
            {PENDING_APPLICATION_STATES.includes(row.status) ? (
              <AgeChip>{relativeDay(row.submitted_at, now)}</AgeChip>
            ) : (
              <small>{relativeDay(row.submitted_at, now)}</small>
            )}
          </span>
        ) : (
          "Pa datë"
        ),
    },
    {
      id: "status",
      header: "Statusi",
      width: "minmax(150px, 0.9fr)",
      cell: (row) =>
        row.answered_at ? (
          <span className="state-with-note">
            <StatePill state={applicationState(row.status)} />
            <small>Aplikanti u përgjigj {relativeDay(row.answered_at, now).toLowerCase()}</small>
          </span>
        ) : (
          <StatePill state={applicationState(row.status)} />
        ),
    },
    {
      id: "open",
      header: "Veprimet",
      actions: true,
      cell: (row) => (
        <RowToggle
          id={`application-${row.id}-open`}
          expanded={opened === row.id}
          verb={canAct && TRANSITIONS[row.status] ? "Shqyrto" : "Hap"}
          record={`aplikimin ${row.reference_number}`}
          onClick={() => setOpened((current) => (current === row.id ? "" : row.id))}
        />
      ),
    },
  ];

  const hasFilters = filter !== "all" || Boolean(applied);
  return (
    <div className="applications-view">
      {!canAct && <RoleHint>Vetëm lexim: vendimet për aplikimet i merr roli Koordinim.</RoleHint>}
      <TableToolbar
        filterLabel="Statusi i aplikimit"
        filters={filters}
        filter={filter}
        onFilter={changeFilter}
        pressedId="applications-filter"
        busy={loading}
        search={{
          label: "Kërko sipas emrit, mbiemrit ose referencës",
          placeholder: "Emri, mbiemri ose referenca",
          value: query,
          onChange: (value) => {
            setQuery(value);
            if (searchProblem) setSearchProblem("");
          },
          onSubmit: submitSearch,
          applied,
          onClear: clearSearch,
        }}
      />
      {searchProblem && (
        <p className="table-message" role="alert">
          {searchProblem}
        </p>
      )}
      {listError && (
        <div className="table-message failed" role="alert">
          <span>{listError}</span>
          <button
            type="button"
            className="admin-button"
            onClick={() => void read({ cursors })}
            aria-disabled={loading || undefined}
          >
            Provo përsëri
          </button>
        </div>
      )}
      <AdminTable
        caption="Aplikimet për anëtarësi"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        busy={loading}
        emptyArt="aplikimi"
        detail={(row) =>
          opened === row.id ? (
            <ApplicationDetail
              row={row}
              canAct={canAct}
              role={role}
              onDecide={(status, label, explain) => open(row, status, label, explain)}
            />
          ) : null
        }
        empty={
          <>
            <strong>
              {hasFilters ? "Asnjë aplikim nuk përputhet me këtë kërkim." : "Ende nuk ka aplikime."}
            </strong>
            <p>
              {applied
                ? `Asnjë emër, mbiemër ose referencë nuk fillon me «${applied}»${filter !== "all" ? " në këtë status" : ""}.`
                : hasFilters
                  ? "Asnjë aplikim në këtë status brenda fushës së rolit."
                  : "Aplikimet e dorëzuara nga faqja e aplikimit shfaqen këtu."}
            </p>
            {hasFilters && (
              <button
                type="button"
                className="admin-button"
                onClick={() => {
                  setQuery("");
                  setSearchProblem("");
                  void read({ filter: "all", query: "", order: "newest" });
                }}
              >
                Shfaq të gjitha aplikimet
              </button>
            )}
          </>
        }
      />
      {rows.length > 0 && (
        <Pagination
          nouns={["aplikim", "aplikime"]}
          shown={rows.length}
          limit={page.limit}
          hasPrevious={cursors.length > 1}
          hasNext={page.hasMore}
          busy={loading}
          onPrevious={() => void read({ cursors: cursors.slice(0, -1) })}
          onNext={() => void read({ cursors: [...cursors, page.nextCursor] })}
        />
      )}
      {decision && (
        <ConfirmDialog
          title={decision.decision.title}
          subtitle={`${personName(decision.row.first_name, decision.row.last_name, "Aplikant pa emër")} · ${decision.row.reference_number}`}
          confirmLabel={decision.decision.confirm}
          danger={decision.decision.danger}
          reason={{
            label: decision.decision.reasonLabel,
            hint: decision.decision.reasonHint,
            minLength: 8,
            maxLength: 240,
          }}
          onClose={() => setDecision(null)}
          onConfirm={async (reason) => {
            const { row, decision: chosen } = decision;
            const result = await action<{ existing?: boolean }>(
              `application-${row.id}`,
              { action: "review_application", applicationId: row.id, status: chosen.status, reason },
              (data) =>
                data.existing
                  ? `Ky vendim ishte ruajtur tashmë për ${row.reference_number}.`
                  : `${row.reference_number}: ${applicationState(chosen.status).label.toLowerCase()}. Aplikanti u njoftua dhe vendimi u ruajt në audit.`,
              { quietFailure: true },
            );
            if (!result.ok && (result.code === "conflict" || result.code === "invalid_transition"))
              void onLoad();
            if (result.ok) afterDecision(row);
            return result.ok ? null : result;
          }}
        >
          <p>{decision.decision.explain}</p>
          <p className="muted">
            Gjendja tani: {applicationState(decision.row.status).label}. Pas vendimit:{" "}
            {APPLICATION_STATES[decision.decision.status]?.label ?? "gjendje e re"}.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

const STEP_NOTE: Record<string, string> = {
  additional_information_requested: "Kërkesa që lexoi aplikanti",
  declined: "Arsyeja që lexoi aplikanti",
};

/** The steps of one application, read when the record opens and again after each decision. */
function useApplicationHistory(applicationId: string, status: string, role: string) {
  const [state, setState] = useState<{
    key: string;
    steps: ApplicationStep[];
    error: string;
  }>({ key: "", steps: [], error: "" });
  const [attempt, setAttempt] = useState(0);
  const key = `${applicationId}:${status}:${attempt}`;
  useEffect(() => {
    let current = true;
    const params = new URLSearchParams({ scope: "application_history", adminRole: role, applicationId });
    void adminRead<{ history?: ApplicationStep[] }>(
      params,
      "Historia e aplikimit nuk u lexua. Provo përsëri.",
    ).then((result) => {
      if (!current) return;
      setState(
        result.ok
          ? { key, steps: result.data.history ?? [], error: "" }
          : { key, steps: [], error: result.error },
      );
    });
    return () => {
      current = false;
    };
  }, [applicationId, role, key]);
  return {
    loading: state.key !== key,
    steps: state.key === key ? state.steps : [],
    error: state.key === key ? state.error : "",
    retry: () => setAttempt((value) => value + 1),
  };
}

function ApplicationDetail({
  row,
  canAct,
  role,
  onDecide,
}: {
  row: ApiApplication;
  canAct: boolean;
  role: string;
  onDecide: (status: string, label?: string, explain?: string) => void;
}) {
  const history = useApplicationHistory(row.id, row.status, role);
  const lastRefusal = history.steps.filter((step) => step.to_status === "declined").at(-1);
  // The server refuses the same person reopening a refusal; the button is not offered to them.
  const refusedByMe = row.status === "declined" && Boolean(lastRefusal?.by_me);
  const transitions = (TRANSITIONS[row.status] ?? []).filter(
    (item) => !(refusedByMe && item.status === "under_local_review"),
  );
  return (
    <>
      <p className="detail-state" id={`application-${row.id}-state`} tabIndex={-1}>
        Gjendja tani: <StatePill state={applicationState(row.status)} />
        {row.answered_at ? (
          <span>Aplikanti u përgjigj më {formatDateTime(row.answered_at, "short")}</span>
        ) : null}
      </p>
      <RecordFacts
        facts={[
          ["Referenca", row.reference_number],
          ["Emri dhe mbiemri", personName(row.first_name, row.last_name, "Nuk është plotësuar")],
          ["Numri personal", row.personal_number_masked || "Nuk është dhënë"],
          ["Komuna", row.municipality || municipalityName(row.assigned_center_id)],
          ["Qendra", unitName(row.assigned_center_id, "Pa Qendër")],
          ["Pika", unitName(row.assigned_point_id, "Pa Pikë")],
          ...(canAct ? ([["Telefoni", row.phone || "Nuk është dhënë"]] as Array<[string, string]>) : []),
          ["Dorëzuar", row.submitted_at ? formatDateTime(row.submitted_at) : "Pa datë"],
        ]}
      />
      <AuditTrailLink query={row.reference_number} name={`aplikimin ${row.reference_number}`} />
      <h3 className="detail-heading">
        <ShellIcon name="clock" size={16} />
        Historia e aplikimit
      </h3>
      {history.loading ? (
        <p className="detail-note" role="status">
          Duke lexuar historinë…
        </p>
      ) : history.error ? (
        <div className="table-message failed" role="alert">
          <span>{history.error}</span>
          <button type="button" className="admin-button" onClick={history.retry}>
            Provo përsëri
          </button>
        </div>
      ) : history.steps.length ? (
        <ul className="record-history">
          {history.steps.map((step) => (
            <li key={step.id} className={step.is_answer ? "from-person" : undefined}>
              <div>
                <strong>
                  {step.is_answer
                    ? "Përgjigjja e aplikantit"
                    : step.from_status
                      ? `${applicationState(step.from_status).label} → ${applicationState(step.to_status).label}`
                      : applicationState(step.to_status).label}
                </strong>
                <time dateTime={new Date(step.created_at).toISOString()}>
                  {formatDateTime(step.created_at, "short")}
                  {step.by_applicant
                    ? " · nga aplikanti"
                    : step.by_me
                      ? " · nga ti"
                      : step.actor_name
                        ? ` · ${step.actor_name}`
                        : ""}
                </time>
              </div>
              {step.public_reason ? (
                <p>{step.public_reason}</p>
              ) : step.is_answer ? (
                <small>Teksti i përgjigjes shihet vetëm nga roli Koordinim.</small>
              ) : null}
              {!step.by_applicant && STEP_NOTE[step.to_status] && step.public_reason ? (
                <small>{STEP_NOTE[step.to_status]}.</small>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="detail-note">
          Ende asnjë vendim. Çdo vendim dhe çdo përgjigje e aplikantit ruhet këtu.
        </p>
      )}
      {canAct ? (
        transitions.length ? (
          <div className="detail-actions">
            {transitions.map((item) => {
              const base = DECISIONS[item.status];
              return (
                <button
                  type="button"
                  key={item.status}
                  className={`admin-button${item.status === "approved" ? " primary" : base?.danger ? " warn" : ""}`}
                  onClick={() => onDecide(item.status, item.label, item.explain)}
                >
                  <ShellIcon name={DECISION_ICON[item.status] ?? "arrowRight"} size={16} />
                  {item.label ?? base?.label}
                </button>
              );
            })}
          </div>
        ) : refusedByMe ? (
          <p className="detail-note">
            Këtë aplikim e refuzove ti. Nëse duhet rishqyrtuar, e rihap një koordinator tjetër i Qendrës.
          </p>
        ) : (
          <p className="detail-note">
            Ky aplikim është {applicationState(row.status).label.toLowerCase()} dhe nuk ka vendime të tjera në
            konsolë.
          </p>
        )
      ) : (
        <p className="detail-note">Kontakti i aplikantit nuk shfaqet për këtë rol.</p>
      )}
    </>
  );
}
