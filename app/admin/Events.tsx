"use client";

import { FormEvent, useId, useRef, useState } from "react";
import { localToday } from "@/lib/birth-date";
import { formatDate, formatDateTime, formatNumber, formatTime } from "@/lib/format";
import { Art, eventArt } from "../components/Art";
import { FormErrorSummary, FormField } from "../components/FormField";
import { AdminDialog, ConfirmDialog } from "./AdminDialog";
import {
  eventState,
  kosovoTimestamp,
  relativeDay,
  unitName,
  unitOptionName,
  visibilityLabel,
} from "./adminText";
import type { AdminAction, AdminEvent, OrganizationUnitRow } from "./adminTypes";
import {
  AuditTrailLink,
  AdminTable,
  FilterChips,
  HelpNote,
  RecordFacts,
  RecordName,
  RoleHint,
  RowToggle,
  ShellIcon,
  StatePill,
  focusSoon,
  useNow,
  type Column,
} from "./AdminUi";

const DAY = 86_400_000;
/** The server accepts events up to two years ahead. */
const LATEST = 2 * 366 * DAY;

type Draft = {
  title: string;
  date: string;
  time: string;
  location: string;
  visibility: string;
  targetUnitId: string;
  capacity: string;
  description: string;
};
type Field = keyof Draft;
const FIELD_ORDER: Field[] = [
  "title",
  "date",
  "time",
  "location",
  "targetUnitId",
  "visibility",
  "capacity",
  "description",
];
/** The name the server gives a field, mapped to the input that shows it. */
const SERVER_FIELDS: Record<string, Field> = {
  title: "title",
  eventDate: "date",
  location: "location",
  visibility: "visibility",
  targetUnitId: "targetUnitId",
  capacity: "capacity",
  description: "description",
};

/** Where a published event is read: only public national events reach the public site. */
function eventReach(row: Pick<AdminEvent, "visibility" | "target_unit_id">) {
  const unit = row.target_unit_id || "national";
  if (row.visibility === "public" && unit === "national") return "në faqen publike dhe në portal";
  const readers = row.visibility === "public" ? "të gjitha llogaritë" : "anëtarët";
  return `në portal, për ${readers} e njësisë ${unitName(unit, "Niveli kombëtar")}`;
}

/** Who may read the event, in words that match its reach: "public" leaves the portal only for national events. */
function eventVisibility(row: Pick<AdminEvent, "visibility" | "target_unit_id">) {
  const unit = row.target_unit_id || "national";
  return row.visibility === "public" && unit !== "national"
    ? "Të gjitha llogaritë e njësisë"
    : visibilityLabel(row.visibility);
}

/** Who hears about a cancellation, in a sentence. */
function registrantsSentence(total: number) {
  if (total === 0) return "Askush nuk është regjistruar ende, prandaj askush nuk njoftohet.";
  return total === 1
    ? "Personi i regjistruar merr njoftim në portal me arsyen që shkruan këtu."
    : `${formatNumber(total)} persona të regjistruar ose në pritje marrin njoftim në portal me arsyen që shkruan këtu.`;
}

/** What "public" means for an event of this unit: only a national event reaches the public site. */
function publicOptionLabel(unitId: string) {
  return unitId === "national"
    ? "Publike: në faqen publike dhe në portal"
    : `E hapur për të gjitha llogaritë e njësisë, në portal (jo në faqen publike)`;
}

function emptyDraft(units: OrganizationUnitRow[], from?: AdminEvent): Draft {
  const fallbackUnit =
    units.find((unit) => unit.unit_type === "national")?.id ??
    units.find((unit) => unit.unit_type === "center")?.id ??
    units[0]?.id ??
    "national";
  return {
    title: from?.title ?? "",
    // A draft being edited, or a copy, keeps the event's own day while it is still ahead; otherwise
    // a week ahead of today in Kosovo, because the server refuses a moment that has passed.
    date:
      from && from.event_date > Date.now()
        ? localToday(new Date(from.event_date))
        : localToday(new Date(Date.now() + 7 * DAY)),
    time: from ? formatTime(from.event_date) : "18:00",
    location: from?.location ?? "",
    visibility: from && from.visibility !== "private" ? from.visibility : "members",
    targetUnitId:
      from && units.some((unit) => unit.id === from.target_unit_id) ? from.target_unit_id : fallbackUnit,
    capacity: String(from?.capacity ?? 100),
    description: from?.description ?? "",
  };
}

