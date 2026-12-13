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

type StaffAccount = { user_id: string; email: string; display_name: string };
type AuditPage = {
  entries?: AuditEntry[];
  nextCursor?: string | null;
  checkedAt?: number;
  staff?: StaffAccount[];
  viewerId?: string;
  /** What the server let this role read: the whole log, the log of its Centers, or its own actions. */
  scope?: "all" | "centers" | "own";
};

/** Who did it, in words: a staff member by name, a member by the name on the profile, or the system. */
function actorName(entry: AuditEntry, viewerId: string) {
  if (entry.actor_user_id && entry.actor_user_id === viewerId)
    return `Ti${entry.actor_name ? ` (${entry.actor_name})` : ""}`;
  if (entry.actor_kind === "withheld") return "Anëtari";
  if (entry.actor_kind === "system" || !entry.actor_user_id) return "Sistemi";
  if (entry.actor_name) return entry.actor_name;
  return entry.actor_kind === "member" ? "Llogari anëtari pa profil" : "Llogari pa emër të ruajtur";
}
function actorNote(entry: AuditEntry, viewerId: string) {
  if (entry.actor_kind === "staff") return entry.actor_email || "Staf";
  if (entry.actor_kind === "withheld") return "Identiteti nuk shfaqet në auditim";
  if (entry.actor_user_id && entry.actor_user_id === viewerId) return "Llogaria jote";
  if (entry.actor_kind === "system" || !entry.actor_user_id) return "Veprim automatik";
  return entry.actor_kind === "member" ? "Anëtar ose aplikant" : "Ndiqe sipas identifikuesit";
}

const LOAD_FAILED = "Gjurma e auditit nuk u lexua. Provo përsëri.";

/** One CSV cell: quoted, with quotes doubled, so commas and line breaks stay inside it. */
function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

/*
 * The audit trail as a person reads it: what happened, to what and when, in
 * words. The auditor reads the whole console, or what concerns its Centers when
 * the assignment lists them; every other role reads its own actions. The loaded
 * entries can be saved as a CSV file.
 */
export function AuditLog({ role, initialQuery = "" }: { role: AdminRole; initialQuery?: string }) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [actor, setActor] = useState("");
  const [staff, setStaff] = useState<StaffAccount[]>([]);
  const [viewerId, setViewerId] = useState("");
  const [reach, setReach] = useState<AuditPage["scope"]>(role === "auditor" ? undefined : "own");
  const [cursor, setCursor] = useState<string | null>(null);
  const [area, setArea] = useState("all");
  const [query, setQuery] = useState(initialQuery);
  const [applied, setApplied] = useState(initialQuery);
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
      if (actor) params.set("actor", actor);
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
      if (result.data.staff) setStaff(result.data.staff);
      if (result.data.viewerId) setViewerId(result.data.viewerId);
      if (result.data.scope) setReach(result.data.scope);
    },
    [role, filterText, actor],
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
    const header = [
      "Koha",
      "Kryer nga",
      "Llogaria",
      "Identifikuesi i llogarisë",
      "Veprimi",
      "Objekti",
      "Referenca ose titulli",
      "Identifikuesi i objektit",
      "Detajet",
    ]
      .map(csvCell)
      .join(",");
    const lines = entries.map((entry) =>
      [
        formatDateTime(entry.created_at, "numeric"),
        actorName(entry, viewerId),
        actorNote(entry, viewerId),
        entry.actor_user_id ?? "",
        auditActionLabel(entry.action),
        auditTargetLabel(entry.target_type),
        entry.target_label ?? "",
        entry.target_id,
        auditDetails(entry.safe_metadata_json)
          .map(([label, value]) => `${label}: ${value}`)
          .join("; "),
      ]
        .map(csvCell)
        .join(","),
    );
    void downloadText(
      `auditi-${reach === "own" ? "veprimet-e-mia" : reach === "centers" ? "i-qendrave" : "i-plote"}-${localToday()}.csv`,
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
      width: "minmax(200px, 1.5fr)",
      cell: (entry) => (
        <RecordName
          name={auditActionLabel(entry.action)}
          note={
            entry.target_label
              ? `${auditTargetLabel(entry.target_type)} · ${entry.target_label}`
              : auditTargetLabel(entry.target_type)
          }
        />
      ),
    },
    {
      id: "actor",
      header: "Kryer nga",
      width: "minmax(160px, 1fr)",
      cell: (entry) => <RecordName name={actorName(entry, viewerId)} note={actorNote(entry, viewerId)} />,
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
          reach === "own"
            ? "Veprimet e kryera nga kjo llogari. Gjurmën e plotë e lexon roli Auditim."
            : reach === "centers"
              ? "Veprimet që lidhen me Qendrat e caktuara dhe me anëtarët e tyre, më e reja në krye."
              : "Të gjitha veprimet e regjistruara në konsolë dhe në portal, më e reja në krye."
        }
      >
        <button type="button" className="admin-button" disabled={loading} onClick={() => void load()}>
          {loading ? "Duke lexuar…" : "Rifresko auditin"}
        </button>
        <button type="button" className="admin-button" disabled={!entries.length} onClick={exportLoaded}>
          Shkarko si CSV
        </button>
      </SectionHead>
      {role === "auditor" && (
        <div className="audit-actor">
          <label htmlFor="audit-actor">Kryer nga</label>
          <select
            id="audit-actor"
            value={actor}
            onChange={(event) => {
              setOpened("");
              setActor(event.target.value);
            }}
          >
            <option value="">Të gjitha llogaritë</option>
            <option value="me">Vetëm unë</option>
            {staff
              .filter((item) => item.user_id !== viewerId)
              .map((item) => (
                <option key={item.user_id} value={item.user_id}>
                  {item.display_name} · {item.email}
                </option>
              ))}
            {actor && actor !== "me" && !staff.some((item) => item.user_id === actor) && (
              <option value={actor}>Llogaria e zgjedhur</option>
            )}
          </select>
        </div>
      )}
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
          placeholder: "Referenca, titulli ose identifikuesi",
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
              <>
                <RecordFacts
                  facts={[
                    ["Koha e saktë", formatDateTime(entry.created_at, "weekday")],
                    ["Kryer nga", `${actorName(entry, viewerId)} · ${actorNote(entry, viewerId)}`],
                    ["Objekti", auditTargetLabel(entry.target_type)],
                    ...(entry.target_label
                      ? ([["Referenca ose titulli", entry.target_label]] as Array<[string, string]>)
                      : []),
                    ["Identifikuesi i objektit", <code key="target">{entry.target_id}</code>],
                    ...details,
                  ]}
                />
                {role === "auditor" && entry.actor_user_id && actor !== entry.actor_user_id ? (
                  <div className="detail-actions">
                    <button
                      type="button"
                      className="admin-button"
                      onClick={() => {
                        setOpened("");
                        setActor(entry.actor_user_id === viewerId ? "me" : (entry.actor_user_id ?? ""));
                      }}
                    >
                      Shfaq vetëm veprimet e kësaj llogarie
                    </button>
                  </div>
                ) : null}
              </>
            );
          }}
          empty={
            <>
              <strong>Asnjë veprim nuk përputhet.</strong>
              <p>
                {applied
                  ? `Asnjë hyrje nuk përmban «${applied}»${actor ? " për këtë llogari" : ""}.`
                  : actor
                    ? "Kjo llogari nuk ka veprime në këtë fushë."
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
