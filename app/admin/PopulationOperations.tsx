"use client";

import { FormEvent, useId, useRef, useState } from "react";
import { formatDateTime, formatNumber, formatTime } from "@/lib/format";
import { FormErrorSummary, FormField } from "../components/FormField";
import { operationState } from "./adminText";
import type { AdminAction, CapacityConfiguration, DataOperation, PopulationCounters } from "./adminTypes";
import {
  AdminTable,
  Figure,
  Notice,
  RecordName,
  RoleHint,
  SectionHead,
  ShellIcon,
  StatePill,
  type Column,
} from "./AdminUi";

type Props = {
  capacity: CapacityConfiguration;
  population: PopulationCounters;
  operations: DataOperation[];
  canPlan: boolean;
  /** Import plans are national: a role limited to Centers neither makes nor reads them. */
  national: boolean;
  busy: boolean;
  action: AdminAction;
};

const BATCH_SIZES = [500, 1000, 2500, 5000];
const MINIMUM_ROWS = 1000;

const SCALE_CONTROLS: Array<{ title: string; detail: string; ready: boolean }> = [
  {
    title: "Indekse sipas pyetjeve reale",
    detail: "Statusi, koha dhe identifikuesi për aplikime, audit, votime dhe njoftime.",
    ready: true,
  },
  {
    title: "Faqe me kursor",
    detail: "Konsola nuk lexon dhe nuk filtron të gjithë regjistrin në shfletues.",
    ready: true,
  },
  {
    title: "Agregate operative",
    detail: "Totalet e panelit përditësohen bashkë me shkrimet, pa numërim të plotë në çdo lexim.",
    ready: true,
  },
  {
    title: "Punëtor dhe radhë për importin",
    detail: "Importi real kërkon ruajtje skedarësh, punëtor me pika rikthimi, përsëritje dhe radhë gabimesh.",
    ready: false,
  },
];

/*
 * Capacity planning for a large register. The target is an engineering
 * objective, jo numër i verifikuar anëtarësh. A plan here is a dry run (plan i
 * thatë): it stores the configuration and an audit entry and imports nothing.
 */