function validate(draft: Draft, now: number) {
  const problems: Partial<Record<Field, string>> = {};
  const title = draft.title.trim();
  if (!title) problems.title = "Shkruaj titullin e ngjarjes.";
  else if (title.length > 160) problems.title = "Titulli mund të ketë më së shumti 160 shenja.";
  const moment = kosovoTimestamp(draft.date, draft.time);
  if (!draft.date) problems.date = "Zgjidh datën e ngjarjes.";
  else if (!draft.time) problems.time = "Zgjidh orën e fillimit.";
  else if (moment === null) problems.date = "Data ose ora nuk është e vlefshme.";
  else if (moment <= now) problems.date = "Zgjidh një datë dhe orë që nuk ka kaluar.";
  else if (moment > now + LATEST) problems.date = "Data mund të jetë më së shumti dy vjet nga sot.";
  const location = draft.location.trim();
  if (!location) problems.location = "Shkruaj vendin ku mbahet ngjarja.";
  else if (location.length > 120) problems.location = "Vendi mund të ketë më së shumti 120 shenja.";
  if (!/^\d+$/.test(draft.capacity.trim()))
    problems.capacity = "Shkruaj kapacitetin si numër të plotë, për shembull 100.";
  else {
    const capacity = Number(draft.capacity.trim());
    if (capacity < 1 || capacity > 10000)
      problems.capacity = "Kapaciteti duhet të jetë nga 1 deri në 10.000 vende.";
  }
  if (draft.description.trim().length > 500)
    problems.description = "Përshkrimi mund të ketë më së shumti 500 shenja.";
  return { problems, moment };
}

