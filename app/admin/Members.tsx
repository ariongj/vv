"use client";

import { useState } from "react";
import { formatDate, formatDateTime } from "@/lib/format";
import { memberState, municipalityName, personName, unitName } from "./adminText";
import type { AdminReload, ApiMember, ListPage } from "./adminTypes";
import {
  AdminTable,
  Notice,
  Pagination,
  RecordFacts,
  RecordName,
  StatePill,
  TableToolbar,
  type Column,
} from "./AdminUi";

const FILTERS = [
  { id: "all", label: "Të gjithë" },
  { id: "active", label: "Aktivë" },
  { id: "suspended", label: "Pezulluar" },
  { id: "inactive", label: "Joaktivë" },
];

/** What the server keeps of a member search: letters, digits, spaces and dashes. */
function memberSearch(text: string) {
  return text
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, " ")
    .slice(0, 50);
}

/*
 * The register of members within the role's Centers. A member only appears
 * here after a person approved the application or verified an activation.
 */
export function Members({
  rows,
  page,
  onLoad,
  onOpenApplication,
}: {
  rows: ApiMember[];
  page: ListPage;
  onLoad: AdminReload;
  /** Opens the member's application, where its status is decided. */
  onOpenApplication?: (target: { id: string; reference: string }) => void;
}) {
  // The chip, the search and the order change only once their list has arrived.
  const [status, setStatus] = useState(page.status || "all");
  const [order, setOrder] = useState(page.order || "newest");
  const [query, setQuery] = useState(page.query || "");
  const [applied, setApplied] = useState(page.query || "");
  const [searchProblem, setSearchProblem] = useState("");
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [opened, setOpened] = useState("");

  async function read(next: {
    status?: string;
    query?: string;
    order?: string;
    cursors?: Array<string | null>;
  }) {
    const nextStatus = next.status ?? status;
    const nextQuery = next.query ?? applied;
    const nextOrder = next.order ?? order;
    const nextCursors = next.cursors ?? [null];
    setLoading(true);
    setListError("");
    const ok = await onLoad({
      memberStatus: nextStatus,
      memberQuery: nextQuery,
      memberOrder: nextOrder,
      memberCursor: nextCursors[nextCursors.length - 1],
    });
    setLoading(false);
    if (ok) {
      setStatus(nextStatus);
      setApplied(nextQuery);
      setOrder(nextOrder);
      setCursors(nextCursors);
      setOpened("");
    } else
      setListError(
        "Lista e anëtarëve nuk u rifreskua. Rreshtat më poshtë janë ende ata të mëparshmit. Kontrollo lidhjen dhe provo përsëri.",
      );
  }

  function submitSearch() {
    const normalized = memberSearch(query);
    if (query.trim() && !normalized) {
      setSearchProblem(
        `Kërko me numrin e anëtarësisë, emrin ose mbiemrin: shkronja, shifra ose vizë.${applied ? ` Lista tregon ende rezultatet për «${applied}».` : ""}`,
      );
      return;
    }
    setSearchProblem("");
    void read({ query: query.trim().replace(/\s+/g, " ") });
  }

  const columns: Column<ApiMember>[] = [
    {
      id: "member",
      header: "Anëtari",
      primary: true,
      width: "minmax(220px, 2fr)",
      cell: (row) => (
        <RecordName
          name={personName(row.first_name, row.last_name, "Pa emër")}
          note={row.membership_number}
        />
      ),
    },
    { id: "center", header: "Qendra", cell: (row) => municipalityName(row.local_center_id) },
    {
      id: "point",
      header: "Pika",
      minor: true,
      cell: (row) => unitName(row.local_point_id, "Pa Pikë"),
    },
    {
      id: "status",
      header: "Statusi",
      width: "minmax(120px, 0.7fr)",
      cell: (row) => <StatePill state={memberState(row.status)} />,
    },
    {
      id: "joined",
      header: "Anëtarësuar",
      width: "minmax(130px, 0.7fr)",
      sort: {
        direction: order === "oldest" ? "ascending" : "descending",
        disabled: loading,
        onToggle: () => void read({ order: order === "oldest" ? "newest" : "oldest" }),
      },
      cell: (row) => formatDate(row.joined_at, "short"),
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
          {opened === row.id ? "Mbyll" : "Hap"}
          <span className="sr-only"> anëtarin {row.membership_number}</span>
        </button>
      ),
    },
  ];

  const hasFilters = status !== "all" || Boolean(applied);
  return (
    <div className="members-view">
      <Notice>
        Regjistri përmban vetëm anëtarë që kanë kaluar një vendim njerëzor. Statusi ndryshohet nga vendimi për
        aplikimin, në modulin Aplikimet.
      </Notice>
      <TableToolbar
        filterLabel="Statusi i anëtarit"
        filters={FILTERS}
        filter={status}
        onFilter={(next) => {
          if (next !== status || listError) void read({ status: next });
        }}
        busy={loading}
        search={{
          label: "Kërko anëtar",
          placeholder: "Numri, emri ose mbiemri",
          value: query,
          onChange: (value) => {
            setQuery(value);
            if (searchProblem) setSearchProblem("");
          },
          onSubmit: submitSearch,
          applied,
          onClear: () => {
            setQuery("");
            setSearchProblem("");
            void read({ query: "" });
          },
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
            aria-disabled={loading || undefined}
            onClick={() => {
              if (!loading) void read({ cursors });
            }}
          >
            Provo përsëri
          </button>
        </div>
      )}
      <AdminTable
        caption="Regjistri i anëtarëve"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        busy={loading}
        detail={(row) =>
          opened === row.id ? (
            <>
              <RecordFacts
                facts={[
                  ["Numri i anëtarësisë", row.membership_number],
                  ["Emri dhe mbiemri", personName(row.first_name, row.last_name, "Pa emër")],
                  ["Qendra", unitName(row.local_center_id, "Pa Qendër")],
                  ["Pika", unitName(row.local_point_id, "Pa Pikë")],
                  ["Anëtarësuar", formatDateTime(row.joined_at)],
                  ["Ndryshimi i fundit", formatDateTime(row.updated_at)],
                  ["Aplikimi", row.application_reference || "Anëtar i regjistrit të vjetër, pa aplikim"],
                ]}
              />
              <MemberApplicationLink row={row} onOpenApplication={onOpenApplication} />
            </>
          ) : null
        }
        empty={
          <>
            <strong>
              {hasFilters ? "Asnjë anëtar nuk përputhet me këtë kërkim." : "Regjistri është ende bosh."}
            </strong>
            <p>
              {applied
                ? `Nuk u gjet asnjë anëtar me numër, emër ose mbiemër që fillon me «${applied}».`
                : hasFilters
                  ? "Asnjë anëtar me këtë status brenda fushës së rolit."
                  : "Anëtarët shfaqen këtu pasi të aprovohet aplikimi i tyre."}
            </p>
            {hasFilters && (
              <button
                type="button"
                className="admin-button"
                onClick={() => {
                  setQuery("");
                  setSearchProblem("");
                  void read({ status: "all", query: "" });
                }}
              >
                Shfaq të gjithë anëtarët
              </button>
            )}
          </>
        }
      />
      {rows.length > 0 && (
        <Pagination
          nouns={["anëtar", "anëtarë"]}
          shown={rows.length}
          limit={page.limit}
          hasPrevious={cursors.length > 1}
          hasNext={page.hasMore}
          busy={loading}
          onPrevious={() => void read({ cursors: cursors.slice(0, -1) })}
          onNext={() => void read({ cursors: [...cursors, page.nextCursor] })}
        />
      )}
    </div>
  );
}

/** Where a member's status is decided: the application, or nowhere in the console for the old register. */
function MemberApplicationLink({
  row,
  onOpenApplication,
}: {
  row: ApiMember;
  onOpenApplication?: (target: { id: string; reference: string }) => void;
}) {
  const id = row.application_id;
  const reference = row.application_reference;
  if (!id || !reference)
    return (
      <p className="detail-note">
        Ky anëtar është nga regjistri i vjetër dhe nuk ka aplikim, prandaj statusi i tij nuk ndryshohet nga
        konsola.
      </p>
    );
  if (!onOpenApplication) return null;
  return (
    <div className="detail-actions">
      <button type="button" className="admin-button" onClick={() => onOpenApplication({ id, reference })}>
        Hap aplikimin {reference}
      </button>
      <p>Pezullimi, rikthimi dhe tërheqja vendosen te aplikimi, me arsye të shkruar.</p>
    </div>
  );
}
