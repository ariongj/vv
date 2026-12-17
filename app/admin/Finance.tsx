"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ANNUAL_CONTRIBUTION_CEILING_EUR } from "@/app/api/demo/rules";
import { downloadText, type DownloadOutcome } from "@/lib/download-text";
import {
  dateParts,
  formatCents,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  formatTime,
} from "@/lib/format";
import { adminRead } from "./adminApi";
import { contributionState, exportTypeLabel, paymentTypeLabel } from "./adminText";
import type { AdminAction, AdminData, Contribution } from "./adminTypes";
import {
  AdminTable,
  Figure,
  Notice,
  Pagination,
  RecordFacts,
  SectionHead,
  ShellIcon,
  StatePill,
  type Column,
} from "./AdminUi";

type FinancePage = {
  contributions?: Contribution[];
  periodSummary?: { record_count: number; amount_cents: number } | null;
  nextCursor?: string | null;
  hasMore?: boolean;
  limit?: number;
};

/** The whole register, then the last twelve months in Kosovo time, newest first. */
function periodOptions(now: number) {
  const today = dateParts(now);
  const options = [{ id: "all", label: "Të gjitha periudhat" }];
  if (!today) return options;
  for (let back = 0; back < 12; back += 1) {
    const index = today.year * 12 + (today.month - 1) - back;
    const year = Math.floor(index / 12),
      month = (index % 12) + 1;
    const name = dateParts(Date.UTC(year, month - 1, 15))?.monthName ?? "";
    const label = `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
    options.push({ id: `${year}-${String(month).padStart(2, "0")}`, label });
  }
  return options;
}

type ExportResult = {
  exportId?: string;
  filename?: string;
  sha256?: string;
  content?: string;
  rowCount?: number;
  complete?: boolean;
};
type ExportRecord = ExportResult & {
  type: string;
  at: number;
  periodLabel: string;
  outcome: DownloadOutcome | "failed";
};

/** What happened to the file, in the words of the place it went: a download, or the share sheet of the iOS app. */
const OUTCOME_TEXT: Record<ExportRecord["outcome"], string> = {
  downloaded: "Shkarkimi nisi. I njëjti skedar mund të shkarkohet përsëri pa krijuar eksport të ri.",
  shared: "Skedari u hap te paneli i ndarjes. Mund ta hapësh përsëri pa krijuar eksport të ri.",
  cancelled: "Paneli i ndarjes u mbyll pa e ruajtur skedarin; hape përsëri me këtë buton.",
  failed: "Skedari nuk u shkarkua; provo përsëri me këtë buton.",
};

async function saveExport(filename: string, content: string): Promise<ExportRecord["outcome"]> {
  try {
    return await downloadText(filename, content);
  } catch {
    return "failed";
  }
}

/** The moment an export was received, read outside of rendering. */
const currentTime = () => Date.now();

/** Three files with three different contents; each says what it holds. */
const EXPORTS: Array<{ type: string; note: string }> = [
  { type: "accounting", note: "Çdo kontribut në një rresht, me referencën, shumën, llojin dhe kohën." },
  {
    type: "legal",
    note: "Numri dhe shuma sipas muajit dhe llojit, me totalin. Për raportim; nuk është dokument ligjor i verifikuar.",
  },
  {
    type: "settlements",
    note: "Totalet ditore për t'i krahasuar me bankën. Në këtë mjedis banka nuk merr asgjë, prandaj kolona e saj është zero.",
  },
];

/*
 * The register of voluntary contributions. In this environment every
 * contribution is a simulation: no money moves and no payment provider is
 * called. Exports are generated on the server, audited and downloaded here.
 */
export function Finance({
  items,
  summary,
  role,
  canExport,
  busy,
  action,
}: {
  items: Contribution[];
  summary?: AdminData["financeSummary"];
  role: string;
  canExport: boolean;
  busy: string;
  action: AdminAction;
}) {
  const [lastExport, setLastExport] = useState<ExportRecord | null>(null);
  const total = Number(summary?.amount_cents ?? 0);
  const recordCount = Number(summary?.record_count ?? 0);
  const newest = items[0];
  const [options] = useState(() => periodOptions(Date.now()));
  const periodId = useId();
  // The period, the page and the list change together, once the rows for them have arrived.
  const [period, setPeriod] = useState("all");
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [rows, setRows] = useState<Contribution[]>(items);
  const [page, setPage] = useState<FinancePage>({});
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const sequence = useRef(0);
  const periodLabel = (id: string) => options.find((item) => item.id === id)?.label ?? id;

  const read = useCallback(
    async (nextPeriod: string, nextCursors: Array<string | null>) => {
      const run = ++sequence.current;
      setLoading(true);
      setListError("");
      const params = new URLSearchParams({ scope: "finance", adminRole: role, period: nextPeriod });
      const cursor = nextCursors[nextCursors.length - 1];
      if (cursor) params.set("cursor", cursor);
      const result = await adminRead<FinancePage>(params, "Regjistri nuk u lexua. Provo përsëri.");
      if (run !== sequence.current) return;
      setLoading(false);
      if (!result.ok) {
        setListError(`${result.error} Lista më poshtë është ajo e mëparshmja.`);
        return;
      }
      setPeriod(nextPeriod);
      setCursors(nextCursors);
      setRows(result.data.contributions ?? []);
      setPage(result.data);
    },
    [role],
  );
  useEffect(() => {
    const tracker = sequence;
    const timer = window.setTimeout(() => void read("all", [null]), 0);
    return () => {
      window.clearTimeout(timer);
      tracker.current += 1;
    };
  }, [read]);

  async function generate(type: string) {
    const chosen = period;
    const result = await action<ExportResult>(
      `export-${type}`,
      { action: "generate_export", exportType: type, period: chosen },
      (data) =>
        `${exportTypeLabel(type)} për ${periodLabel(chosen).toLowerCase()} u gjenerua me ${formatNumber(data.rowCount ?? 0)} ${data.rowCount === 1 ? "kontribut" : "kontribute"} dhe u ruajt në audit.`,
    );
    if (!result.ok) return;
    const outcome =
      result.data.filename && result.data.content
        ? await saveExport(result.data.filename, result.data.content)
        : "failed";
    setLastExport({ ...result.data, type, at: currentTime(), periodLabel: periodLabel(chosen), outcome });
  }

  const periodCount = Number(page.periodSummary?.record_count ?? 0);
  const periodTotal = Number(page.periodSummary?.amount_cents ?? 0);

  const columns: Column<Contribution>[] = [
    {
      id: "reference",
      header: "Transaksioni",
      primary: true,
      width: "minmax(200px, 1.6fr)",
      cell: (row) => <span className="mono-value">{row.transaction_reference}</span>,
    },
    {
      id: "date",
      header: "Data",
      width: "minmax(150px, 1fr)",
      cell: (row) => `${formatDate(row.created_at, "short")}, ${formatTime(row.created_at)}`,
    },
    { id: "type", header: "Lloji", cell: (row) => paymentTypeLabel(row.payment_type) },
    {
      id: "amount",
      header: "Shuma",
      align: "end",
      width: "minmax(110px, 0.7fr)",
      cell: (row) => <strong>{formatCents(row.amount_cents, { cents: "always" })}</strong>,
    },
    {
      id: "status",
      header: "Statusi",
      width: "minmax(120px, 0.8fr)",
      cell: (row) => <StatePill state={contributionState(row.status)} />,
    },
  ];

  return (
    <div className="finance-view">
      <section className="figure-row" aria-label="Përmbledhja financiare">
        <Figure
          label="Shuma e regjistruar"
          icon="banknote"
          value={formatCents(total, { cents: "always" })}
          note="I gjithë regjistri, jo vetëm lista më poshtë"
        />
        <Figure
          label="Regjistrime"
          icon="layers"
          value={formatNumber(recordCount)}
          note="Kontribute të simuluara"
        />
        <Figure
          label="Regjistrimi i fundit"
          icon="calendar"
          value={newest ? formatDate(newest.created_at, "short") : "Asnjë"}
          note={newest ? formatCents(newest.amount_cents, { cents: "always" }) : "Ende pa kontribute"}
        />
      </section>
      <Notice title="Mjedis provash: asnjë para nuk lëviz.">
        Kufiri vjetor i provës është {formatMoney(ANNUAL_CONTRIBUTION_CEILING_EUR)} për llogari; nuk është
        rregull ligjor i verifikuar.
      </Notice>

      <div className="finance-period">
        <label htmlFor={periodId}>Periudha</label>
        <select
          id={periodId}
          value={period}
          aria-describedby={`${periodId}-note`}
          onChange={(event) => void read(event.target.value, [null])}
        >
          {options.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <p id={`${periodId}-note`} aria-live="polite">
          {loading
            ? "Duke lexuar periudhën…"
            : `${period === "all" ? "Gjithë regjistri" : periodLabel(period)}: ${formatNumber(periodCount)} ${periodCount === 1 ? "kontribut" : "kontribute"}, ${formatCents(periodTotal, { cents: "always" })}. Lista dhe eksportet përdorin këtë periudhë.`}
        </p>
      </div>

      <section className="admin-section">
        <SectionHead
          title="Eksportet"
          icon="download"
          note={
            canExport
              ? "Çdo eksport merr një gjurmë SHA-256 dhe ruhet në audit para se të shkarkohet."
              : "Eksportet i gjeneron vetëm roli Financa. Gjurma e çdo eksporti shihet në audit."
          }
        />
        <div className="export-grid">
          {EXPORTS.map((item) => (
            <div key={item.type} className="admin-panel export-card">
              <div className="export-head">
                <span className="section-icon">
                  <ShellIcon name="document" size={18} />
                </span>
                <div>
                  <strong>{exportTypeLabel(item.type)}</strong>
                  <small>{item.note} Skedar CSV.</small>
                </div>
              </div>
              <button
                type="button"
                className="admin-button"
                disabled={!canExport || Boolean(busy) || loading}
                aria-describedby={canExport ? undefined : "finance-export-role"}
                onClick={() => void generate(item.type)}
              >
                <ShellIcon name="download" size={16} />
                {busy === `export-${item.type}` ? "Duke gjeneruar…" : "Gjenero dhe shkarko"}
              </button>
            </div>
          ))}
        </div>
        {!canExport && (
          <p className="detail-note" id="finance-export-role">
            Ky rol nuk gjeneron eksporte.
          </p>
        )}
        {lastExport && (
          <div className="admin-panel export-result" role="status">
            <strong>
              {exportTypeLabel(lastExport.type)} · {formatDateTime(lastExport.at, "short")}
            </strong>
            <RecordFacts
              facts={[
                ["Skedari", lastExport.filename ?? "Pa emër"],
                ["Periudha", lastExport.periodLabel],
                ["Kontribute në skedar", formatNumber(lastExport.rowCount ?? 0)],
                [
                  "I plotë",
                  lastExport.complete ? "Po, të gjitha regjistrimet e periudhës" : "Jo, kontrollo auditin",
                ],
                ["Gjurma SHA-256", <code key="sha">{lastExport.sha256 ?? "Mungon"}</code>],
              ]}
            />
            {lastExport.filename && lastExport.content && (
              <div className="detail-actions">
                <button
                  type="button"
                  className="admin-button"
                  onClick={async () => {
                    const record = lastExport;
                    if (!record.filename || !record.content) return;
                    const outcome = await saveExport(record.filename, record.content);
                    setLastExport({ ...record, outcome });
                  }}
                >
                  <ShellIcon name="download" size={16} />
                  {lastExport.outcome === "shared" || lastExport.outcome === "cancelled"
                    ? "Hape përsëri te paneli i ndarjes"
                    : "Shkarko përsëri"}
                </button>
                <p>{OUTCOME_TEXT[lastExport.outcome]}</p>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="admin-section">
        <SectionHead
          title="Regjistri i kontributeve"
          icon="banknote"
          note={`${period === "all" ? "Gjithë regjistri" : periodLabel(period)}, më i riu në krye. Eksporti merr gjithë periudhën, jo vetëm këtë faqe.`}
        />
        {listError && (
          <div className="table-message failed" role="alert">
            <span>{listError}</span>
            <button
              type="button"
              className="admin-button"
              aria-disabled={loading || undefined}
              onClick={() => {
                if (!loading) void read(period, cursors);
              }}
            >
              Provo përsëri
            </button>
          </div>
        )}
        <AdminTable
          caption="Regjistri i kontributeve"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.transaction_reference}
          busy={loading}
          emptyArt="stenda"
          empty={
            <>
              <strong>
                {period === "all" ? "Ende nuk ka kontribute." : "Asnjë kontribut në këtë periudhë."}
              </strong>
              <p>
                {period === "all"
                  ? "Kontributet e simuluara nga portali i anëtarit shfaqen këtu."
                  : "Zgjidh një periudhë tjetër ose të gjitha periudhat."}
              </p>
            </>
          }
        />
        {rows.length > 0 && (
          <Pagination
            nouns={["kontribut", "kontribute"]}
            shown={rows.length}
            limit={page.limit ?? 50}
            hasPrevious={cursors.length > 1}
            hasNext={Boolean(page.hasMore)}
            busy={loading}
            onPrevious={() => void read(period, cursors.slice(0, -1))}
            onNext={() => void read(period, [...cursors, page.nextCursor ?? null])}
          />
        )}
      </section>
    </div>
  );
}
