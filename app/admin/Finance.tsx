"use client";

import { useState } from "react";
import { ANNUAL_CONTRIBUTION_CEILING_EUR } from "@/app/api/demo/rules";
import { downloadText, type DownloadOutcome } from "@/lib/download-text";
import { formatCents, formatDate, formatDateTime, formatMoney, formatNumber, formatTime } from "@/lib/format";
import { contributionState, exportTypeLabel, paymentTypeLabel } from "./adminText";
import type { AdminAction, AdminData, Contribution } from "./adminTypes";
import { AdminTable, Figure, Notice, RecordFacts, SectionHead, StatePill, type Column } from "./AdminUi";

type ExportResult = {
  exportId?: string;
  filename?: string;
  sha256?: string;
  content?: string;
  rowCount?: number;
  complete?: boolean;
};
type ExportRecord = ExportResult & { type: string; at: number; outcome: DownloadOutcome | "failed" };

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

const EXPORTS: Array<{ type: string; note: string }> = [
  { type: "accounting", note: "Të gjitha regjistrimet, për kontabilitetin." },
  { type: "legal", note: "Regjistrimet për raportimin ligjor." },
  { type: "settlements", note: "Regjistrimet për pajtimin me bankën." },
];

/*
 * The register of voluntary contributions. In this environment every
 * contribution is a simulation: no money moves and no payment provider is
 * called. Exports are generated on the server, audited and downloaded here.
 */
export function Finance({
  items,
  summary,
  canExport,
  busy,
  action,
}: {
  items: Contribution[];
  summary?: AdminData["financeSummary"];
  canExport: boolean;
  busy: string;
  action: AdminAction;
}) {
  const [lastExport, setLastExport] = useState<ExportRecord | null>(null);
  const total = Number(summary?.amount_cents ?? 0);
  const recordCount = Number(summary?.record_count ?? 0);
  const newest = items[0];

  async function generate(type: string) {
    const result = await action<ExportResult>(
      `export-${type}`,
      { action: "generate_export", exportType: type },
      (data) =>
        `${exportTypeLabel(type)} u gjenerua me ${formatNumber(data.rowCount ?? 0)} rreshta dhe u ruajt në audit.`,
    );
    if (!result.ok) return;
    const outcome =
      result.data.filename && result.data.content
        ? await saveExport(result.data.filename, result.data.content)
        : "failed";
    setLastExport({ ...result.data, type, at: currentTime(), outcome });
  }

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
          value={formatCents(total, { cents: "always" })}
          note="I gjithë regjistri, jo vetëm lista më poshtë"
        />
        <Figure label="Regjistrime" value={formatNumber(recordCount)} note="Kontribute të simuluara" />
        <Figure
          label="Regjistrimi i fundit"
          value={newest ? formatDate(newest.created_at, "short") : "Asnjë"}
          note={newest ? formatCents(newest.amount_cents, { cents: "always" }) : "Ende pa kontribute"}
        />
      </section>
      <Notice title="Mjedis provash: asnjë para nuk lëviz.">
        Kufiri vjetor i provës është {formatMoney(ANNUAL_CONTRIBUTION_CEILING_EUR)} për llogari; nuk është
        rregull ligjor i verifikuar.
      </Notice>

      <section className="admin-section">
        <SectionHead
          title="Eksportet"
          note={
            canExport
              ? "Çdo eksport gjenerohet në server, merr një gjurmë SHA-256 dhe ruhet në audit para se të shkarkohet."
              : "Eksportet i gjeneron vetëm roli Financa. Gjurma e çdo eksporti shihet në audit."
          }
        />
        <div className="export-grid">
          {EXPORTS.map((item) => (
            <div key={item.type} className="admin-panel export-card">
              <div>
                <strong>{exportTypeLabel(item.type)}</strong>
                <small>{item.note} Skedar CSV.</small>
              </div>
              <button
                type="button"
                className="admin-button"
                disabled={!canExport || Boolean(busy)}
                aria-describedby={canExport ? undefined : "finance-export-role"}
                onClick={() => void generate(item.type)}
              >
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
                ["Rreshta", formatNumber(lastExport.rowCount ?? 0)],
                ["I plotë", lastExport.complete ? "Po, të gjitha regjistrimet" : "Jo, kontrollo auditin"],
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
          note={
            items.length < recordCount
              ? `Shfaqen ${formatNumber(items.length)} regjistrimet më të reja nga ${formatNumber(recordCount)}. Eksporti përfshin të gjitha.`
              : "Të gjitha regjistrimet, më i riu në krye."
          }
        />
        <AdminTable
          caption="Regjistri i kontributeve"
          columns={columns}
          rows={items}
          rowKey={(row) => row.transaction_reference}
          empty={
            <>
              <strong>Ende nuk ka kontribute.</strong>
              <p>Kontributet e simuluara nga portali i anëtarit shfaqen këtu.</p>
            </>
          }
        />
      </section>
    </div>
  );
}