export function PopulationOperations({
  capacity,
  population,
  operations,
  canPlan,
  national,
  busy,
  action,
}: Props) {
  const [targetRows, setTargetRows] = useState(String(capacity.target_population));
  const [batchSize, setBatchSize] = useState(String(capacity.import_batch_size));
  const [sourceLabel, setSourceLabel] = useState("Plan sintetik i kapacitetit");
  const [problems, setProblems] = useState<{ sourceLabel?: string; targetRows?: string; batchSize?: string }>(
    {},
  );
  const [failure, setFailure] = useState("");
  const summary = useRef<HTMLDivElement>(null);
  const prefix = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setFailure("");
    const found: typeof problems = {};
    const label = sourceLabel.trim();
    const digits = targetRows.replace(/[\s.]/g, "");
    const rows = /^\d+$/.test(digits) ? Number(digits) : Number.NaN;
    if (!label) found.sourceLabel = "Shkruaj një emër që e dallon planin në histori.";
    if (!Number.isFinite(rows) || rows < MINIMUM_ROWS || rows > capacity.target_population)
      found.targetRows = `Shkruaj një numër nga ${formatNumber(MINIMUM_ROWS)} deri në ${formatNumber(capacity.target_population)}.`;
    setProblems(found);
    if (found.sourceLabel || found.targetRows) {
      window.requestAnimationFrame(() =>
        document.getElementById(`${prefix}-${found.sourceLabel ? "source" : "rows"}`)?.focus(),
      );
      return;
    }
    const result = await action(
      "population-plan",
      {
        action: "create_population_plan",
        targetRows: rows,
        batchSize: Number(batchSize),
        sourceLabel: label,
      },
      `Plani «${label}» u ruajt dhe u auditua. Asnjë e dhënë nuk u importua.`,
      { quietFailure: true },
    );
    if (!result.ok) {
      // A refusal about one field is shown beside that field.
      const field =
        result.field === "sourceLabel" || result.field === "targetRows" || result.field === "batchSize"
          ? result.field
          : null;
      if (field) {
        setProblems({ [field]: result.error });
        const target = { sourceLabel: "source", targetRows: "rows", batchSize: "batch" }[field];
        window.requestAnimationFrame(() => document.getElementById(`${prefix}-${target}`)?.focus());
        return;
      }
      setFailure(result.error);
      window.requestAnimationFrame(() => summary.current?.focus());
    }
  }

  const columns: Column<DataOperation>[] = [
    {
      id: "plan",
      header: "Plani",
      primary: true,
      width: "minmax(220px, 2fr)",
      cell: (row) => (
        <RecordName
          name={row.source_label}
          note={row.dry_run ? "Plan i thatë, pa të dhëna" : "Operacion me të dhëna"}
        />
      ),
    },
    {
      id: "rows",
      header: "Rreshta",
      align: "end",
      width: "minmax(100px, 0.7fr)",
      cell: (row) => formatNumber(row.target_rows),
    },
    {
      id: "batch",
      header: "Pako",
      align: "end",
      minor: true,
      width: "minmax(80px, 0.5fr)",
      cell: (row) => formatNumber(row.batch_size),
    },
    {
      id: "status",
      header: "Statusi",
      width: "minmax(130px, 0.8fr)",
      cell: (row) => <StatePill state={operationState(row.status)} />,
    },
    {
      id: "created",
      header: "Krijuar",
      width: "minmax(150px, 1fr)",
      cell: (row) => formatDateTime(row.created_at, "short"),
    },
  ];

  return (
    <div className="population-view">
      <section className="figure-row" aria-label="Totalet e regjistrit">
        <Figure
          label="Aplikime gjithsej"
          icon="layers"
          value={formatNumber(population.application_total)}
          note="Nga agregati, pa numërim të tabelës"
        />
        <Figure
          label="Aplikime në pritje"
          icon="clipboard"
          value={formatNumber(population.application_pending)}
          note="Për vendim njerëzor"
        />
        <Figure
          label="Anëtarë në regjistër"
          icon="users"
          value={formatNumber(population.demo_member_total)}
          note="Të dhëna provash"
        />
        <Figure
          label="Totalet u përditësuan"
          icon="refresh"
          value={population.updated_at ? formatTime(population.updated_at) : "Pa të dhëna"}
          note={population.updated_at ? formatDateTime(population.updated_at, "short") : "Ende pa shkrime"}
        />
      </section>

      <Notice title={`Objektivi i kapacitetit: ${formatNumber(capacity.target_population)} rekorde.`}>
        Objektiv teknik për provat e ngarkesës, jo numër i verifikuar votuesish, anëtarësh ose mbështetësish.
        Pako maksimale {formatNumber(capacity.import_batch_size)}; seanca votimi njëkohësisht deri në{" "}
        {formatNumber(capacity.peak_ballot_sessions)}.
      </Notice>

      <div className="population-columns">
        <section className="admin-panel">
          <SectionHead
            title="Gatishmëria për shkallë"
            icon="activity"
            note="Çfarë është gati dhe çfarë mungon para një importi real."
          />
          <ul className="readiness-list">
            {SCALE_CONTROLS.map((item) => (
              <li key={item.title}>
                <div>
                  <strong>{item.title}</strong>
                  <small>{item.detail}</small>
                </div>
                <StatePill
                  state={
                    item.ready ? { label: "Aktive", tone: "success" } : { label: "Mungon", tone: "warning" }
                  }
                />
              </li>
            ))}
          </ul>
        </section>

        {!national ? (
          <section className="admin-panel population-plan-form">
            <SectionHead title="Plan i thatë importi" icon="database" />
            <RoleHint icon="pin">
              Planet e importit janë kombëtare; ky caktim punon brenda Qendrave të veta dhe nuk i krijon e nuk
              i lexon.
            </RoleHint>
          </section>
        ) : (
          <form className="admin-panel admin-form population-plan-form" onSubmit={submit} noValidate>
            <SectionHead
              title="Plan i thatë importi"
              icon="database"
              note="Ruhet konfigurimi dhe hyrja në audit; nuk importohet asnjë rresht."
            />
            <FormErrorSummary
              title="Plani nuk u ruajt."
              problems={failure ? [{ message: failure }] : []}
              summaryRef={summary}
            />
            <FormField
              label="Emri i planit"
              required
              id={`${prefix}-source`}
              error={problems.sourceLabel}
              className="wide"
            >
              {(control) => (
                <input
                  {...control}
                  value={sourceLabel}
                  maxLength={100}
                  disabled={!canPlan}
                  onChange={(event) => setSourceLabel(event.target.value)}
                />
              )}
            </FormField>
            <FormField
              label="Rreshta të synuar"
              required
              id={`${prefix}-rows`}
              error={problems.targetRows}
              hint={`Nga ${formatNumber(MINIMUM_ROWS)} deri në ${formatNumber(capacity.target_population)}.`}
            >
              {(control) => (
                <input
                  {...control}
                  inputMode="numeric"
                  value={targetRows}
                  disabled={!canPlan}
                  onChange={(event) => setTargetRows(event.target.value)}
                />
              )}
            </FormField>
            <FormField label="Madhësia e pakos" required id={`${prefix}-batch`} error={problems.batchSize}>
              {(control) => (
                <select
                  {...control}
                  value={batchSize}
                  disabled={!canPlan}
                  onChange={(event) => setBatchSize(event.target.value)}
                >
                  {BATCH_SIZES.map((value) => (
                    <option value={value} key={value}>
                      {formatNumber(value)} rreshta
                    </option>
                  ))}
                </select>
              )}
            </FormField>
            <div className="admin-form-actions">
              {canPlan ? (
                <button type="submit" className="admin-button primary" disabled={busy}>
                  <ShellIcon name="check" size={16} />
                  {busy ? "Duke ruajtur…" : "Ruaj planin e thatë"}
                </button>
              ) : (
                <p className="detail-note">Planet i krijon roli Koordinim.</p>
              )}
            </div>
          </form>
        )}
      </div>

      {national && (
        <section className="admin-section">
          <SectionHead
            title="Planet e ruajtura"
            icon="layers"
            note="Çdo plan ruhet me rolin që e krijoi dhe hyrjen e tij në audit."
          />
          <AdminTable
            caption="Planet e të dhënave"
            columns={columns}
            rows={operations}
            rowKey={(row) => row.id}
            emptyArt="ideja"
            empty={
              <>
                <strong>Ende nuk ka plane.</strong>
                <p>Një plan i thatë provon rrjedhën e importit pa importuar të dhëna.</p>
              </>
            }
          />
        </section>
      )}
    </div>
  );
}
