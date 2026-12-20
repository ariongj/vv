"use client";

import { FormEvent, useId, useRef, useState } from "react";
import { formatDate, formatNumber, formatTime } from "@/lib/format";
import { FormErrorSummary, FormField } from "../components/FormField";
import { ConfirmDialog } from "./AdminDialog";
import { campaignState, channelLabel, languageLabel, unitName, unitOptionName } from "./adminText";
import type { AdminAction, CampaignTest, OrganizationUnitRow } from "./adminTypes";
import {
  AdminTable,
  AuditTrailLink,
  RecordName,
  RoleHint,
  RowToggle,
  SectionHead,
  ShellIcon,
  StatePill,
  type Column,
} from "./AdminUi";

type Field = "channel" | "language" | "targetUnitId" | "title" | "message";
const FIELD_ORDER: Field[] = ["channel", "language", "targetUnitId", "title", "message"];
type Draft = Record<Field, string>;

const CHANNELS = [
  { id: "inapp", label: "Brenda portalit", note: "Mesazhi del në portalin e çdo anëtari të audiencës." },
  {
    id: "email",
    label: "Email, vetëm provë",
    note: "Numërohen anëtarët me pëlqim për email; asgjë nuk dërgohet.",
  },
  { id: "sms", label: "SMS, vetëm provë", note: "Numërohen anëtarët me pëlqim për SMS; asgjë nuk dërgohet." },
  {
    id: "push",
    label: "Njoftim push, vetëm provë",
    note: "Numërohen anëtarët me pëlqim për push; asgjë nuk dërgohet.",
  },
];

function validate(draft: Draft) {
  const problems: Partial<Record<Field, string>> = {};
  const title = draft.title.trim();
  const message = draft.message.trim();
  if (!title) problems.title = "Shkruaj titullin e njoftimit.";
  else if (title.length > 160) problems.title = "Titulli mund të ketë më së shumti 160 shenja.";
  if (message.length < 10) problems.message = "Mesazhi duhet të ketë së paku 10 shenja.";
  else if (message.length > 800) problems.message = "Mesazhi mund të ketë më së shumti 800 shenja.";
  return problems;
}

/*
 * Messages to a part of the organization. Delivery inside the portal is real
 * for the chosen audience; email, SMS and push only count who would receive
 * them, because no outside provider is connected in this environment.
 */
