"use client";

import { useState } from "react";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { privacyDeadline } from "@/lib/privacy-deadline";
import { ConfirmDialog } from "./AdminDialog";
import { privacyState, privacyTypeLabel, relativeDay, roleLabel } from "./adminText";
import type { AdminAction, PrivacyRequest } from "./adminTypes";
import {
  AdminTable,
  Figure,
  FilterChips,
  Notice,
  RecordFacts,
  RecordName,
  StatePill,
  useNow,
  type Column,
} from "./AdminUi";

type Step = {
  status: "in_progress" | "completed" | "restricted";
  label: string;
  confirm?: { title: string; text: string; button: string };
};

const STEPS: Record<string, Step[]> = {
  open: [
    { status: "in_progress", label: "Merre në trajtim" },
    {
      status: "restricted",
      label: "Kufizo përpunimin",
      confirm: {
        title: "Kufizo përpunimin e të dhënave",
        text: "Të dhënat e anëtarit nuk përpunohen më derisa kërkesa të rihapet. Përdore kur kërkesa duhet verifikuar ose kur ligji e kërkon.",
        button: "Kufizo përpunimin",
      },
    },
    {
      status: "completed",
      label: "Shëno si të përfunduar",
      confirm: {
        title: "Përfundo kërkesën",
        text: "Një kërkesë e përfunduar nuk mund të rihapet. Konfirmo vetëm pasi anëtari ka marrë përgjigjen ose të dhënat e kërkuara.",
        button: "Përfundo kërkesën",
      },
    },
  ],
  in_progress: [
    {
      status: "restricted",
      label: "Kufizo përpunimin",
      confirm: {
        title: "Kufizo përpunimin e të dhënave",
        text: "Të dhënat e anëtarit nuk përpunohen më derisa kërkesa të rihapet në trajtim.",
        button: "Kufizo përpunimin",
      },
    },
    {
      status: "completed",
      label: "Shëno si të përfunduar",
      confirm: {
        title: "Përfundo kërkesën",
        text: "Një kërkesë e përfunduar nuk mund të rihapet. Konfirmo vetëm pasi anëtari ka marrë përgjigjen ose të dhënat e kërkuara.",
        button: "Përfundo kërkesën",
      },
    },
  ],
  restricted: [
    { status: "in_progress", label: "Rihape në trajtim" },
    {
      status: "completed",
      label: "Shëno si të përfunduar",
      confirm: {
        title: "Përfundo kërkesën",
        text: "Një kërkesë e përfunduar nuk mund të rihapet.",
        button: "Përfundo kërkesën",
      },
    },
  ],
};

const SUCCESS: Record<Step["status"], string> = {
  in_progress: "është tani në trajtim",
  completed: "u përfundua",
  restricted: "ka përpunimin e kufizuar",
};

/*
 * Requests members made about their own data, each with a legal deadline. A
 * request that has passed its deadline is named as such, whatever its state.
 */
