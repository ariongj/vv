"use client";

import { useState } from "react";
import { formatDate, formatDateTime } from "@/lib/format";
import { ConfirmDialog } from "./AdminDialog";
import {
  APPLICATION_STATES,
  applicationState,
  municipalityName,
  personName,
  relativeDay,
  unitName,
} from "./adminText";
import type { AdminAction, AdminReload, ApiApplication, ListPage } from "./adminTypes";
import {
  AdminTable,
  Notice,
  Pagination,
  RecordFacts,
  RecordName,
  StatePill,
  TableToolbar,
  useNow,
  type Column,
  type FilterOption,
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
      "Aplikimi mbyllet dhe nuk mund të rihapet nga konsola. Aplikanti njoftohet dhe e lexon arsyen që shkruan këtu.",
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

/** What a coordinator may decide from each state; the server enforces the same list. */
const TRANSITIONS: Record<string, Array<{ status: string; label?: string }>> = {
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

/** The server searches references only: letters A–Z, digits and dashes, in capitals. */
function referenceSearch(text: string) {
  return text
    .trim()
    .replace(/[^a-zA-Z0-9-]/g, "")
    .slice(0, 50)
    .toUpperCase();
}

export function Applications({
  rows,
  page,
  counts,
  canAct,
  onLoad,
  action,
}: {
  rows: ApiApplication[];
  page: ListPage;
  counts: Array<{ status: string; record_count: number }>;
  canAct: boolean;
  onLoad: AdminReload;
  action: AdminAction;
}) {
  const now = useNow();
  const [filter, setFilter] = useState(page.status || "all");
  const [query, setQuery] = useState(page.query || "");
  const [applied, setApplied] = useState(page.query || "");
  const [searchProblem, setSearchProblem] = useState("");
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [opened, setOpened] = useState("");
  const [decision, setDecision] = useState<{ row: ApiApplication; decision: Decision } | null>(null);

  const total = counts.reduce((sum, row) => sum + Number(row.record_count || 0), 0);
  const countOf = (status: string) =>
    status === "all" ? total : Number(counts.find((row) => row.status === status)?.record_count ?? 0);
  const filters: FilterOption[] = FILTERS.filter(
    (item) => item.always || countOf(item.id) > 0 || filter === item.id,
  ).map((item) => ({ id: item.id, label: item.label, count: countOf(item.id) }));

  async function read(nextFilter: string, nextQuery: string, nextCursors: Array<string | null>) {
    setLoading(true);
    setListError("");
    const ok = await onLoad({
      applicationStatus: nextFilter,
      query: nextQuery,
      cursor: nextCursors[nextCursors.length - 1],
    });
    setLoading(false);
    if (ok) {
      setCursors(nextCursors);
      setOpened("");
    } else setListError("Lista nuk u rifreskua. Kontrollo lidhjen dhe provo përsëri.");
  }

  function changeFilter(next: string) {
    setFilter(next);
    void read(next, applied, [null]);
  }
  function submitSearch() {
    const normalized = referenceSearch(query);
    if (query.trim() && !normalized) {
      setSearchProblem(
        "Kërkimi bëhet sipas referencës së aplikimit, për shembull VV-QA-7K2D. Shkruaj shkronja A–Z, shifra ose vizë.",
      );
      return;
    }
    setSearchProblem("");
    setApplied(normalized);
    void read(filter, normalized, [null]);
  }
  function clearSearch() {
    setQuery("");
    setApplied("");
    setSearchProblem("");
    void read(filter, "", [null]);
  }

  function open(row: ApiApplication, status: string, label?: string) {
    const base = DECISIONS[status];
    if (!base) return;
    setDecision({ row, decision: { status, ...base, label: label ?? base.label } });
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
      cell: (row) =>
        row.submitted_at ? (
          <span>
            {formatDate(row.submitted_at, "short")}
            <small>{relativeDay(row.submitted_at, now)}</small>
          </span>
        ) : (
          "Pa datë"
        ),
    },
    {
      id: "status",
      header: "Statusi",
      width: "minmax(150px, 0.9fr)",
      cell: (row) => <StatePill state={applicationState(row.status)} />,
    },
    {
      id: "open",
      header: "Veprimet",
      actions: true,
      cell: (row) => (
        <button
          type="button"
          className="admin-button"
          aria-expanded={opened === row.id}
          onClick={() => setOpened((current) => (current === row.id ? "" : row.id))}
        >
          {opened === row.id ? "Mbyll" : canAct && TRANSITIONS[row.status] ? "Shqyrto" : "Hap"}
          <span className="sr-only"> aplikimin {row.reference_number}</span>
        </button>
      ),
    },
  ];

  const hasFilters = filter !== "all" || Boolean(applied);
  return (
    <div className="applications-view">
      {!canAct && <Notice>Pamje vetëm për lexim: vendimet për aplikimet i merr roli Koordinim.</Notice>}
      <TableToolbar
        filterLabel="Statusi i aplikimit"
        filters={filters}
        filter={filter}
        onFilter={changeFilter}
        busy={loading}
        search={{
          label: "Kërko sipas referencës",
          placeholder: "Referenca, p.sh. VV-QA-7K2D",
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
            onClick={() => void read(filter, applied, cursors)}
            disabled={loading}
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
        detail={(row) =>
          opened === row.id ? (
            <ApplicationDetail
              row={row}
              canAct={canAct}
              onDecide={(status, label) => open(row, status, label)}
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
                ? `Nuk u gjet asnjë referencë që fillon me «${applied}»${filter !== "all" ? " në këtë status" : ""}.`
                : hasFilters
                  ? "Asnjë aplikim në këtë status brenda fushës së rolit."
                  : "Aplikimet e dorëzuara nga faqja e aplikimit shfaqen këtu."}
            </p>
            {hasFilters && (
              <button
                type="button"
                className="admin-button"
                onClick={() => {
                  setFilter("all");
                  setQuery("");
                  setApplied("");
                  void read("all", "", [null]);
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
          noun="aplikime"
          shown={rows.length}
          limit={page.limit}
          hasPrevious={cursors.length > 1}
          hasNext={page.hasMore}
          busy={loading}
          onPrevious={() => void read(filter, applied, cursors.slice(0, -1))}
          onNext={() => void read(filter, applied, [...cursors, page.nextCursor])}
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

function ApplicationDetail({
  row,
  canAct,
  onDecide,
}: {
  row: ApiApplication;
  canAct: boolean;
  onDecide: (status: string, label?: string) => void;
}) {
  const transitions = TRANSITIONS[row.status] ?? [];
  return (
    <>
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
                  onClick={() => onDecide(item.status, item.label)}
                >
                  {item.label ?? base?.label}
                </button>
              );
            })}
          </div>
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
