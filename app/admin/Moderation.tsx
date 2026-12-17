"use client";

import { useState } from "react";
import { formatDate, formatDateTime } from "@/lib/format";
import { ConfirmDialog } from "./AdminDialog";
import { suggestionState } from "./adminText";
import type { AdminAction, Suggestion } from "./adminTypes";
import {
  AuditTrailLink,
  AdminTable,
  FilterChips,
  focusSoon,
  HelpNote,
  RecordFacts,
  RecordName,
  RoleHint,
  RowToggle,
  ShellIcon,
  StatePill,
  type Column,
} from "./AdminUi";

const FILTERS = [
  { id: "waiting", label: "Presin moderim", states: ["submitted", "in_review"] },
  { id: "assigned", label: "Të caktuara", states: ["assigned"] },
  { id: "done", label: "Të përfunduara", states: ["answered", "closed"] },
  { id: "all", label: "Të gjitha", states: [] as string[] },
];

/** An idea that has not had its answer yet; it can still be answered or closed. */
const OPEN_STATES = ["submitted", "in_review", "assigned"];

type Outcome = "answered" | "closed";

/** Whether the member allowed an anonymous publication; the author is never shown to the console. */
function publicationLabel(row: Suggestion) {
  return row.private_submission ? "Private, vetëm për moderimin" : "Mund të publikohet pa emër";
}

/*
 * Ideas members sent in. The console never receives the author: only the
 * text, the category and whether the member allowed an anonymous publication.
 * An idea is assigned, then answered or closed with a written reply that
 * reaches the member through the idea itself.
 */
