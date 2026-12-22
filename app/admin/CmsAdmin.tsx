"use client";

import { FormEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { formatDate, formatDateTime } from "@/lib/format";
import { FormErrorSummary, FormField } from "../components/FormField";
import { adminRead, adminWrite, type ApiFailure } from "./adminApi";
import { AdminDialog, ConfirmDialog } from "./AdminDialog";
import { contentState, languageLabel, surfaceLabel, unitName, unitOptionName } from "./adminText";
import type { AdminRole } from "./adminTypes";
import {
  AuditTrailLink,
  AdminTable,
  FilterChips,
  HelpNote,
  ModuleFailure,
  ModuleLoading,
  RecordFacts,
  RecordName,
  RoleHint,
  RowToggle,
  ShellIcon,
  StatePill,
  focusSoon,
  type Column,
} from "./AdminUi";

type ContentItem = {
  id: string;
  title: string;
  language: string;
  surface: string;
  body: string;
  target_unit_id: string;
  status: string;
  version: number;
  updated_at: number;
  /** The version members read now; null when nothing of the item is published. */
  live_version?: number | null;
};
type ContentVersion = {
  id: string;
  version: number;
  title: string;
  body: string;
  status: string;
  created_at: number;
};
type OrganizationUnit = { id: string; name: string; type: string; parentId?: string | null };
type CmsRead = { contentItems?: ContentItem[]; organizationUnits?: OrganizationUnit[] };

type Field = "title" | "language" | "surface" | "targetUnitId" | "content";
const FIELD_ORDER: Field[] = ["title", "language", "surface", "targetUnitId", "content"];
type Draft = Record<Field, string>;

const LOAD_FAILED = "Përmbajtja nuk u lexua. Provo përsëri.";
const SAVE_FAILED = "Përmbajtja nuk u ruajt. Provo përsëri.";

function validate(draft: Draft) {
  const problems: Partial<Record<Field, string>> = {};
  const title = draft.title.trim();
  const content = draft.content.trim();
  if (!title) problems.title = "Shkruaj titullin e përmbajtjes.";
  else if (title.length > 160) problems.title = "Titulli mund të ketë më së shumti 160 shenja.";
  if (content.length < 10) problems.content = "Shkruaj së paku 10 shenja përmbajtje.";
  else if (content.length > 4000) problems.content = "Përmbajtja mund të ketë më së shumti 4.000 shenja.";
  return problems;
}

/*
 * Pages and notices with an owner, a version history and an audit entry for
 * every publication. A draft never reaches members; publishing makes exactly
 * the version that was read public, never a newer one nobody here has seen.
 */
export function CmsAdmin({
  actorRole,
  onDone,
}: {
  actorRole: AdminRole;
  onDone: (message: string, type?: "success" | "error") => void;
}) {
  const [items, setItems] = useState<ContentItem[]>([]);
  const [units, setUnits] = useState<OrganizationUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState("all");
  const [opened, setOpened] = useState("");
  const [editing, setEditing] = useState<{ source: ContentItem | null } | null>(null);
  const [publishing, setPublishing] = useState<ContentItem | null>(null);
  const [withdrawing, setWithdrawing] = useState<ContentItem | null>(null);
  const sequence = useRef(0);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    const run = ++sequence.current;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setLoading(true);
    setLoadError("");
    const result = await adminRead<CmsRead>(
      new URLSearchParams({ scope: "cms", adminRole: actorRole }),
      LOAD_FAILED,
      current.signal,
    );
    if (run !== sequence.current) return null;
    setLoading(false);
    if (!result.ok) {
      setLoadError(result.error);
      return null;
    }
    const nextItems = result.data.contentItems ?? [];
    setItems(nextItems);
    setUnits(result.data.organizationUnits ?? []);
    return nextItems;
  }, [actorRole]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(timer);
      sequence.current += 1;
      controller.current?.abort();
    };
  }, [load]);

  const canEdit = actorRole === "coordinator";
  const drafts = items.filter((item) => item.status === "draft");
  // An item is live while members read one of its versions, also when a newer draft waits on top of it.
  const published = items.filter((item) => item.status === "published" || Boolean(item.live_version));
  const withdrawn = items.filter((item) => item.status === "withdrawn");
  const rows =
    filter === "draft"
      ? drafts
      : filter === "published"
        ? published
        : filter === "withdrawn"
          ? withdrawn
          : items;
  const unitLabel = (id: string) =>
    units.find((unit) => unit.id === id)?.name ?? unitName(id, "Njësi e panjohur");
  /** Where a published version is read: only national public content reaches the public site. */
  const whereShown = (item: ContentItem) => {
    const unit = item.target_unit_id || "national";
    if (item.surface === "public" && unit === "national") return "në faqen publike dhe në portal";
    const place = item.surface === "resources" ? "te burimet në portal" : "në portalin e anëtarit";
    return unit === "national"
      ? `${place}, për të gjithë anëtarët`
      : `${place}, për anëtarët e njësisë ${unitLabel(unit)}`;
  };

  /** The surface in words that match its reach: local content marked public is read in the portal of its unit. */
  const surfaceOf = (item: ContentItem) =>
    item.surface === "public" && (item.target_unit_id || "national") !== "national"
      ? "Portali i njësisë (jo faqja publike)"
      : surfaceLabel(item.surface);

  // The list, its filters and its count appear once something has been read; until then the module
  // shows that it is reading or why the read failed.
  const listShown = !((loading || loadError) && !items.length);

  /** After a change: the item's new state, or the item that took its place in the list. */
  function afterChange(item: ContentItem) {
    const index = rows.findIndex((row) => row.id === item.id);
    const neighbours = [rows[index + 1], rows[index - 1]].filter(Boolean).map((row) => `cms-${row.id}-open`);
    focusSoon(`cms-${item.id}-state`, `cms-${item.id}-open`, ...neighbours, "cms-filter");
  }

  const columns: Column<ContentItem>[] = [
    {
      id: "title",
      header: "Përmbajtja",
      primary: true,
      width: "minmax(240px, 2.2fr)",
      cell: (item) => (
        <RecordName name={item.title} note={`${surfaceOf(item)} · ${unitLabel(item.target_unit_id)}`} />
      ),
    },
    {
      id: "language",
      header: "Gjuha",
      minor: true,
      width: "minmax(90px, 0.6fr)",
      cell: (item) => languageLabel(item.language),
    },
    {
      id: "version",
      header: "Versioni",
      align: "end",
      width: "80px",
      cell: (item) => `v${item.version}`,
    },
    {
      id: "updated",
      header: "Ndryshuar",
      width: "minmax(110px, 0.7fr)",
      cell: (item) => formatDate(item.updated_at, "short"),
    },
    {
      id: "status",
      header: "Statusi",
      width: "minmax(110px, 0.7fr)",
      cell: (item) =>
        item.status === "draft" && item.live_version ? (
          <span className="state-with-note">
            <StatePill state={{ label: `Publikuar v${item.live_version}`, tone: "success" }} />
            <small>Draft v{item.version} në pritje</small>
          </span>
        ) : (
          <StatePill state={contentState(item.status)} />
        ),
    },
    {
      id: "actions",
      header: "Veprimet",
      actions: true,
      cell: (item) => (
        <>
          {canEdit && item.status !== "published" && (
            <button type="button" className="admin-button primary" onClick={() => setPublishing(item)}>
              <ShellIcon name="send" size={16} />
              Publiko<span className="sr-only"> {item.title}</span>
            </button>
          )}
          <RowToggle
            id={`cms-${item.id}-open`}
            expanded={opened === item.id}
            verb="Hap"
            record={item.title}
            onClick={() => setOpened((current) => (current === item.id ? "" : item.id))}
          />
        </>
      ),
    },
  ];

  return (
    <div className="cms-view">
      {!canEdit && <RoleHint>Vetëm lexim: përmbajtjen e shkruan dhe e publikon roli Koordinim.</RoleHint>}
      <div className="admin-intro">
        {listShown && (
          <FilterChips
            label="Cila përmbajtje shfaqet"
            value={filter}
            onChange={setFilter}
            pressedId="cms-filter"
            options={[
              { id: "all", label: "Të gjitha", count: items.length },
              { id: "draft", label: "Drafte", count: drafts.length },
              { id: "published", label: "Të publikuara", count: published.length },
              ...(withdrawn.length || filter === "withdrawn"
                ? [{ id: "withdrawn", label: "Të tërhequra", count: withdrawn.length }]
                : []),
            ]}
          />
        )}
        <HelpNote title="Nga drafti te publikimi">
          <p>
            Drafti ruhet në bazë dhe del te lexuesit vetëm pasi publikohet. Përmbajtja lokale shfaqet në
            portalet e Qendrës ose Pikës.
          </p>
          <p>
            Shqipja është gjuha bazë. Kur mungon një publikim në gjuhën e kërkuar, portali shfaq versionin
            shqip dhe e thotë qartë.
          </p>
        </HelpNote>
        {canEdit && (
          <div className="admin-intro-actions">
            <button
              type="button"
              className="admin-button primary"
              onClick={() => setEditing({ source: null })}
            >
              <ShellIcon name="plus" size={16} />
              Përmbajtje e re
            </button>
          </div>
        )}
      </div>
      {!listShown && loading ? (
        <ModuleLoading label="Duke lexuar përmbajtjen…" />
      ) : !listShown ? (
        <ModuleFailure
          title="Përmbajtja nuk u lexua."
          message={loadError}
          onRetry={() => void load()}
          busy={loading}
        />
      ) : (
        <>
          {loadError && (
            <div className="table-message failed" role="alert">
              <span>{loadError}</span>
              <button type="button" className="admin-button" onClick={() => void load()} disabled={loading}>
                Provo përsëri
              </button>
            </div>
          )}
          <AdminTable
            caption="Përmbajtja"
            columns={columns}
            rows={rows}
            rowKey={(item) => item.id}
            busy={loading}
            emptyArt="njoftimet"
            detail={(item) =>
              opened === item.id ? (
                <>
                  <p className="detail-state" id={`cms-${item.id}-state`} tabIndex={-1}>
                    Gjendja tani:{" "}
                    {item.status === "draft" && item.live_version ? (
                      <>
                        <StatePill state={{ label: `Publikuar v${item.live_version}`, tone: "success" }} />
                        <span>draft v{item.version} në pritje</span>
                      </>
                    ) : (
                      <StatePill state={contentState(item.status)} />
                    )}
                  </p>
                  <p className="detail-text">{item.body}</p>
                  <RecordFacts
                    facts={[
                      ["Vendi i shfaqjes", surfaceOf(item)],
                      ["Njësia organizative", unitLabel(item.target_unit_id)],
                      ["Gjuha", languageLabel(item.language)],
                      ["Versioni", `v${item.version}`],
                      ["Ndryshimi i fundit", formatDateTime(item.updated_at)],
                    ]}
                  />
                  {item.status === "draft" && item.live_version ? (
                    <p className="detail-note">
                      Anëtarët lexojnë ende versionin e publikuar v{item.live_version} derisa të publikosh
                      këtë draft.
                    </p>
                  ) : item.status === "withdrawn" ? (
                    <p className="detail-note">
                      Tërhequr nga publikimi: nuk shfaqet askund derisa ta publikosh përsëri.
                    </p>
                  ) : null}
                  <ContentHistory item={item} actorRole={actorRole} />
                  <AuditTrailLink query={item.title} name={item.title} />
                  {canEdit && (
                    <div className="detail-actions">
                      <button
                        type="button"
                        className="admin-button"
                        onClick={() => setEditing({ source: item })}
                      >
                        <ShellIcon name="pencil" size={16} />
                        {item.status === "published" ? "Shkruaj një version të ri" : "Redakto draftin"}
                      </button>
                      {/* A draft may sit on top of a published version that members still read. */}
                      {Boolean(item.live_version) && (
                        <button
                          type="button"
                          className="admin-button danger"
                          onClick={() => setWithdrawing(item)}
                        >
                          <ShellIcon name="undo" size={16} />
                          Tërhiq nga publikimi
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : null
            }
            empty={
              <>
                <strong>
                  {filter === "draft"
                    ? "Asnjë draft në pritje."
                    : filter === "published"
                      ? "Ende asgjë e publikuar."
                      : filter === "withdrawn"
                        ? "Asgjë e tërhequr nga publikimi."
                        : "Ende nuk ka përmbajtje."}
                </strong>
                <p>
                  {canEdit
                    ? "Shkruaj një përmbajtje të re; ajo ruhet si draft derisa ta publikosh."
                    : "Përmbajtja e shkruar nga koordinatorët shfaqet këtu."}
                </p>
              </>
            }
          />
        </>
      )}

      {editing && (
        <ContentEditor
          actorRole={actorRole}
          source={editing.source}
          units={units}
          reload={load}
          onClose={() => setEditing(null)}
          onSaved={(message, id) => {
            setEditing(null);
            onDone(message);
            if (id) focusSoon(`cms-${id}-state`, `cms-${id}-open`, "cms-filter");
          }}
        />
      )}
      {publishing && (
        <ConfirmDialog
          title="Publiko përmbajtjen"
          subtitle={`${publishing.title} · v${publishing.version}`}
          confirmLabel={`Publiko versionin v${publishing.version}`}
          busyLabel="Duke publikuar…"
          onClose={() => setPublishing(null)}
          onConfirm={async () => {
            const item = publishing;
            // Exactly the version shown in the list is published, never a newer one nobody here has read.
            const result = await adminWrite<{ existing?: boolean }>(
              { action: "publish_content", adminRole: actorRole, contentId: item.id, version: item.version },
              "Përmbajtja nuk u publikua. Provo përsëri.",
            );
            if (!result.ok) {
              if (result.code === "version_conflict") {
                // Never offer the newer version in this dialog: nobody here has read it yet.
                // Close, reload and open the row so its text can be read first.
                await load();
                setOpened(item.id);
                onDone(
                  `«${item.title}» nuk u publikua: dikush ruajti ndërkohë një version më të ri. Lexoje versionin e hapur në listë para se ta publikosh.`,
                  "error",
                );
                return null;
              }
              return result;
            }
            await load();
            onDone(
              result.data.existing
                ? `«${item.title}» ishte publikuar tashmë.`
                : `«${item.title}» v${item.version} u publikua dhe shfaqet ${whereShown(item)}.`,
            );
            afterChange(item);
            return null;
          }}
        >
          <p>
            Versioni v{publishing.version} shfaqet menjëherë {whereShown(publishing)}. Versionet e mëparshme
            mbeten në historinë e versioneve, te detajet e përmbajtjes.
          </p>
        </ConfirmDialog>
      )}
      {withdrawing && (
        <ConfirmDialog
          title="Tërhiq nga publikimi"
          subtitle={withdrawing.title}
          confirmLabel="Tërhiq nga publikimi"
          busyLabel="Duke tërhequr…"
          danger
          reason={{
            label: "Arsyeja e tërheqjes",
            hint: "Ruhet në auditim bashkë me emrin e rolit tënd.",
            minLength: 10,
            maxLength: 300,
          }}
          onClose={() => setWithdrawing(null)}
          onConfirm={async (reason) => {
            const item = withdrawing;
            const result = await adminWrite<{ existing?: boolean }>(
              { action: "unpublish_content", adminRole: actorRole, contentId: item.id, reason },
              "Përmbajtja nuk u tërhoq. Provo përsëri.",
            );
            if (!result.ok) return result;
            await load();
            onDone(
              result.data.existing
                ? `«${item.title}» nuk kishte asnjë version të publikuar.`
                : `«${item.title}» u tërhoq dhe nuk shfaqet më ${whereShown(item)}.`,
            );
            afterChange(item);
            return null;
          }}
        >
          <p>
            Çdo version i publikuar i kësaj përmbajtjeje hiqet menjëherë {whereShown(withdrawing)}.{" "}
            {withdrawing.status === "published"
              ? "Teksti mbetet në histori dhe mund ta publikosh përsëri më vonë."
              : `Drafti v${withdrawing.version} mbetet draft dhe mund ta publikosh kur të jetë gati.`}
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function ContentEditor({
  actorRole,
  source,
  units,
  reload,
  onClose,
  onSaved,
}: {
  actorRole: AdminRole;
  source: ContentItem | null;
  units: OrganizationUnit[];
  reload: () => Promise<ContentItem[] | null>;
  onClose: () => void;
  onSaved: (message: string, id?: string) => void;
}) {
  const [base, setBase] = useState(source);
  const [draft, setDraft] = useState<Draft>(() => ({
    title: source?.title ?? "",
    language: source?.language ?? "sq",
    surface: source?.surface ?? "public",
    targetUnitId:
      source?.target_unit_id ??
      units.find((unit) => unit.id === "national")?.id ??
      units[0]?.id ??
      "national",
    content: source?.body ?? "",
  }));
  const [problems, setProblems] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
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
    const found = validate(draft);
    if (Object.values(found).some(Boolean)) {
      show(found);
      return;
    }
    running.current = true;
    setBusy(true);
    const fields = {
      title: draft.title.trim(),
      language: draft.language,
      surface: draft.surface,
      content: draft.content.trim(),
      targetUnitId: draft.targetUnitId,
    };
    const result = base
      ? await adminWrite(
          {
            action: "create_content_version",
            adminRole: actorRole,
            contentId: base.id,
            // The version the editor was opened on: the server refuses the save
            // when someone else has saved a newer one in the meantime.
            baseVersion: base.version,
            ...fields,
          },
          SAVE_FAILED,
        )
      : await adminWrite({ action: "create_content_draft", adminRole: actorRole, ...fields }, SAVE_FAILED);
    running.current = false;
    setBusy(false);
    if (result.ok) {
      await reload();
      const savedId = base?.id ?? (result.data as { item?: { id?: string } }).item?.id;
      onSaved(
        base
          ? `«${fields.title}» u ruajt si version i ri draft. Publikoje kur të jetë gati.`
          : `Drafti «${fields.title}» u ruajt. Publikoje kur të jetë gati.`,
        savedId,
      );
      return;
    }
    if (result.code === "version_conflict" && base) {
      // Keep what the editor wrote, show the newer version in the list and let
      // the next save be made against it.
      const latest = (await reload())?.find((item) => item.id === base.id);
      if (latest) setBase(latest);
      setFailure(
        latest
          ? `Dikush tjetër e ka ruajtur ndërkohë versionin v${latest.version}. Teksti yt është ende këtu: krahasoje me versionin e ri në listë dhe ruaje përsëri.`
          : "Dikush tjetër e ka ndryshuar këtë përmbajtje ndërkohë. Lista u rifreskua; teksti yt është ende këtu.",
      );
      window.requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    const failed = result as ApiFailure;
    const field =
      failed.field === "content" || failed.field === "title" ? (failed.field as Field) : undefined;
    if (field) show({ [field]: failed.error });
    else {
      setFailure(failed.error);
      window.requestAnimationFrame(() => summary.current?.focus());
    }
  }

  const listed = FIELD_ORDER.filter((field) => problems[field]).map((field) => ({
    fieldId: fieldId(field),
    message: problems[field],
  }));
  return (
    <AdminDialog
      title={base ? (base.status === "published" ? "Version i ri" : "Redakto draftin") : "Përmbajtje e re"}
      subtitle={
        base
          ? base.live_version
            ? `Nga v${base.version}. Ruhet si draft; lexuesit shohin v${base.live_version} derisa të publikosh këtë.`
            : `Nga v${base.version}. Ruhet si draft; askush nuk e sheh derisa ta publikosh.`
          : "Ruhet si draft. Lexuesit e shohin vetëm pasi ta publikosh."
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
            {busy ? "Duke ruajtur…" : base ? "Ruaj si version të ri" : "Ruaj draftin"}
          </button>
        </>
      }
    >
      <div className="admin-form">
        <FormErrorSummary
          title={failure ? "Ndryshimi nuk u ruajt." : "Kontrollo fushat e shënuara."}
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
              placeholder="P.sh. Udhëzuesi i anëtarit"
              onChange={(event) => update("title")(event.target.value)}
            />
          )}
        </FormField>
        <FormField label="Gjuha" required id={fieldId("language")} error={problems.language}>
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
        <FormField label="Vendi i shfaqjes" required id={fieldId("surface")} error={problems.surface}>
          {(control) => (
            <select
              {...control}
              value={draft.surface}
              onChange={(event) => update("surface")(event.target.value)}
            >
              <option value="public">
                {draft.targetUnitId === "national"
                  ? "Faqja publike dhe portali"
                  : "E hapur për të gjitha llogaritë e njësisë, në portal (jo në faqen publike)"}
              </option>
              <option value="member">Portali i anëtarit</option>
              <option value="resources">Burimet e anëtarit</option>
            </select>
          )}
        </FormField>
        <FormField
          label="Njësia organizative"
          required
          id={fieldId("targetUnitId")}
          error={problems.targetUnitId}
          hint={base ? "Njësia nuk ndryshon në një version të ri." : undefined}
          className="wide"
        >
          {(control) => (
            <select
              {...control}
              value={draft.targetUnitId}
              disabled={Boolean(base)}
              onChange={(event) => update("targetUnitId")(event.target.value)}
            >
              {units.map((unit) => (
                <option value={unit.id} key={unit.id}>
                  {unitOptionName(unit.name, unit.type)}
                </option>
              ))}
            </select>
          )}
        </FormField>
        <FormField
          label="Teksti"
          required
          id={fieldId("content")}
          error={problems.content}
          className="wide"
          hint={<span className="admin-counter">{draft.content.trim().length} nga 4.000 shenja</span>}
        >
          {(control) => (
            <textarea
              {...control}
              rows={9}
              value={draft.content}
              maxLength={4000}
              onChange={(event) => update("content")(event.target.value)}
            />
          )}
        </FormField>
      </div>
    </AdminDialog>
  );
}

const VERSION_STATE: Record<string, { label: string; tone: "success" | "warning" | "neutral" }> = {
  published: { label: "Publikuar", tone: "success" },
  draft: { label: "Draft", tone: "warning" },
  withdrawn: { label: "Tërhequr", tone: "neutral" },
};

/** Every saved version of an item, newest first, read when the item opens. */
function ContentHistory({ item, actorRole }: { item: ContentItem; actorRole: AdminRole }) {
  const key = `${item.id}:${item.version}:${item.status}:${item.live_version ?? ""}`;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; versions: ContentVersion[]; error: string }>({
    key: "",
    versions: [],
    error: "",
  });
  const [shown, setShown] = useState("");
  const current = `${key}:${attempt}`;
  useEffect(() => {
    let active = true;
    void adminRead<{ versions?: ContentVersion[] }>(
      new URLSearchParams({ scope: "cms", adminRole: actorRole, contentId: item.id }),
      "Historia e versioneve nuk u lexua. Provo përsëri.",
    ).then((result) => {
      if (!active) return;
      setState(
        result.ok
          ? { key: current, versions: result.data.versions ?? [], error: "" }
          : { key: current, versions: [], error: result.error },
      );
    });
    return () => {
      active = false;
    };
  }, [actorRole, item.id, current]);
  const ready = state.key === current;
  return (
    <>
      <h3 className="detail-heading">Historia e versioneve</h3>
      {!ready ? (
        <p className="detail-note" role="status">
          Duke lexuar versionet…
        </p>
      ) : state.error ? (
        <div className="table-message failed" role="alert">
          <span>{state.error}</span>
          <button type="button" className="admin-button" onClick={() => setAttempt((value) => value + 1)}>
            Provo përsëri
          </button>
        </div>
      ) : (
        <ul className="record-history">
          {state.versions.map((version) => (
            <li key={version.id}>
              <div>
                <strong>
                  v{version.version} · {version.title}
                </strong>
                <span className="version-meta">
                  <StatePill
                    state={VERSION_STATE[version.status] ?? { label: version.status, tone: "neutral" }}
                  />
                  <time dateTime={new Date(version.created_at).toISOString()}>
                    {formatDateTime(version.created_at, "short")}
                  </time>
                </span>
              </div>
              {shown === version.id ? <p>{version.body}</p> : null}
              {version.version !== item.version || shown === version.id ? (
                <button
                  type="button"
                  className="admin-button quiet"
                  aria-expanded={shown === version.id}
                  onClick={() => setShown((open) => (open === version.id ? "" : version.id))}
                >
                  {shown === version.id ? "Fshih tekstin" : "Lexo tekstin"}
                  <span className="sr-only"> e versionit v{version.version}</span>
                </button>
              ) : (
                <small>Ky është teksti i shfaqur më sipër.</small>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
