"use client";

import { useState } from "react";
import { formatDate, formatDateTime } from "@/lib/format";
import { ConfirmDialog } from "./AdminDialog";
import { activationState, municipalityName, personName, relativeDay } from "./adminText";
import type { ActivationRequest, AdminAction } from "./adminTypes";
import {
  AdminTable,
  AgeChip,
  FilterChips,
  HelpNote,
  RecordFacts,
  RecordName,
  RowToggle,
  ShellIcon,
  StatePill,
  useNow,
  type Column,
} from "./AdminUi";

type Verdict = "verified" | "rejected";

/*
 * A member who joined before accounts existed asks to link the membership to
 * a login. A person checks the claim and decides; nothing is linked by itself.
 */
export function ActivationQueue({
  items,
  canAct,
  action,
}: {
  items: ActivationRequest[];
  canAct: boolean;
  action: AdminAction;
}) {
  const now = useNow();
  const waiting = items.filter((row) => row.status === "human_review");
  const [filter, setFilter] = useState<"waiting" | "all">(
    waiting.length || !items.length ? "waiting" : "all",
  );
  const [opened, setOpened] = useState("");
  const [verdict, setVerdict] = useState<{ row: ActivationRequest; status: Verdict } | null>(null);
  const rows = filter === "waiting" ? waiting : items;

  const columns: Column<ActivationRequest>[] = [
    {
      id: "member",
      header: "Anëtari",
      primary: true,
      width: "minmax(220px, 2fr)",
      cell: (row) => (
        <RecordName
          name={personName(row.first_name, row.last_name, "Pa emër në regjistër")}
          note={row.member_number}
        />
      ),
    },
    { id: "center", header: "Qendra", cell: (row) => municipalityName(row.local_center_id) },
    {
      id: "created",
      header: "Kërkuar",
      width: "minmax(130px, 0.8fr)",
      cell: (row) => (
        <span className="date-cell">
          {formatDate(row.created_at, "short")}
          {row.status === "human_review" ? (
            <AgeChip>{relativeDay(row.created_at, now)}</AgeChip>
          ) : (
            <small>{relativeDay(row.created_at, now)}</small>
          )}
        </span>
      ),
    },
    {
      id: "status",
      header: "Statusi",
      width: "minmax(140px, 0.8fr)",
      cell: (row) => <StatePill state={activationState(row.status)} />,
    },
    {
      id: "open",
      header: "Veprimet",
      actions: true,
      cell: (row) => (
        <RowToggle
          expanded={opened === row.id}
          verb={canAct && row.status === "human_review" ? "Shqyrto" : "Hap"}
          record={`kërkesën ${row.reference_number}`}
          onClick={() => setOpened((current) => (current === row.id ? "" : row.id))}
        />
      ),
    },
  ];

  return (
    <div className="activations-view">
      <div className="admin-intro">
        <FilterChips
          label="Cilat kërkesa shfaqen"
          value={filter}
          onChange={(id) => setFilter(id as "waiting" | "all")}
          options={[
            { id: "waiting", label: "Presin shqyrtim", count: waiting.length },
            { id: "all", label: "Të gjitha", count: items.length },
          ]}
        />
        <HelpNote title="Verifikim njerëzor i detyrueshëm">
          <p>
            Asnjë anëtarësi nuk lidhet vetvetiu me një llogari. Krahaso të dhënat e kërkesës me regjistrin;
            çdo vendim i dërgohet kërkuesit me arsyen dhe ruhet në audit.
          </p>
        </HelpNote>
      </div>
      <AdminTable
        caption="Kërkesat e aktivizimit"
        className="standalone"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        emptyArt="njoftimet"
        detail={(row) =>
          opened === row.id ? (
            <>
              <RecordFacts
                facts={[
                  ["Referenca e kërkesës", row.reference_number],
                  ["Numri i anëtarësisë", row.member_number],
                  ["Emri në regjistër", personName(row.first_name, row.last_name, "Pa emër")],
                  ...(canAct
                    ? ([["Emaili i kërkuesit", row.claim_email || "Nuk është ruajtur"]] as Array<
                        [string, string]
                      >)
                    : []),
                  ["Qendra", municipalityName(row.local_center_id)],
                  ["Kërkuar", formatDateTime(row.created_at)],
                  ...(row.status !== "human_review"
                    ? ([
                        ["Vendimi", activationState(row.status).label],
                        ["Arsyeja", row.review_reason || "Pa arsye të ruajtur"],
                      ] as Array<[string, string]>)
                    : []),
                ]}
              />
              {row.status === "human_review" && canAct ? (
                <div className="detail-actions">
                  <button
                    type="button"
                    className="admin-button primary"
                    disabled={!row.user_id}
                    onClick={() => setVerdict({ row, status: "verified" })}
                  >
                    <ShellIcon name="key" size={16} />
                    Verifiko dhe lidhe
                  </button>
                  <button
                    type="button"
                    className="admin-button warn"
                    onClick={() => setVerdict({ row, status: "rejected" })}
                  >
                    <ShellIcon name="ban" size={16} />
                    Refuzo
                  </button>
                  {!row.user_id && (
                    <p>Kjo kërkesë e vjetër nuk ka llogari pronare: mund të refuzohet, por jo të lidhet.</p>
                  )}
                </div>
              ) : row.status === "human_review" ? (
                <p className="detail-note">Vendimin e merr roli Koordinim.</p>
              ) : null}
            </>
          ) : null
        }
        empty={
          <>
            <strong>
              {filter === "waiting" ? "Asnjë kërkesë nuk pret shqyrtim." : "Ende nuk ka kërkesa aktivizimi."}
            </strong>
            <p>Kërkesat e reja nga faqja e aktivizimit shfaqen këtu sapo të dërgohen.</p>
            {filter === "waiting" && items.length > 0 && (
              <button type="button" className="admin-button" onClick={() => setFilter("all")}>
                Shfaq kërkesat e vendosura
              </button>
            )}
          </>
        }
      />
      {verdict && (
        <ConfirmDialog
          title={verdict.status === "verified" ? "Verifiko dhe lidh anëtarësinë" : "Refuzo kërkesën"}
          subtitle={`${personName(verdict.row.first_name, verdict.row.last_name, "Anëtar")} · ${verdict.row.member_number}`}
          confirmLabel={verdict.status === "verified" ? "Verifiko dhe lidhe" : "Refuzo kërkesën"}
          danger={verdict.status === "rejected"}
          reason={{
            label: "Arsyeja që lexon kërkuesi",
            hint: "Shkruaj çfarë kontrollove ose pse kërkesa nuk pranohet.",
            minLength: 8,
            maxLength: 240,
          }}
          onClose={() => setVerdict(null)}
          onConfirm={async (reason) => {
            const { row, status } = verdict;
            const result = await action<{ existing?: boolean }>(
              `activation-${row.id}`,
              { action: "review_activation", requestId: row.id, status, reason },
              (data) =>
                data.existing
                  ? "Ky vendim ishte ruajtur tashmë."
                  : status === "verified"
                    ? `Anëtarësia ${row.member_number} u lidh me llogarinë dhe kërkuesi u njoftua.`
                    : `Kërkesa ${row.reference_number} u refuzua dhe kërkuesi u njoftua.`,
              { quietFailure: true },
            );
            return result.ok ? null : result;
          }}
        >
          <p>
            {verdict.status === "verified"
              ? "Llogaria e kërkuesit lidhet me këtë anëtarësi dhe ai sheh portalin e anëtarit. Vepro vetëm pasi të kesh krahasuar të dhënat."
              : "Kërkesa mbyllet. Kërkuesi e lexon arsyen dhe mund të dërgojë një kërkesë të re me të dhëna të sakta."}
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