export function Moderation({
  items,
  canAct,
  busy,
  action,
}: {
  items: Suggestion[];
  canAct: boolean;
  busy: string;
  action: AdminAction;
}) {
  const [filter, setFilter] = useState("waiting");
  const [opened, setOpened] = useState("");
  const [responding, setResponding] = useState<{ row: Suggestion; outcome: Outcome } | null>(null);
  const active = FILTERS.find((item) => item.id === filter) ?? FILTERS[0];
  const matches = (states: string[]) => (row: Suggestion) => !states.length || states.includes(row.status);
  const rows = items.filter(matches(active.states));

  /** After a change: the idea's new state when it stays in the list, otherwise the idea next to it. */
  function afterChange(row: Suggestion) {
    const index = rows.findIndex((item) => item.id === row.id);
    const neighbours = [rows[index + 1], rows[index - 1]]
      .filter(Boolean)
      .map((item) => `idea-${item.id}-open`);
    focusSoon(`idea-${row.id}-state`, `idea-${row.id}-open`, ...neighbours, "ideas-filter");
  }

  async function assign(row: Suggestion) {
    const result = await action<{ existing?: boolean }>(
      `idea-${row.id}`,
      { action: "assign_suggestion", suggestionId: row.id },
      (data) =>
        data.existing
          ? `«${row.title}» ishte caktuar tashmë.`
          : `«${row.title}» u caktua për trajtim dhe kaloi te «Të caktuara». Anëtari e sheh ndryshimin e statusit.`,
    );
    if (result.ok) afterChange(row);
  }

  const columns: Column<Suggestion>[] = [
    {
      id: "idea",
      header: "Ideja",
      primary: true,
      width: "minmax(240px, 2.2fr)",
      cell: (row) => <RecordName name={row.title} note={row.category} />,
    },
    { id: "publication", header: "Publikimi", minor: true, cell: publicationLabel },
    {
      id: "date",
      header: "Dërguar",
      width: "minmax(110px, 0.7fr)",
      cell: (row) => formatDate(row.created_at ?? row.updated_at, "short"),
    },
    {
      id: "status",
      header: "Statusi",
      width: "minmax(130px, 0.8fr)",
      cell: (row) => <StatePill state={suggestionState(row.status)} />,
    },
    {
      id: "actions",
      header: "Veprimet",
      actions: true,
      cell: (row) => (
        <>
          {canAct && (row.status === "submitted" || row.status === "in_review") && (
            <button
              type="button"
              className="admin-button primary"
              disabled={Boolean(busy)}
              onClick={() => void assign(row)}
            >
              <ShellIcon name="pin" size={16} />
              {busy === `idea-${row.id}` ? "Duke caktuar…" : "Cakto për trajtim"}
              <span className="sr-only"> {row.title}</span>
            </button>
          )}
          <RowToggle
            id={`idea-${row.id}-open`}
            expanded={opened === row.id}
            verb="Lexo"
            record={row.title}
            onClick={() => setOpened((current) => (current === row.id ? "" : row.id))}
          />
        </>
      ),
    },
  ];

  return (
    <div className="moderation-view">
      {!canAct && <RoleHint>Vetëm lexim: idetë i cakton, u përgjigjet dhe i mbyll roli Koordinim.</RoleHint>}
      <div className="admin-intro">
        <FilterChips
          label="Cilat ide shfaqen"
          value={filter}
          onChange={setFilter}
          pressedId="ideas-filter"
          options={FILTERS.map((item) => ({
            id: item.id,
            label: item.label,
            count: items.filter(matches(item.states)).length,
          }))}
        />
        <HelpNote title="Identiteti i autorit nuk shfaqet">
          <p>
            Konsola merr vetëm tekstin, kategorinë dhe zgjedhjen e anëtarit për publikim. Ideja private nuk
            publikohet kurrë. Përgjigjja që shkruan i shkon autorit në portal pa ta zbuluar emrin.
          </p>
        </HelpNote>
      </div>
      <AdminTable
        caption="Idetë e anëtarëve"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        emptyArt="ideja"
        detail={(row) =>
          opened === row.id ? (
            <>
              <p className="detail-state" id={`idea-${row.id}-state`} tabIndex={-1}>
                Gjendja tani: <StatePill state={suggestionState(row.status)} />
              </p>
              <p className="detail-text">{row.description || "Ideja nuk ka përshkrim."}</p>
              <RecordFacts
                facts={[
                  ["Kategoria", row.category],
                  ["Publikimi", publicationLabel(row)],
                  ["Dërguar", formatDate(row.created_at ?? row.updated_at)],
                  ["Ndryshimi i fundit", formatDate(row.updated_at)],
                  ...(row.response_text
                    ? ([
                        [
                          row.status === "closed" ? "Arsyeja e mbylljes" : "Përgjigjja për anëtarin",
                          row.response_text,
                        ],
                        ["Dërguar anëtarit", row.responded_at ? formatDateTime(row.responded_at) : "—"],
                      ] as Array<[string, string]>)
                    : []),
                ]}
              />
              <AuditTrailLink query={row.title} name={row.title} />
              {canAct && OPEN_STATES.includes(row.status) && (
                <div className="detail-actions">
                  <button
                    type="button"
                    className="admin-button primary"
                    disabled={Boolean(busy)}
                    onClick={() => setResponding({ row, outcome: "answered" })}
                  >
                    <ShellIcon name="send" size={16} />
                    Jep përgjigje<span className="sr-only"> për {row.title}</span>
                  </button>
                  <button
                    type="button"
                    className="admin-button"
                    disabled={Boolean(busy)}
                    onClick={() => setResponding({ row, outcome: "closed" })}
                  >
                    <ShellIcon name="close" size={16} />
                    Mbyll me arsye<span className="sr-only"> {row.title}</span>
                  </button>
                </div>
              )}
            </>
          ) : null
        }
        empty={
          <>
            <strong>
              {filter === "waiting" ? "Asnjë ide nuk pret moderim." : "Asnjë ide në këtë listë."}
            </strong>
            <p>Idetë që anëtarët dërgojnë nga portali shfaqen këtu.</p>
          </>
        }
      />
      {responding && (
        <ConfirmDialog
          title={responding.outcome === "answered" ? "Jep përgjigje për idenë" : "Mbyll idenë"}
          subtitle={responding.row.title}
          confirmLabel={responding.outcome === "answered" ? "Dërgo përgjigjen" : "Mbyll idenë"}
          cancelLabel="Lëre siç është"
          busyLabel="Duke dërguar…"
          reason={{
            label:
              responding.outcome === "answered"
                ? "Përgjigjja që lexon anëtari"
                : "Pse mbyllet? Anëtari e lexon",
            hint: "Shfaqet te njoftimet e autorit dhe ruhet në audit.",
            minLength: 10,
            maxLength: 1000,
          }}
          onClose={() => setResponding(null)}
          onConfirm={async (reason) => {
            const { row, outcome } = responding;
            const result = await action<{ existing?: boolean }>(
              `idea-${row.id}`,
              { action: "respond_suggestion", suggestionId: row.id, outcome, reason },
              (data) =>
                data.existing
                  ? `«${row.title}» e kishte tashmë këtë përgjigje.`
                  : outcome === "answered"
                    ? `Përgjigjja për «${row.title}» u dërgua te autori dhe ideja kaloi te «Të përfunduara».`
                    : `«${row.title}» u mbyll. Autori e lexon arsyen te njoftimet.`,
              { quietFailure: true },
            );
            if (result.ok) afterChange(row);
            return result.ok ? null : result;
          }}
        >
          <p>
            {responding.outcome === "answered"
              ? "Ideja shënohet «Me përgjigje» dhe autori merr një njoftim me tekstin më poshtë."
              : "Ideja shënohet «E mbyllur» pa u zbatuar dhe autori merr një njoftim me arsyen më poshtë."}{" "}
            Pas dërgimit nuk ndryshohet më.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
