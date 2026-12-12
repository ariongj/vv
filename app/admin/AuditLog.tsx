"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { localToday } from "@/lib/birth-date";
import { downloadText } from "@/lib/download-text";
import { formatDate, formatDateTime, formatNumber, formatTime } from "@/lib/format";
import { adminRead } from "./adminApi";
import { AUDIT_AREAS, auditActionLabel, auditDetails, auditTargetLabel } from "./adminText";
import type { AdminRole, AuditEntry } from "./adminTypes";
import {
  AdminTable,
  ModuleFailure,
  ModuleLoading,
  RecordFacts,
  RecordName,
  SectionHead,
  TableToolbar,
  type Column,
} from "./AdminUi";

type AuditPage = { entries?: AuditEntry[]; nextCursor?: string | null; checkedAt?: number };

const LOAD_FAILED = "Gjurma e auditit nuk u lexua. Provo përsëri.";

/** One CSV cell: quoted, with quotes doubled, so commas and line breaks stay inside it. */
function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

/*
 * The audit trail as a person reads it: what happened, to what and when, in
 * words. The auditor reads the whole console; every other role reads its own
 * actions. The loaded entries can be saved as a CSV file.
 */
export function AuditLog({ role }: { role: AdminRole }) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [area, setArea] = useState("all");
  const [query, setQuery] = useState("");
  const [applied, setApplied] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [checkedAt, setCheckedAt] = useState(0);
  const [opened, setOpened] = useState("");
  const sequence = useRef(0);
  const filterText = applied || (AUDIT_AREAS.find((item) => item.id === area)?.query ?? "");

  const load = useCallback(
    async (nextCursor?: string | null) => {
      const run = ++sequence.current;
      setLoading(true);
      setError("");
      const params = new URLSearchParams({ scope: "audit", adminRole: role, query: filterText });
      if (nextCursor) params.set("cursor", nextCursor);
      const result = await adminRead<AuditPage>(params, LOAD_FAILED);
      if (run !== sequence.current) return;
      setLoading(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const page = result.data.entries ?? [];
      setEntries((current) =>
        nextCursor
          ? [...current, ...page.filter((row) => !current.some((item) => item.id === row.id))]
          : page,
      );
      setCursor(result.data.nextCursor ?? null);
      setCheckedAt(result.data.checkedAt ?? Date.now());
    },
    [role, filterText],
  );

  useEffect(() => {
    const tracker = sequence;
    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(timer);
      tracker.current += 1;
    };
  }, [load]);

  function exportLoaded() {
    const header = ["Koha", "Veprimi", "Objekti", "Identifikuesi i objektit", "Detajet"]
      .map(csvCell)
      .join(",");
    const lines = entries.map((entry) =>
      [
        formatDateTime(entry.created_at, "numeric"),
        auditActionLabel(entry.action),
        auditTargetLabel(entry.target_type),
        entry.target_id,
        auditDetails(entry.safe_metadata_json)
          .map(([label, value]) => `${label}: ${value}`)
          .join("; "),
      ]
        .map(csvCell)
        .join(","),
    );
    void downloadText(
      `auditi-${role === "auditor" ? "i-plote" : "veprimet-e-mia"}-${localToday()}.csv`,
      [header, ...lines].join("\n"),
    );
  }

  const columns: Column<AuditEntry>[] = [
    {
      id: "time",
      header: "Koha",
      width: "minmax(130px, 0.8fr)",
      cell: (entry) => (
        <time dateTime={new Date(entry.created_at).toISOString()}>
          {formatDate(entry.created_at, "short")}
          <small>{formatTime(entry.created_at)}</small>
        </time>
      ),
    },
    {
      id: "action",
      header: "Veprimi",
      primary: true,
      width: "minmax(220px, 1.6fr)",
      cell: (entry) => (
        <RecordName name={auditActionLabel(entry.action)} note={auditTargetLabel(entry.target_type)} />
      ),
    },
    {
      id: "summary",
      header: "Përmbledhje",
      minor: true,
      width: "minmax(0, 2fr)",
      cell: (entry) => {
        const details = auditDetails(entry.safe_metadata_json).slice(0, 2);
        return details.length ? (
          <span className="audit-summary">
            {details.map(([label, value]) => `${label}: ${value}`).join(" · ")}
          </span>
        ) : (
          <span className="audit-summary muted">Pa detaje të ruajtura</span>
        );
      },
    },
    {
      id: "open",
      header: "Veprimet",
      actions: true,
      cell: (entry) => (
        <button
          type="button"
          className="admin-button"
          aria-expanded={opened === entry.id}
          onClick={() => setOpened((current) => (current === entry.id ? "" : entry.id))}
        >
          {opened === entry.id ? "Mbyll" : "Detajet"}
          <span className="sr-only"> e veprimit {auditActionLabel(entry.action)}</span>
        </button>
      ),
    },
  ];

  return (
    <section className="admin-section audit-view">
      <SectionHead
        title="Gjurma e auditit"
        note={
          role === "auditor"
            ? "Të gjitha veprimet e regjistruara në konsolë dhe në portal, më e reja në krye."
            : "Veprimet e kryera nga kjo llogari. Gjurmën e plotë e lexon roli Auditim."
        }
      >
        <button type="button" className="admin-button" disabled={loading} onClick={() => void load()}>
          {loading ? "Duke lexuar…" : "Rifresko auditin"}
        </button>
        <button type="button" className="admin-button" disabled={!entries.length} onClick={exportLoaded}>
          Shkarko si CSV
        </button>
      </SectionHead>
      <TableToolbar
        filterLabel="Fusha e veprimeve"
        filters={AUDIT_AREAS.map((item) => ({ id: item.id, label: item.label }))}
        filter={applied ? "" : area}
        onFilter={(next) => {
          setApplied("");
          setQuery("");
          setArea(next);
        }}
        busy={loading}
        search={{
          label: "Kërko në gjurmë",
          placeholder: "Identifikuesi ose kodi i veprimit",
          value: query,
          onChange: setQuery,
          onSubmit: () => setApplied(query.trim().slice(0, 80)),
          applied,
          onClear: () => {
            setQuery("");
            setApplied("");
          },
        }}
      />
      {loading && !entries.length ? (
        <ModuleLoading label="Duke lexuar gjurmën e auditit…" />
      ) : error && !entries.length ? (
        <ModuleFailure
          title="Gjurma nuk u lexua."
          message={error}
          onRetry={() => void load()}
          busy={loading}
        />
      ) : (
        <AdminTable
          caption="Gjurma e auditit"
          columns={columns}
          rows={entries}
          rowKey={(entry) => entry.id}
          busy={loading}
          detail={(entry) => {
            if (opened !== entry.id) return null;
            const details = auditDetails(entry.safe_metadata_json);
            return (
              <RecordFacts
                facts={[
                  ["Koha e saktë", formatDateTime(entry.created_at, "weekday")],
                  ["Objekti", auditTargetLabel(entry.target_type)],
                  ["Identifikuesi i objektit", <code key="target">{entry.target_id}</code>],
                  ...details,
                ]}
              />
            );
          }}
          empty={
            <>
              <strong>Asnjë veprim nuk përputhet.</strong>
              <p>
                {applied
                  ? `Asnjë hyrje nuk përmban «${applied}».`
                  : area !== "all"
                    ? "Në këtë fushë nuk ka ende veprime të regjistruara."
                    : "Veprimet shfaqen këtu sapo të kryhen."}
              </p>
            </>
          }
        />
      )}
      {error && entries.length > 0 && (
        <div className="table-message failed" role="alert">
          <span>{error}</span>
          <button type="button" className="admin-button" onClick={() => void load(cursor)} disabled={loading}>
            Provo përsëri
          </button>
        </div>
      )}
      <div className="table-pagination">
        <p aria-live="polite">
          {formatNumber(entries.length)} hyrje të ngarkuara
          {cursor ? " · ka edhe të tjera" : entries.length ? " · fundi i gjurmës" : ""}
          {checkedAt ? ` · lexuar në ${formatTime(checkedAt)}` : ""}
        </p>
        {cursor && (
          <div>
            <button
              type="button"
              className="admin-button"
              disabled={loading}
              onClick={() => void load(cursor)}
            >
              Ngarko më shumë
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