export function Communications({
  tests,
  units,
  canAct,
  action,
}: {
  tests: CampaignTest[];
  units: OrganizationUnitRow[];
  canAct: boolean;
  action: AdminAction;
}) {
  const defaultUnit =
    units.find((unit) => unit.unit_type === "national")?.id ??
    units.find((unit) => unit.unit_type === "center")?.id ??
    units[0]?.id ??
    "national";
  const [draft, setDraft] = useState<Draft>({
    channel: "inapp",
    language: "sq",
    targetUnitId: defaultUnit,
    title: "",
    message: "",
  });
  const [problems, setProblems] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState("");
  const running = useRef(false);
  const summary = useRef<HTMLDivElement>(null);
  const prefix = useId();
  const fieldId = (field: Field) => `${prefix}-${field}`;
  const selectedUnit = units.find((unit) => unit.id === draft.targetUnitId);
  const channel = CHANNELS.find((item) => item.id === draft.channel) ?? CHANNELS[0];
  const delivers = draft.channel === "inapp";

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

  async function send() {
    if (running.current) return null;
    running.current = true;
    setBusy(true);
    const title = draft.title.trim();
    const result = await action<{ recipientCount?: number; deliveryPerformed?: boolean }>(
      "campaign",
      {
        action: "test_campaign",
        channel: draft.channel,
        language: draft.language,
        title,
        message: draft.message.trim(),
        targetUnitId: draft.targetUnitId,
      },
      (data) =>
        data.deliveryPerformed
          ? `«${title}» u dërgua në portalet e ${formatNumber(data.recipientCount ?? 0)} anëtarëve.`
          : `Prova u ruajt: ${formatNumber(data.recipientCount ?? 0)} anëtarë do ta merrnin me ${channelLabel(draft.channel).toLowerCase()}. Asgjë nuk u dërgua.`,
      { quietFailure: true },
    );
    running.current = false;
    setBusy(false);
    if (result.ok) {
      setDraft((current) => ({ ...current, title: "", message: "" }));
      setProblems({});
      setFailure("");
      return null;
    }
    // A problem with one field is shown next to it in the form, which a
    // confirmation dialog would otherwise cover; anything else stays in view.
    const field = result.field as Field | undefined;
    if (field && FIELD_ORDER.includes(field)) {
      show({ [field]: result.error });
      return null;
    }
    setFailure(result.error);
    if (!confirming) window.requestAnimationFrame(() => summary.current?.focus());
    return result;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setFailure("");
    const found = validate(draft);
    if (Object.values(found).some(Boolean)) {
      show(found);
      return;
    }
    if (delivers) setConfirming(true);
    else void send();
  }

  const listed = FIELD_ORDER.filter((field) => problems[field]).map((field) => ({
    fieldId: fieldId(field),
    message: problems[field],
  }));

  const columns: Column<CampaignTest>[] = [
    {
      id: "title",
      header: "Njoftimi",
      primary: true,
      width: "minmax(220px, 2fr)",
      cell: (row) => <RecordName name={row.title} note={languageLabel(row.language)} />,
    },
    {
      id: "audience",
      header: "Audienca",
      cell: (row) => unitName(row.target_unit_id || "national", "Niveli kombëtar"),
    },
    { id: "channel", header: "Kanali", minor: true, cell: (row) => channelLabel(row.channel) },
    {
      id: "recipients",
      header: "Marrës",
      align: "end",
      width: "90px",
      cell: (row) => formatNumber(row.recipient_count),
    },
    {
      id: "result",
      header: "Rezultati",
      width: "minmax(170px, 1fr)",
      cell: (row) => <StatePill state={campaignState(row.status)} />,
    },
    {
      id: "date",
      header: "Data",
      width: "minmax(130px, 0.8fr)",
      cell: (row) => `${formatDate(row.created_at, "short")}, ${formatTime(row.created_at)}`,
    },
    {
      id: "actions",
      header: "Veprimet",
      actions: true,
      cell: (row) => (
        <RowToggle
          expanded={opened === row.id}
          verb="Lexo"
          record={row.title}
          onClick={() => setOpened((current) => (current === row.id ? "" : row.id))}
        />
      ),
    },
  ];

  return (
    <div className="communications-view">
      {canAct ? (
        <div className="compose-layout">
          <form className="admin-panel admin-form compose-form" onSubmit={submit} noValidate>
            <SectionHead
              title="Njoftim i ri"
              icon="megaphone"
              note="Zgjidh audiencën sipas pemës organizative."
            />
            <FormErrorSummary
              title="Njoftimi nuk u dërgua."
              problems={failure ? [{ message: failure }] : listed}
              summaryRef={summary}
            />
            <FormField
              label="Kanali"
              required
              id={fieldId("channel")}
              error={problems.channel}
              hint={channel.note}
            >
              {(control) => (
                <select
                  {...control}
                  value={draft.channel}
                  onChange={(event) => update("channel")(event.target.value)}
                >
                  {CHANNELS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              )}
            </FormField>
            <FormField
              label="Gjuha e marrësve"
              required
              id={fieldId("language")}
              error={problems.language}
              hint="Merr vetëm anëtarët që kanë zgjedhur këtë gjuhë."
            >
              {(control) => (
                <select
                  {...control}
                  value={draft.language}
                  onChange={(event) => update("language")(event.target.value)}
                >
                  <option value="sq">Shqip</option>
                  <option value="sr">Srpski</option>
                  <option value="en">English</option>
                </select>
              )}
            </FormField>
            <FormField
              label="Audienca"
              required
              id={fieldId("targetUnitId")}
              error={problems.targetUnitId}
              className="wide"
            >
              {(control) => (
                <select
                  {...control}
                  value={draft.targetUnitId}
                  onChange={(event) => update("targetUnitId")(event.target.value)}
                >
                  {units.map((unit) => (
                    <option value={unit.id} key={unit.id}>
                      {unitOptionName(unit.name, unit.unit_type)} ·{" "}
                      {formatNumber(Number(unit.member_count) || 0)} anëtarë aktivë
                    </option>
                  ))}
                </select>
              )}
            </FormField>
            <FormField label="Titulli" required id={fieldId("title")} error={problems.title} className="wide">
              {(control) => (
                <input
                  {...control}
                  value={draft.title}
                  maxLength={160}
                  autoComplete="off"
                  placeholder="P.sh. Takimi i Qendrës u publikua"
                  onChange={(event) => update("title")(event.target.value)}
                />
              )}
            </FormField>
            <FormField
              label="Mesazhi"
              required
              id={fieldId("message")}
              error={problems.message}
              className="wide"
              hint={<span className="admin-counter">{draft.message.trim().length} nga 800 shenja</span>}
            >
              {(control) => (
                <textarea
                  {...control}
                  rows={5}
                  value={draft.message}
                  maxLength={800}
                  onChange={(event) => update("message")(event.target.value)}
                />
              )}
            </FormField>
            <div className="admin-form-actions">
              <p className="compose-reach">
                Deri në <strong>{formatNumber(Number(selectedUnit?.member_count) || 0)}</strong> anëtarë
                aktivë në {selectedUnit?.name ?? "audiencën e zgjedhur"}; numri i saktë varet nga gjuha dhe
                pëlqimi.
              </p>
              <button type="submit" className="admin-button primary" disabled={busy}>
                <ShellIcon name={delivers ? "send" : "check"} size={16} />
                {busy ? "Duke dërguar…" : delivers ? "Dërgo në portal" : "Krijo provën, pa dërgim"}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <RoleHint>Vetëm lexim: njoftimet i dërgon roli Koordinim.</RoleHint>
      )}

      <section className="admin-section">
        <SectionHead
          title="Njoftimet e fundit"
          icon="bell"
          note="Dërgimet në portal dhe provat e kanaleve të tjera."
        />
        <AdminTable
          caption="Njoftimet e fundit"
          columns={columns}
          rows={tests}
          rowKey={(row) => row.id}
          emptyArt="njoftimet"
          detail={(row) =>
            opened === row.id ? (
              <>
                <p className="detail-text">{row.body || "Teksti i kësaj prove nuk u ruajt."}</p>
                <AuditTrailLink query={row.title} name={row.title} />
              </>
            ) : null
          }
          empty={
            <>
              <strong>Ende nuk është dërguar asnjë njoftim.</strong>
              <p>Njoftimet dhe provat e audiencës shfaqen këtu pasi të krijohen.</p>
            </>
          }
        />
      </section>

      {confirming && (
        <ConfirmDialog
          title="Dërgo njoftimin në portal"
          subtitle={draft.title.trim()}
          confirmLabel="Dërgo tani"
          busyLabel="Duke dërguar…"
          onClose={() => setConfirming(false)}
          onConfirm={send}
        >
          <p>
            Njoftimi del menjëherë në portalin e anëtarëve aktivë të njësisë{" "}
            <strong>
              {selectedUnit ? unitOptionName(selectedUnit.name, selectedUnit.unit_type) : "së zgjedhur"}
            </strong>{" "}
            që kanë zgjedhur gjuhën {languageLabel(draft.language)}. Një njoftim i dërguar nuk mund të
            tërhiqet.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
