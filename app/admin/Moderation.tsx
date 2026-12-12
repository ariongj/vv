"use client";

import { useState } from "react";
import { formatDate } from "@/lib/format";
import { suggestionState } from "./adminText";
import type { AdminAction, Suggestion } from "./adminTypes";
import { AdminTable, FilterChips, Notice, RecordFacts, RecordName, StatePill, type Column } from "./AdminUi";

const FILTERS = [
  { id: "waiting", label: "Presin moderim", states: ["submitted", "in_review"] },
  { id: "assigned", label: "Të caktuara", states: ["assigned"] },
  { id: "done", label: "Të mbyllura", states: ["answered", "closed"] },
  { id: "all", label: "Të gjitha", states: [] as string[] },
];

/** Whether the member allowed an anonymous publication; the author is never shown to the console. */
function publicationLabel(row: Suggestion) {
  return row.private_submission ? "Private, vetëm për moderimin" : "Mund të publikohet pa emër";
}

/*
 * Ideas members sent in. The console never receives the author: only the
 * text, the category and whether the member allowed an anonymous publication.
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
  const active = FILTERS.find((item) => item.id === filter) ?? FILTERS[0];
  const matches = (states: string[]) => (row: Suggestion) => !states.length || states.includes(row.status);
  const rows = items.filter(matches(active.states));

  function assign(row: Suggestion) {
    void action<{ existing?: boolean }>(
      `idea-${row.id}`,
      { action: "assign_suggestion", suggestionId: row.id },
      (data) =>
        data.existing
          ? `«${row.title}» ishte caktuar tashmë.`
          : `«${row.title}» u caktua për trajtim. Anëtari e sheh ndryshimin e statusit.`,
    );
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
              onClick={() => assign(row)}
            >
              {busy === `idea-${row.id}` ? "Duke caktuar…" : "Cakto për trajtim"}
              <span className="sr-only"> {row.title}</span>
            </button>
          )}
          <button
            type="button"
            className="admin-button"
            aria-expanded={opened === row.id}
            onClick={() => setOpened((current) => (current === row.id ? "" : row.id))}
          >
            {opened === row.id ? "Mbyll" : "Lexo"}
            <span className="sr-only"> {row.title}</span>
          </button>
        </>
      ),
    },
  ];

  return (
    <div className="moderation-view">
      <Notice title="Identiteti i autorit nuk shfaqet.">
        Konsola merr vetëm tekstin, kategorinë dhe zgjedhjen e anëtarit për publikim. Ideja private nuk
        publikohet kurrë.
      </Notice>
      <FilterChips
        label="Cilat ide shfaqen"
        value={filter}
        onChange={setFilter}
        options={FILTERS.map((item) => ({
          id: item.id,
          label: item.label,
          count: items.filter(matches(item.states)).length,
        }))}
      />
      <AdminTable
        caption="Idetë e anëtarëve"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        detail={(row) =>
          opened === row.id ? (
            <>
              <p className="detail-text">{row.description || "Ideja nuk ka përshkrim."}</p>
              <RecordFacts
                facts={[
                  ["Kategoria", row.category],
                  ["Publikimi", publicationLabel(row)],
                  ["Dërguar", formatDate(row.created_at ?? row.updated_at)],
                  ["Ndryshimi i fundit", formatDate(row.updated_at)],
                ]}
              />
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
      {!canAct && <p className="detail-note">Idetë i cakton për trajtim roli Koordinim.</p>}
    </div>
  );
}
