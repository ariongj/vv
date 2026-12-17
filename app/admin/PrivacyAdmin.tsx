"use client";

import { FormEvent, useId, useRef, useState } from "react";
import { downloadText } from "@/lib/download-text";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { privacyDeadline } from "@/lib/privacy-deadline";
import { FormErrorSummary, FormField } from "../components/FormField";
import type { ApiFailure } from "./adminApi";
import { AdminDialog, ConfirmDialog, type ReasonRule } from "./AdminDialog";
import { applicationState, privacyState, privacyTypeLabel, relativeDay, roleLabel } from "./adminText";
import type { AdminAction, PrivacyNote, PrivacyRequest } from "./adminTypes";
import {
  AuditTrailLink,
  AdminTable,
  Figure,
  FilterChips,
  focusSoon,
  Notice,
  RecordFacts,
  RecordName,
  RoleHint,
  RowToggle,
  ShellIcon,
  StatePill,
  useNow,
  type Column,
  type ShellIconName,
} from "./AdminUi";

type Status = "in_progress" | "completed" | "restricted";
type Step = {
  status: Status;
  label: string;
  /** A step that asks for a written message first: the reason or the answer the member reads. */
  confirm?: { title: string; text: string; button: string; reason: ReasonRule };
};

const MESSAGE = { minLength: 8, maxLength: 1000 };
const RESTRICT: Step = {
  status: "restricted",
  label: "Kufizo përpunimin",
  confirm: {
    title: "Kufizo përpunimin e të dhënave",
    text: "Të dhënat e anëtarit nuk përpunohen më derisa kërkesa të rihapet në trajtim. Anëtari njoftohet në portal me arsyen që shkruan këtu.",
    button: "Kufizo përpunimin",
    reason: {
      ...MESSAGE,
      label: "Arsyeja e kufizimit",
      hint: "Anëtari e lexon këtë arsye.",
      placeholder: "Për shembull: Po verifikojmë identitetin para se të ndryshojmë të dhënat.",
    },
  },
};
const COMPLETE: Step = {
  status: "completed",
  label: "Përfundo me përgjigje",
  confirm: {
    title: "Përfundo kërkesën",
    text: "Përgjigjja i dërgohet anëtarit si njoftim në portal. Një kërkesë e përfunduar nuk mund të rihapet.",
    button: "Dërgo përgjigjen dhe përfundo",
    reason: {
      ...MESSAGE,
      label: "Përgjigjja për anëtarin",
      hint: "Anëtari e lexon këtë tekst fjalë për fjalë.",
      placeholder: "Për shembull: Numri i telefonit u korrigjua. Tani mund të aktivizosh SMS te preferencat.",
    },
  },
};

const STEPS: Record<string, Step[]> = {
  open: [{ status: "in_progress", label: "Merre në trajtim" }, RESTRICT, COMPLETE],
  in_progress: [RESTRICT, COMPLETE],
  restricted: [{ status: "in_progress", label: "Rihape në trajtim" }, COMPLETE],
};

/** The glyph of each step button: taking a request up, restricting it, closing it with an answer. */
const STEP_ICON: Record<Status, ShellIconName> = {
  in_progress: "arrowRight",
  restricted: "ban",
  completed: "check",
};

const SUCCESS: Record<Status, string> = {
  in_progress: "është tani në trajtim",
  completed: "u përfundua",
  restricted: "ka përpunimin e kufizuar",
};

const NOTE_KIND: Record<PrivacyNote["kind"], string> = {
  status: "Ndryshim gjendjeje",
  answer: "Përgjigje për anëtarin",
  note: "Shënim i brendshëm",
  correction: "Korrigjim",
  export: "Kopje e të dhënave",
};

const FIELDS: Array<{ id: string; label: string }> = [
  { id: "phone", label: "Telefoni" },
  { id: "first_name", label: "Emri" },
  { id: "last_name", label: "Mbiemri" },
  { id: "address", label: "Adresa" },
];

type Writing = { row: PrivacyRequest; kind: "answer" | "note" };

/** A server refusal about the message is shown beside the message field of the dialog. */
function aboutReason(result: ApiFailure): ApiFailure {
  return result.field === "message" || result.field === "body" ? { ...result, field: "reason" } : result;
}

/*
 * Requests members made about their own data, each with a legal deadline. A
 * request that has passed its deadline is named as such, whatever its state.
 * The privacy role sees who asked and what the team did; every change it
 * makes is told to the member and kept in the request's history.
 */