export function PrivacyAdmin({
  items,
  canAct,
  action,
}: {
  items: PrivacyRequest[];
  canAct: boolean;
  action: AdminAction;
}) {
  const now = useNow();
  const [filter, setFilter] = useState("open");
  const [opened, setOpened] = useState("");
  const [pending, setPending] = useState("");
  const [confirming, setConfirming] = useState<{ row: PrivacyRequest; step: Step } | null>(null);

  const deadlineOf = (row: PrivacyRequest) => privacyDeadline(row.status, row.due_at, now);
  const isOpen = (row: PrivacyRequest) => row.status === "open" || row.status === "in_progress";
  const openRows = items.filter(isOpen);
  const overdue = items.filter((row) => deadlineOf(row).overdue);
  const closed = items.filter((row) => row.status === "completed" || row.status === "restricted");
  const rows = (
    filter === "open" ? openRows : filter === "overdue" ? overdue : filter === "closed" ? closed : items
  )
    .slice()
    .sort((left, right) =>
      filter === "closed" ? right.created_at - left.created_at : left.due_at - right.due_at,
    );

  async function move(row: PrivacyRequest, step: Step) {
    setPending(row.id);
    const result = await action<{ existing?: boolean }>(
      `privacy-${row.id}`,
      { action: "update_privacy_request", requestId: row.id, status: step.status },
      (data) =>
        data.existing
          ? `Kërkesa ${row.reference_number} ishte tashmë në këtë gjendje.`
          : `Kërkesa ${row.reference_number} ${SUCCESS[step.status]}. Ndryshimi u ruajt në audit.`,
      { quietFailure: Boolean(step.confirm) },
    );
    setPending("");
    return result.ok ? null : result;
  }

  const columns: Column<PrivacyRequest>[] = [
    {
      id: "request",
      header: "Kërkesa",
      primary: true,
      width: "minmax(220px, 1.8fr)",
      cell: (row) => <RecordName name={privacyTypeLabel(row.request_type)} note={row.reference_number} />,
    },
    {
      id: "created",
      header: "Hapur",
      minor: true,
      width: "minmax(110px, 0.7fr)",
      cell: (row) => formatDate(row.created_at, "short"),
    },
    {
      id: "deadline",
      header: "Afati",
      width: "minmax(150px, 1fr)",
      cell: (row) => {
        const deadline = deadlineOf(row);
        return (
          <span>
            {Number.isFinite(row.due_at) && row.due_at > 0 ? formatDate(row.due_at, "short") : "Pa afat"}
            <small className={deadline.overdue ? "deadline-overdue" : undefined}>
              {deadline.overdue
                ? `${deadline.label}, ${relativeDay(row.due_at, now)}`
                : deadline.kind === "current"
                  ? `${deadline.label}, ${relativeDay(row.due_at, now)}`
                  : deadline.label}
            </small>
          </span>
        );
      },
    },
    {
      id: "status",
      header: "Statusi",
      width: "minmax(120px, 0.8fr)",
      cell: (row) => <StatePill state={privacyState(row.status)} />,
    },
    {
      id: "actions",
      header: "Veprimet",
      actions: true,
      cell: (row) => (
        <button
          type="button"
          className="admin-button"
          aria-expanded={opened === row.id}
          onClick={() => setOpened((current) => (current === row.id ? "" : row.id))}
        >
          {opened === row.id ? "Mbyll" : canAct && STEPS[row.status] ? "Trajto" : "Hap"}
          <span className="sr-only"> kërkesën {row.reference_number}</span>
        </button>
      ),
    },
  ];

  return (
    <div className="privacy-view">
      <section className="figure-row" aria-label="Përmbledhja e kërkesave">
        <Figure label="Të hapura" value={formatNumber(openRows.length)} note="Të reja ose në trajtim" />
        <div className={overdue.length ? "figure alert" : "figure"}>
          <span>Me afat të kaluar</span>
          <strong>{formatNumber(overdue.length)}</strong>
          <small>{overdue.length ? "Kërkojnë përgjigje sot" : "Asnjë kërkesë e vonuar"}</small>
        </div>
        <Figure
          label="Të mbyllura"
          value={formatNumber(closed.length)}
          note="Të përfunduara ose të kufizuara"
        />
      </section>
      {!canAct && <Notice>Pamje vetëm për lexim: kërkesat i trajton roli Privatësi.</Notice>}
      <FilterChips
        label="Cilat kërkesa shfaqen"
        value={filter}
        onChange={setFilter}
        options={[
          { id: "open", label: "Të hapura", count: openRows.length },
          { id: "overdue", label: "Me vonesë", count: overdue.length },
          { id: "closed", label: "Të mbyllura", count: closed.length },
          { id: "all", label: "Të gjitha", count: items.length },
        ]}
      />
      <AdminTable
        caption="Kërkesat e privatësisë"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        detail={(row) =>
          opened === row.id ? (
            <>
              <p className="detail-text">
                {row.details ||
                  "Kërkesë e mëparshme pa përshkrim. Kërkoji anëtarit sqarim para se të bësh ndryshime."}
              </p>
              <RecordFacts
                facts={[
                  ["Referenca", row.reference_number],
                  ["Lloji", privacyTypeLabel(row.request_type)],
                  ["Hapur", formatDateTime(row.created_at)],
                  ["Afati", row.due_at > 0 ? formatDate(row.due_at, "weekday") : "Pa afat"],
                  ["Përgjegjës", roleLabel(row.owner_role)],
                  ["Ndryshimi i fundit", row.updated_at ? formatDateTime(row.updated_at) : "Pa ndryshime"],
                ]}
              />
              {canAct && STEPS[row.status]?.length ? (
                <div className="detail-actions">
                  {STEPS[row.status].map((step) => (
                    <button
                      type="button"
                      key={step.status}
                      className={`admin-button${step.status === "in_progress" ? " primary" : step.status === "restricted" ? " warn" : ""}`}
                      disabled={pending === row.id}
                      onClick={() => (step.confirm ? setConfirming({ row, step }) : void move(row, step))}
                    >
                      {pending === row.id && !step.confirm ? "Duke ruajtur…" : step.label}
                    </button>
                  ))}
                </div>
              ) : row.status === "completed" ? (
                <p className="detail-note">Kërkesa është përfunduar dhe nuk ndryshohet më.</p>
              ) : null}
            </>
          ) : null
        }
        empty={
          <>
            <strong>
              {filter === "overdue"
                ? "Asnjë kërkesë me afat të kaluar."
                : filter === "open"
                  ? "Asnjë kërkesë e hapur."
                  : "Asnjë kërkesë në këtë listë."}
            </strong>
            <p>Kërkesat që anëtarët hapin nga portali shfaqen këtu me afatin e tyre.</p>
          </>
        }
      />
      {confirming?.step.confirm && (
        <ConfirmDialog
          title={confirming.step.confirm.title}
          subtitle={`${privacyTypeLabel(confirming.row.request_type)} · ${confirming.row.reference_number}`}
          confirmLabel={confirming.step.confirm.button}
          danger={confirming.step.status === "completed"}
          onClose={() => setConfirming(null)}
          onConfirm={() => move(confirming.row, confirming.step)}
        >
          <p>{confirming.step.confirm.text}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
