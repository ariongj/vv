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
export function Members({ rows, page, onLoad }: { rows: ApiMember[]; page: ListPage; onLoad: AdminReload }) {
  const [status, setStatus] = useState(page.status || "all");
  const [query, setQuery] = useState(page.query || "");
  const [applied, setApplied] = useState(page.query || "");
  const [searchProblem, setSearchProblem] = useState("");
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [opened, setOpened] = useState("");

  async function read(nextStatus: string, nextQuery: string, nextCursors: Array<string | null>) {
    setLoading(true);
    setListError("");
    const ok = await onLoad({
      memberStatus: nextStatus,
      memberQuery: nextQuery,
      memberCursor: nextCursors[nextCursors.length - 1],
    });
    setLoading(false);
    if (ok) {
      setCursors(nextCursors);
      setOpened("");
    } else setListError("Lista e anëtarëve nuk u rifreskua. Kontrollo lidhjen dhe provo përsëri.");
  }

  function submitSearch() {
    const normalized = memberSearch(query);
    if (query.trim() && !normalized) {
      setSearchProblem("Kërko me numrin e anëtarësisë, emrin ose mbiemrin: shkronja, shifra ose vizë.");
      return;
    }
    setSearchProblem("");
    setApplied(normalized);
    void read(status, normalized, [null]);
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
      width: "minmax(120px, 0.7fr)",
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
          setStatus(next);
          void read(next, applied, [null]);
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
            setApplied("");
            setSearchProblem("");
            void read(status, "", [null]);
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
            disabled={loading}
            onClick={() => void read(status, applied, cursors)}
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
                  setStatus("all");
                  setQuery("");
                  setApplied("");
                  void read("all", "", [null]);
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
          noun="anëtarë"
          shown={rows.length}
          limit={page.limit}
          hasPrevious={cursors.length > 1}
          hasNext={page.hasMore}
          busy={loading}
          onPrevious={() => void read(status, applied, cursors.slice(0, -1))}
          onNext={() => void read(status, applied, [...cursors, page.nextCursor])}
        />
      )}
    </div>
  );
}