export function AdminEvents({
  items,
  units,
  canAct,
  action,
}: {
  items: AdminEvent[];
  units: OrganizationUnitRow[];
  canAct: boolean;
  action: AdminAction;
}) {
  const now = useNow();
  const upcoming = items.filter((row) => row.event_date >= now && row.status !== "cancelled");
  const cancelled = items.filter((row) => row.status === "cancelled");
  const [filter, setFilter] = useState("upcoming");
  const [opened, setOpened] = useState("");
  const [form, setForm] = useState<{ from?: AdminEvent; editing?: boolean } | null>(null);
  const [publishing, setPublishing] = useState<AdminEvent | null>(null);
  const [cancelling, setCancelling] = useState<AdminEvent | null>(null);

  const rows =
    filter === "upcoming"
      ? upcoming
      : filter === "draft"
        ? upcoming.filter((row) => row.status === "draft")
        : filter === "past"
          ? items.filter((row) => row.event_date < now && row.status !== "cancelled").reverse()
          : filter === "cancelled"
            ? cancelled
            : items;
  const publishable = (row: AdminEvent) =>
    canAct && row.status === "draft" && row.visibility !== "private" && row.event_date > now;
  const cancellable = (row: AdminEvent) => canAct && row.status !== "cancelled" && row.event_date > now;

  /** After a change: the event's new state, or the event that took its place in the list. */
  function afterChange(row: AdminEvent) {
    const index = rows.findIndex((item) => item.id === row.id);
    const neighbours = [rows[index + 1], rows[index - 1]]
      .filter(Boolean)
      .map((item) => `event-${item.id}-open`);
    focusSoon(`event-${row.id}-state`, `event-${row.id}-open`, ...neighbours, "events-filter");
  }

  const columns: Column<AdminEvent>[] = [
    {
      id: "event",
      header: "Ngjarja",
      primary: true,
      width: "minmax(220px, 2fr)",
      cell: (row) => (
        <span className="record-with-art">
          <Art name={eventArt(row.title)} sizes="64px" />
          <RecordName name={row.title} note={row.location || "Pa vend të shënuar"} />
        </span>
      ),
    },
    {
      id: "date",
      header: "Data",
      width: "minmax(150px, 1fr)",
      cell: (row) => (
        <span className="date-cell">
          {formatDate(row.event_date, "short")}, {formatTime(row.event_date)}
          <small>{relativeDay(row.event_date, now)}</small>
        </span>
      ),
    },
    {
      id: "audience",
      header: "Audienca",
      cell: (row) => (
        <span>
          {unitName(row.target_unit_id || "national", "Niveli kombëtar")}
          <small>{eventVisibility(row)}</small>
        </span>
      ),
    },
    {
      id: "capacity",
      header: "Vende",
      align: "end",
      minor: true,
      width: "90px",
      cell: (row) => formatNumber(row.capacity),
    },
    {
      id: "status",
      header: "Statusi",
      width: "minmax(120px, 0.7fr)",
      cell: (row) =>
        row.status === "draft" && row.event_date < now ? (
          <StatePill state={{ label: "Draft i skaduar", tone: "neutral" }} />
        ) : (
          <StatePill state={eventState(row.status)} />
        ),
    },
    {
      id: "actions",
      header: "Veprimet",
      actions: true,
      cell: (row) => (
        <>
          {publishable(row) && (
            <button type="button" className="admin-button primary" onClick={() => setPublishing(row)}>
              <ShellIcon name="send" size={16} />
              Publiko<span className="sr-only"> {row.title}</span>
            </button>
          )}
          <RowToggle
            id={`event-${row.id}-open`}
            expanded={opened === row.id}
            verb="Hap"
            record={row.title}
            onClick={() => setOpened((current) => (current === row.id ? "" : row.id))}
          />
        </>
      ),
    },
  ];

  return (
    <div className="events-view">
      {!canAct && <RoleHint>Vetëm lexim: ngjarjet i krijon dhe i publikon roli Koordinim.</RoleHint>}
      <div className="admin-intro">
        <FilterChips
          label="Cilat ngjarje shfaqen"
          value={filter}
          onChange={setFilter}
          pressedId="events-filter"
          options={[
            { id: "upcoming", label: "Të ardhshme", count: upcoming.length },
            {
              id: "draft",
              label: "Drafte për publikim",
              count: upcoming.filter((row) => row.status === "draft").length,
            },
            {
              id: "past",
              label: "Të kaluara",
              count: items.filter((row) => row.event_date < now && row.status !== "cancelled").length,
            },
            ...(cancelled.length || filter === "cancelled"
              ? [{ id: "cancelled", label: "Të anuluara", count: cancelled.length }]
              : []),
            { id: "all", label: "Të gjitha", count: items.length },
          ]}
        />
        <HelpNote title="Nga drafti te publikimi">
          <p>
            Një ngjarje krijohet si draft dhe del te anëtarët vetëm pasi publikohet. Anëtari sheh vetëm
            ngjarjet e njësisë së tij.
          </p>
        </HelpNote>
        {canAct && (
          <div className="admin-intro-actions">
            <button type="button" className="admin-button primary" onClick={() => setForm({})}>
              <ShellIcon name="plus" size={16} />
              Ngjarje e re
            </button>
          </div>
        )}
      </div>
      <AdminTable
        caption="Ngjarjet"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        emptyArt="mbremja"
        detail={(row) =>
          opened === row.id ? (
            <>
              <p className="detail-state" id={`event-${row.id}-state`} tabIndex={-1}>
                Gjendja tani: <StatePill state={eventState(row.status)} />
              </p>
              {row.description ? <p className="detail-text">{row.description}</p> : null}
              <RecordFacts
                facts={[
                  ["Data dhe ora", formatDateTime(row.event_date, "weekday")],
                  ["Vendi", row.location || "Pa vend të shënuar"],
                  ["Njësia", unitName(row.target_unit_id || "national", "Niveli kombëtar")],
                  ["Kush e sheh", eventVisibility(row)],
                  ["Ku shfaqet", row.status === "cancelled" ? "Askund; ngjarja u anulua" : eventReach(row)],
                  ["Vende", formatNumber(row.capacity)],
                  ...(row.status !== "draft"
                    ? ([
                        ["Të regjistruar", formatNumber(row.going_count ?? 0)],
                        ["Në listën e pritjes", formatNumber(row.waitlist_count ?? 0)],
                      ] as Array<[string, string]>)
                    : []),
                ]}
              />
              <AuditTrailLink query={row.title} name={row.title} />
              {canAct && (
                <div className="detail-actions">
                  {row.status === "draft" && (
                    <button
                      type="button"
                      className="admin-button primary"
                      onClick={() => setForm({ from: row, editing: true })}
                    >
                      <ShellIcon name="pencil" size={16} />
                      Ndrysho draftin
                    </button>
                  )}
                  <button type="button" className="admin-button" onClick={() => setForm({ from: row })}>
                    <ShellIcon name="copy" size={16} />
                    Krijo një draft të ri nga kjo ngjarje
                  </button>
                  {cancellable(row) && (
                    <button type="button" className="admin-button warn" onClick={() => setCancelling(row)}>
                      <ShellIcon name="ban" size={16} />
                      {row.status === "published" ? "Anulo ngjarjen" : "Hidh draftin"}
                    </button>
                  )}
                  {row.visibility === "private" ? (
                    <p>Ngjarjet me ftesë nuk publikohen derisa të ketë modul ftesash.</p>
                  ) : row.status === "draft" && row.event_date <= now ? (
                    <p>Data e këtij drafti ka kaluar; ndrysho draftin me një datë të ardhshme.</p>
                  ) : row.status === "published" ? (
                    <p>
                      Për një ndryshim, krijo një draft të ri nga kjo ngjarje, publikoje, pastaj anuloje këtë:
                      të regjistruarit njoftohen me arsyen.
                    </p>
                  ) : null}
                </div>
              )}
            </>
          ) : null
        }
        empty={
          <>
            <strong>
              {filter === "past"
                ? "Asnjë ngjarje e kaluar."
                : filter === "draft"
                  ? "Asnjë draft nuk pret publikimin."
                  : filter === "cancelled"
                    ? "Asnjë ngjarje e anuluar."
                    : "Asnjë ngjarje e ardhshme."}
            </strong>
            <p>
              {canAct
                ? "Krijo një ngjarje të re; ajo ruhet si draft derisa ta publikosh."
                : "Ngjarjet e krijuara nga koordinatorët shfaqen këtu."}
            </p>
            {canAct && (
              <button type="button" className="admin-button" onClick={() => setForm({})}>
                <ShellIcon name="plus" size={16} />
                Ngjarje e re
              </button>
            )}
          </>
        }
      />
      {form && (
        <EventForm
          units={units}
          from={form.from}
          editing={form.editing}
          action={action}
          onClose={() => setForm(null)}
          onSaved={(id) => focusSoon(`event-${id}-state`, `event-${id}-open`, "events-filter")}
        />
      )}
      {publishing && (
        <ConfirmDialog
          title="Publiko ngjarjen"
          subtitle={`${publishing.title} · ${formatDateTime(publishing.event_date)}`}
          confirmLabel="Publiko ngjarjen"
          busyLabel="Duke publikuar…"
          onClose={() => setPublishing(null)}
          onConfirm={async () => {
            const row = publishing;
            const result = await action<{ existing?: boolean }>(
              `event-${row.id}`,
              // Publishes only the draft shown here; one changed in between is refused.
              { action: "publish_event", eventId: row.id, updatedAt: row.updated_at },
              (data) =>
                data.existing
                  ? `«${row.title}» ishte publikuar tashmë.`
                  : `«${row.title}» u publikua dhe tani shfaqet ${eventReach(row)}.`,
              { quietFailure: true },
            );
            if (result.ok) afterChange(row);
            return result.ok ? null : result;
          }}
        >
          <p>
            Ngjarja shfaqet menjëherë {eventReach(publishing)}. Pas publikimit nuk kthehet në draft; mund ta
            anulosh, dhe të regjistruarit njoftohen.
          </p>
        </ConfirmDialog>
      )}
      {cancelling && (
        <ConfirmDialog
          title={cancelling.status === "published" ? "Anulo ngjarjen" : "Hidh draftin"}
          subtitle={`${cancelling.title} · ${formatDateTime(cancelling.event_date)}`}
          confirmLabel={cancelling.status === "published" ? "Anulo ngjarjen" : "Hidh draftin"}
          cancelLabel="Lëre siç është"
          busyLabel="Duke ruajtur…"
          danger
          reason={{
            label:
              cancelling.status === "published"
                ? "Pse anulohet? Të regjistruarit e lexojnë"
                : "Pse hidhet drafti? Ruhet në audit",
            minLength: 10,
            maxLength: 300,
          }}
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            const row = cancelling;
            const result = await action<{ existing?: boolean; notified?: number }>(
              `event-${row.id}`,
              { action: "cancel_event", eventId: row.id, reason },
              (data) =>
                data.existing
                  ? `«${row.title}» ishte anuluar tashmë.`
                  : data.notified
                    ? `«${row.title}» u anulua. ${formatNumber(data.notified)} ${data.notified === 1 ? "person i regjistruar u njoftua" : "persona të regjistruar u njoftuan"} me arsyen.`
                    : row.status === "draft"
                      ? `Drafti «${row.title}» u hodh dhe ruhet te «Të anuluara».`
                      : `«${row.title}» u anulua dhe nuk shfaqet më. Askush nuk ishte regjistruar.`,
              { quietFailure: true },
            );
            if (result.ok) afterChange(row);
            return result.ok ? null : result;
          }}
        >
          {cancelling.status === "published" ? (
            <p>
              Ngjarja hiqet menjëherë nga portali
              {cancelling.target_unit_id === "national" ? " dhe nga faqja publike" : ""}.{" "}
              {registrantsSentence((cancelling.going_count ?? 0) + (cancelling.waitlist_count ?? 0))} Anulimi
              nuk kthehet.
            </p>
          ) : (
            <p>Drafti nuk ishte publikuar, prandaj askush nuk njoftohet. Ai mbetet në listë si i anuluar.</p>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}

function EventForm({
  units,
  from,
  editing = false,
  action,
  onClose,
  onSaved,
}: {
  units: OrganizationUnitRow[];
  from?: AdminEvent;
  /** Change this draft in place instead of saving a new one from it. */
  editing?: boolean;
  action: AdminAction;
  onClose: () => void;
  /** Where focus continues once the draft is saved. */
  onSaved?: (id: string) => void;
}) {
  const target = editing ? from : undefined;
  const [draft, setDraft] = useState(() => emptyDraft(units, from));
  const [problems, setProblems] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const running = useRef(false);
  const summary = useRef<HTMLDivElement>(null);
  const prefix = useId();
  const fieldId = (field: Field) => `${prefix}-${field}`;
  const update = (field: Field) => (value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    if (problems[field]) setProblems((current) => ({ ...current, [field]: undefined }));
  };

  function show(found: Partial<Record<Field, string>>) {
    setProblems(found);
    const first = FIELD_ORDER.find((field) => found[field]);
    window.requestAnimationFrame(() => {
      if (first) document.getElementById(fieldId(first))?.focus();
      else summary.current?.focus();
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (running.current) return;
    setFailure("");
    const { problems: found, moment } = validate(draft, Date.now());
    if (Object.values(found).some(Boolean) || moment === null) {
      show(found);
      return;
    }
    running.current = true;
    setBusy(true);
    const result = await action<{ id?: string }>(
      target ? `event-${target.id}` : "event-create",
      {
        action: target ? "edit_event" : "create_event",
        // The version the form was opened on: a change someone else saved in between is refused, not overwritten.
        ...(target ? { eventId: target.id, updatedAt: target.updated_at } : {}),
        title: draft.title.trim(),
        eventDate: moment,
        visibility: draft.visibility,
        capacity: Number(draft.capacity.trim()),
        description: draft.description.trim(),
        location: draft.location.trim(),
        targetUnitId: draft.targetUnitId,
      },
      target
        ? `Ndryshimet në draftin «${draft.title.trim()}» u ruajtën.`
        : `Drafti «${draft.title.trim()}» u ruajt. Publikoje kur të jetë gati.`,
      { quietFailure: true },
    );
    running.current = false;
    setBusy(false);
    if (result.ok) {
      onClose();
      const id = result.data.id ?? target?.id;
      if (id) onSaved?.(id);
      return;
    }
    const field = result.field ? SERVER_FIELDS[result.field] : undefined;
    if (field) show({ [field]: result.error });
    else {
      setFailure(result.error);
      window.requestAnimationFrame(() => summary.current?.focus());
    }
  }

  const listed = FIELD_ORDER.filter((field) => problems[field]).map((field) => ({
    fieldId: fieldId(field),
    message: problems[field],
  }));
  return (
    <AdminDialog
      title={target ? "Ndrysho draftin" : from ? "Draft i ri nga një ngjarje ekzistuese" : "Ngjarje e re"}
      subtitle={
        target
          ? "Mbetet draft. Anëtarët e shohin vetëm pasi ta publikosh."
          : "Ruhet si draft. Anëtarët e shohin vetëm pasi ta publikosh."
      }
      wide
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      actions={
        <>
          <button type="button" className="admin-button" onClick={onClose} disabled={busy}>
            Anulo
          </button>
          <button type="submit" className="admin-button primary" disabled={busy}>
            {busy ? "Duke ruajtur…" : target ? "Ruaj ndryshimet" : "Ruaj draftin"}
          </button>
        </>
      }
    >
      <div className="admin-form">
        <FormErrorSummary
          title="Drafti nuk u ruajt."
          problems={failure ? [{ message: failure }] : listed}
          summaryRef={summary}
        />
        <FormField label="Titulli" required id={fieldId("title")} error={problems.title} className="wide">
          {(control) => (
            <input
              {...control}
              value={draft.title}
              maxLength={160}
              autoComplete="off"
              placeholder="P.sh. Takimi i anëtarëve të Qendrës"
              onChange={(event) => update("title")(event.target.value)}
            />
          )}
        </FormField>
        <FormField label="Data" required id={fieldId("date")} error={problems.date} hint="Ora e Kosovës.">
          {(control) => (
            <input
              {...control}
              type="date"
              value={draft.date}
              min={localToday()}
              onChange={(event) => update("date")(event.target.value)}
            />
          )}
        </FormField>
        <FormField label="Ora e fillimit" required id={fieldId("time")} error={problems.time}>
          {(control) => (
            <input
              {...control}
              type="time"
              step={900}
              value={draft.time}
              onChange={(event) => update("time")(event.target.value)}
            />
          )}
        </FormField>
        <FormField label="Vendi" required id={fieldId("location")} error={problems.location}>
          {(control) => (
            <input
              {...control}
              value={draft.location}
              maxLength={120}
              placeholder="P.sh. Salla e Qendrës, Prishtinë"
              onChange={(event) => update("location")(event.target.value)}
            />
          )}
        </FormField>
        <FormField
          label="Njësia organizative"
          required
          id={fieldId("targetUnitId")}
          error={problems.targetUnitId}
          hint="Ngjarja shfaqet te anëtarët e kësaj njësie."
        >
          {(control) => (
            <select
              {...control}
              value={draft.targetUnitId}
              onChange={(event) => update("targetUnitId")(event.target.value)}
            >
              {units.map((unit) => (
                <option value={unit.id} key={unit.id}>
                  {unitOptionName(unit.name, unit.unit_type)}
                </option>
              ))}
            </select>
          )}
        </FormField>
        <FormField label="Kush e sheh" required id={fieldId("visibility")} error={problems.visibility}>
          {(control) => (
            <select
              {...control}
              value={draft.visibility}
              onChange={(event) => update("visibility")(event.target.value)}
            >
              <option value="members">Vetëm anëtarët e njësisë</option>
              <option value="public">{publicOptionLabel(draft.targetUnitId)}</option>
            </select>
          )}
        </FormField>
        {target?.visibility === "private" && (
          <p className="detail-note">
            Ky draft ishte me ftesë. Ftesat nuk mbështeten ende, prandaj pas ruajtjes e shohin anëtarët e
            njësisë sapo ta publikosh.
          </p>
        )}
        <FormField
          label="Vende"
          required
          id={fieldId("capacity")}
          error={problems.capacity}
          hint="Nga 1 deri në 10.000."
        >
          {(control) => (
            <input
              {...control}
              inputMode="numeric"
              value={draft.capacity}
              maxLength={5}
              onChange={(event) => update("capacity")(event.target.value)}
            />
          )}
        </FormField>
        <FormField
          label="Përshkrimi"
          optional
          id={fieldId("description")}
          error={problems.description}
          className="wide"
          hint={<span className="admin-counter">{draft.description.trim().length} nga 500 shenja</span>}
        >
          {(control) => (
            <textarea
              {...control}
              rows={4}
              value={draft.description}
              maxLength={500}
              onChange={(event) => update("description")(event.target.value)}
            />
          )}
        </FormField>
      </div>
    </AdminDialog>
  );
}