export function PrivacyAdmin({
  items,
  notes = [],
  canAct,
  action,
}: {
  items: PrivacyRequest[];
  notes?: PrivacyNote[];
  canAct: boolean;
  action: AdminAction;
}) {
  const now = useNow();
  const [filter, setFilter] = useState("open");
  const [opened, setOpened] = useState("");
  const [pending, setPending] = useState("");
  const [confirming, setConfirming] = useState<{ row: PrivacyRequest; step: Step } | null>(null);
  const [writing, setWriting] = useState<Writing | null>(null);
  const [correcting, setCorrecting] = useState<PrivacyRequest | null>(null);
  const [copyState, setCopyState] = useState<{ id: string; text: string } | null>(null);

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

  /**
   * Where focus continues after a change: the request's new state, or, when the
   * request left this view, the request that took its place in the list.
   */
  const afterChange = (row: PrivacyRequest) => {
    const index = rows.findIndex((item) => item.id === row.id);
    const neighbours = [rows[index + 1], rows[index - 1]]
      .filter(Boolean)
      .map((item) => `privacy-${item.id}-open`);
    focusSoon(`privacy-${row.id}-state`, `privacy-${row.id}-open`, ...neighbours, "privacy-filters");
  };

  async function move(row: PrivacyRequest, step: Step, message = "") {
    setPending(row.id);
    const result = await action<{ existing?: boolean }>(
      `privacy-${row.id}`,
      { action: "update_privacy_request", requestId: row.id, status: step.status, message },
      (data) =>
        data.existing
          ? `Kërkesa ${row.reference_number} ishte tashmë në këtë gjendje.`
          : `Kërkesa ${row.reference_number} ${SUCCESS[step.status]}. Anëtari u njoftua dhe ndryshimi u ruajt në audit.`,
      { quietFailure: Boolean(step.confirm) },
    );
    setPending("");
    if (result.ok) afterChange(row);
    return result.ok ? null : aboutReason(result);
  }

  async function prepareCopy(row: PrivacyRequest) {
    setPending(row.id);
    setCopyState(null);
    const result = await action<{ filename?: string; content?: string }>(
      `privacy-copy-${row.id}`,
      { action: "export_privacy_subject", requestId: row.id },
      `Kopja e të dhënave për ${row.reference_number} u përgatit dhe u ruajt në audit.`,
    );
    setPending("");
    if (!result.ok || !result.data.filename || !result.data.content) return;
    let text: string;
    try {
      const outcome = await downloadText(result.data.filename, result.data.content);
      text =
        outcome === "cancelled"
          ? "Paneli i ndarjes u mbyll pa e ruajtur skedarin. Përgatite përsëri kur të jesh gati."
          : `${result.data.filename} u ${outcome === "shared" ? "hap te paneli i ndarjes" : "shkarkua"}. Kontrolloje, dorëzoje sipas procedurës së privatësisë dhe pastaj përfundo kërkesën me një përgjigje.`;
    } catch {
      text = "Skedari nuk u shkarkua. Provo përsëri.";
    }
    setCopyState({ id: row.id, text });
    afterChange(row);
  }

  const columns: Column<PrivacyRequest>[] = [
    {
      id: "request",
      header: "Kërkesa",
      primary: true,
      width: "minmax(200px, 1.6fr)",
      cell: (row) => <RecordName name={privacyTypeLabel(row.request_type)} note={row.reference_number} />,
    },
    ...(canAct
      ? [
          {
            id: "requester",
            header: "Kërkuesi",
            width: "minmax(170px, 1.2fr)",
            cell: (row: PrivacyRequest) => (
              <RecordName
                name={row.requester_name || "Llogari pa profil"}
                note={row.requester_membership || row.requester_email || "Pa numër anëtarësie"}
              />
            ),
          } satisfies Column<PrivacyRequest>,
        ]
      : []),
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
          <span className="date-cell">
            {Number.isFinite(row.due_at) && row.due_at > 0 ? formatDate(row.due_at, "short") : "Pa afat"}
            <small className={deadline.overdue ? "deadline-overdue" : undefined}>
              {deadline.overdue || deadline.kind === "current"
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
        <RowToggle
          id={`privacy-${row.id}-open`}
          expanded={opened === row.id}
          verb={canAct && !row.is_own && STEPS[row.status] ? "Trajto" : "Hap"}
          record={`kërkesën ${row.reference_number}`}
          onClick={() => setOpened((current) => (current === row.id ? "" : row.id))}
        />
      ),
    },
  ];

  function detail(row: PrivacyRequest) {
    const history = notes.filter((note) => note.request_id === row.id);
    const busy = pending === row.id;
    const working = row.status === "in_progress";
    return (
      <>
        <p className="detail-state" id={`privacy-${row.id}-state`} tabIndex={-1}>
          Gjendja tani: <StatePill state={privacyState(row.status)} />
        </p>
        {canAct ? (
          <>
            <h3 className="detail-heading">
              <ShellIcon name="user" size={16} />
              Kush e bëri kërkesën
            </h3>
            <RecordFacts
              facts={[
                ["Emri", row.requester_name || "Pa emër në profil"],
                ["Numri i anëtarësisë", row.requester_membership || "Nuk është anëtar"],
                ["Llogaria", row.requester_email || "Llogari e jashtme pa email të ruajtur"],
                [
                  "Aplikimi",
                  row.requester_application
                    ? `${row.requester_application} · ${applicationState(row.requester_application_status).label}`
                    : "Pa aplikim",
                ],
              ]}
            />
            <h3 className="detail-heading">
              <ShellIcon name="document" size={16} />
              Çfarë kërkoi anëtari
            </h3>
            <p className="detail-text">
              {row.details ||
                "Kërkesë e mëparshme pa përshkrim. Kërkoji anëtarit sqarim para se të bësh ndryshime."}
            </p>
          </>
        ) : (
          <p className="detail-note">
            Teksti i kërkesës dhe identiteti i anëtarit shihen vetëm nga roli Privatësi, që e trajton
            kërkesën.
          </p>
        )}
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
        <AuditTrailLink query={row.reference_number} name={`kërkesën ${row.reference_number}`} />
        {canAct && (
          <>
            <h3 className="detail-heading">
              <ShellIcon name="clock" size={16} />
              Historia e kërkesës
            </h3>
            {history.length ? (
              <ul className="record-history">
                {history.map((note) => (
                  <li key={note.id} className={note.kind === "note" ? "internal" : undefined}>
                    <div>
                      <strong>
                        {note.kind === "status"
                          ? `${privacyState(note.from_status).label} → ${privacyState(note.to_status).label}`
                          : (NOTE_KIND[note.kind] ?? "Shënim")}
                      </strong>
                      <time dateTime={new Date(note.created_at).toISOString()}>
                        {formatDateTime(note.created_at, "short")}
                        {note.by_me ? " · nga ti" : ""}
                      </time>
                    </div>
                    {note.body ? <p>{note.body}</p> : null}
                    {note.kind === "status" || note.kind === "answer" || note.kind === "correction" ? (
                      <small>Anëtari u njoftua në portal.</small>
                    ) : note.kind === "note" ? (
                      <small>Vetëm për ekipin e privatësisë.</small>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="detail-note">Ende asnjë veprim. Çdo përgjigje, shënim dhe ndryshim ruhet këtu.</p>
            )}
          </>
        )}
        {copyState?.id === row.id && (
          <p className="detail-note" role="status">
            {copyState.text}
          </p>
        )}
        {canAct && row.is_own && row.status !== "completed" ? (
          <Notice title="Kjo është kërkesa jote.">
            E trajton një person tjetër i ekipit të privatësisë. Ti nuk e ndryshon, nuk i përgjigjesh dhe nuk
            përgatit kopjen e saj.
          </Notice>
        ) : canAct && STEPS[row.status]?.length ? (
          <>
            {working && row.request_type === "correction" ? (
              <Notice title="Korrigjimi bëhet këtu.">
                Pasi të verifikosh kërkesën, ndrysho fushën në profil me «Korrigjo të dhënat». Anëtari
                njoftohet dhe auditi ruan cila fushë u ndryshua, pa vlerat.
              </Notice>
            ) : null}
            {working && row.request_type === "export" ? (
              <Notice title="Kopja përgatitet këtu.">
                «Përgatit kopjen e të dhënave» krijon një skedar me gjithçka që ruhet për këtë llogari dhe e
                regjistron në audit me gjurmën e tij.
              </Notice>
            ) : null}
            {row.status === "open" && (row.request_type === "correction" || row.request_type === "export") ? (
              <p className="detail-note">
                Merre kërkesën në trajtim për të{" "}
                {row.request_type === "export" ? "përgatitur kopjen" : "korrigjuar të dhënat"}.
              </p>
            ) : null}
            <div className="detail-actions">
              {STEPS[row.status].map((step) => (
                <button
                  type="button"
                  key={step.status}
                  className={`admin-button${step.status === "in_progress" ? " primary" : step.status === "restricted" ? " warn" : ""}`}
                  disabled={busy}
                  onClick={() => (step.confirm ? setConfirming({ row, step }) : void move(row, step))}
                >
                  <ShellIcon name={STEP_ICON[step.status]} size={16} />
                  {busy && !step.confirm ? "Duke ruajtur…" : step.label}
                </button>
              ))}
              {working && row.request_type === "correction" && (
                <button
                  type="button"
                  className="admin-button"
                  disabled={busy}
                  onClick={() => setCorrecting(row)}
                >
                  <ShellIcon name="pencil" size={16} />
                  Korrigjo të dhënat
                </button>
              )}
              {working && row.request_type === "export" && (
                <button
                  type="button"
                  className="admin-button"
                  disabled={busy}
                  onClick={() => void prepareCopy(row)}
                >
                  <ShellIcon name="download" size={16} />
                  {busy ? "Duke përgatitur…" : "Përgatit kopjen e të dhënave"}
                </button>
              )}
              <button
                type="button"
                className="admin-button"
                disabled={busy}
                onClick={() => setWriting({ row, kind: "answer" })}
              >
                <ShellIcon name="mail" size={16} />
                Shkruaj anëtarit
              </button>
              <button
                type="button"
                className="admin-button quiet"
                disabled={busy}
                onClick={() => setWriting({ row, kind: "note" })}
              >
                <ShellIcon name="document" size={16} />
                Shënim i brendshëm
              </button>
            </div>
          </>
        ) : row.status === "completed" ? (
          <p className="detail-note">Kërkesa është përfunduar dhe nuk ndryshohet më.</p>
        ) : null}
      </>
    );
  }

  return (
    <div className="privacy-view">
      <section className="figure-row" aria-label="Përmbledhja e kërkesave">
        <Figure
          label="Të hapura"
          icon="inbox"
          value={formatNumber(openRows.length)}
          note="Të reja ose në trajtim"
        />
        <Figure
          label="Me afat të kaluar"
          icon={overdue.length ? "alert" : "clock"}
          alert={overdue.length > 0}
          value={formatNumber(overdue.length)}
          note={overdue.length ? "Kërkojnë përgjigje sot" : "Asnjë kërkesë e vonuar"}
        />
        <Figure
          label="Të mbyllura"
          icon="check"
          value={formatNumber(closed.length)}
          note="Të përfunduara ose të kufizuara"
        />
      </section>
      {!canAct && (
        <RoleHint>
          Vetëm lexim: kërkesat i trajton roli Privatësi. Këtu shihen lloji, gjendja dhe afati, pa tekstin e
          anëtarit.
        </RoleHint>
      )}
      <FilterChips
        label="Cilat kërkesa shfaqen"
        pressedId="privacy-filters"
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
        emptyArt="qendra"
        detail={(row) => (opened === row.id ? detail(row) : null)}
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
          reason={confirming.step.confirm.reason}
          onClose={() => setConfirming(null)}
          onConfirm={(message) => move(confirming.row, confirming.step, message)}
        >
          <p>{confirming.step.confirm.text}</p>
        </ConfirmDialog>
      )}
      {writing && (
        <ConfirmDialog
          title={writing.kind === "answer" ? "Shkruaj anëtarit" : "Shënim i brendshëm"}
          subtitle={`${privacyTypeLabel(writing.row.request_type)} · ${writing.row.reference_number}`}
          confirmLabel={writing.kind === "answer" ? "Dërgo mesazhin" : "Ruaj shënimin"}
          busyLabel={writing.kind === "answer" ? "Duke dërguar…" : "Duke ruajtur…"}
          reason={{
            ...MESSAGE,
            label: writing.kind === "answer" ? "Mesazhi për anëtarin" : "Shënimi",
            hint:
              writing.kind === "answer"
                ? "Anëtari e merr si njoftim në portal. Kërkesa mbetet në gjendjen ku është."
                : "E sheh vetëm ekipi i privatësisë; anëtari nuk njoftohet.",
          }}
          onClose={() => setWriting(null)}
          onConfirm={async (text) => {
            const { row, kind } = writing;
            const result = await action<{ existing?: boolean }>(
              `privacy-note-${row.id}`,
              { action: "answer_privacy_request", requestId: row.id, kind, body: text },
              (data) =>
                data.existing
                  ? "Ky tekst ishte ruajtur tashmë."
                  : kind === "answer"
                    ? `Mesazhi për ${row.reference_number} u dërgua. Anëtari e sheh te njoftimet.`
                    : `Shënimi për ${row.reference_number} u ruajt në historinë e kërkesës.`,
              { quietFailure: true },
            );
            if (result.ok) afterChange(row);
            return result.ok ? null : aboutReason(result);
          }}
        />
      )}
      {correcting && (
        <CorrectionDialog
          row={correcting}
          onClose={() => setCorrecting(null)}
          onSave={async (field, value) => {
            const row = correcting;
            const label = FIELDS.find((item) => item.id === field)?.label ?? "Fusha";
            const result = await action(
              `privacy-correct-${row.id}`,
              { action: "correct_privacy_profile", requestId: row.id, field, value },
              `${label} u korrigjua për ${row.reference_number}. Anëtari u njoftua dhe auditi ruajti ndryshimin.`,
              { quietFailure: true },
            );
            if (result.ok) afterChange(row);
            return result.ok ? null : result;
          }}
        />
      )}
    </div>
  );
}

/* Changes one field of the member's profile after the request was verified. */
function CorrectionDialog({
  row,
  onClose,
  onSave,
}: {
  row: PrivacyRequest;
  onClose: () => void;
  onSave: (field: string, value: string) => Promise<ApiFailure | null>;
}) {
  const [field, setField] = useState("phone");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ field: "value" | "field" | null; message: string } | null>(null);
  const summary = useRef<HTMLDivElement>(null);
  const fieldId = useId(),
    valueId = useId();
  const current: Record<string, string | null | undefined> = {
    phone: row.requester_phone,
    first_name: row.requester_name?.split(" ")[0],
    last_name: row.requester_name?.split(" ").slice(1).join(" "),
    address: row.requester_address,
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!value.trim()) {
      setProblem({ field: "value", message: "Shkruaj vlerën e re." });
      document.getElementById(valueId)?.focus();
      return;
    }
    setBusy(true);
    setProblem(null);
    const failure = await onSave(field, value.trim());
    setBusy(false);
    if (failure) {
      const about = failure.field === "value" || failure.field === "field" ? failure.field : null;
      setProblem({ field: about, message: failure.error });
      if (about) document.getElementById(about === "value" ? valueId : fieldId)?.focus();
      else window.requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    onClose();
  }

  return (
    <AdminDialog
      title="Korrigjo të dhënat e profilit"
      subtitle={`${row.requester_name || "Anëtar"} · ${row.reference_number}`}
      onClose={onClose}
      busy={busy}
      onSubmit={submit}
      actions={
        <>
          <button type="button" className="admin-button" onClick={onClose} disabled={busy}>
            Anulo
          </button>
          <button type="submit" className="admin-button primary" disabled={busy}>
            {busy ? "Duke ruajtur…" : "Ruaj korrigjimin"}
          </button>
        </>
      }
    >
      <p>
        Ndrysho vetëm atë që anëtari kërkoi dhe që e ke verifikuar. Anëtari njoftohet; auditi ruan fushën, jo
        vlerat.
      </p>
      {row.details ? <p className="detail-text">{row.details}</p> : null}
      <FormField
        id={fieldId}
        label="Fusha"
        required
        error={problem?.field === "field" ? problem.message : undefined}
      >
        {(control) => (
          <select
            {...control}
            value={field}
            onChange={(event) => {
              setField(event.target.value);
              setProblem(null);
            }}
          >
            {FIELDS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <FormField
        id={valueId}
        label="Vlera e re"
        required
        hint={`Tani: ${current[field] || "nuk është plotësuar"}`}
        error={problem?.field === "value" ? problem.message : undefined}
      >
        {(control) => (
          <input
            {...control}
            type={field === "phone" ? "tel" : "text"}
            autoComplete="off"
            value={value}
            maxLength={field === "address" ? 160 : 80}
            onChange={(event) => {
              setValue(event.target.value);
              if (problem?.field === "value") setProblem(null);
            }}
          />
        )}
      </FormField>
      <FormErrorSummary
        title="Korrigjimi nuk u ruajt."
        problems={problem && !problem.field ? [{ message: problem.message }] : []}
        summaryRef={summary}
      />
    </AdminDialog>
  );
}
