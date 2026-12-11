"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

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
};

type OrganizationUnit = { id: string; name: string; type: string; parentId?: string | null };

async function cmsAction(body: Record<string, unknown>) {
  const response = await fetch("/api/demo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json()) as { error?: string; item?: ContentItem };
  if (!response.ok) throw new Error(data.error || "Veprimi i CMS-it nuk u krye.");
  return data;
}

type AdminRole = "coordinator" | "finance" | "privacy" | "auditor";

const defaultDraftContent = "Njoftim i administratës për kontrollin e rrjedhës së publikimit në CMS.";
const surfaceLabels: Record<string, string> = {
  public: "Faqja publike",
  member: "Portali i anëtarit",
  resources: "Burimet e anëtarit",
};

export function CmsAdmin({
  actorRole,
  onDone,
}: {
  actorRole: AdminRole;
  onDone: (message: string, type?: "success" | "error") => void;
}) {
  const [items, setItems] = useState<ContentItem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [versionSource, setVersionSource] = useState<ContentItem | null>(null);
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("sq");
  const [surface, setSurface] = useState("public");
  const [content, setContent] = useState(defaultDraftContent);
  const [targetUnitId, setTargetUnitId] = useState("national");
  const [organizationUnits, setOrganizationUnits] = useState<OrganizationUnit[]>([]);
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [resolvedRole, setResolvedRole] = useState<AdminRole | null>(null);
  const loadSequence = useRef(0);
  const loadController = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    const requestId = ++loadSequence.current;
    loadController.current?.abort();
    const controller = new AbortController();
    loadController.current = controller;
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch(`/api/demo?scope=cms&adminRole=${encodeURIComponent(actorRole)}`, {
        signal: controller.signal,
      });
      const data = (await response.json()) as {
        contentItems?: ContentItem[];
        organizationUnits?: OrganizationUnit[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "Përmbajtja nuk u ngarkua.");
      if (controller.signal.aborted || requestId !== loadSequence.current) return;
      setItems(data.contentItems ?? []);
      const units = data.organizationUnits ?? [];
      setOrganizationUnits(units);
      setTargetUnitId((current) =>
        units.some((unit) => unit.id === current) ? current : (units[0]?.id ?? "national"),
      );
      setResolvedRole(actorRole);
    } catch (error) {
      if (controller.signal.aborted || requestId !== loadSequence.current) return;
      setItems([]);
      setResolvedRole(actorRole);
      setLoadError(error instanceof Error ? error.message : "Përmbajtja nuk u ngarkua.");
    } finally {
      if (!controller.signal.aborted && requestId === loadSequence.current) setLoading(false);
    }
  }, [actorRole]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(timer);
      loadSequence.current += 1;
      loadController.current?.abort();
    };
  }, [load]);

  function resetEditor() {
    setShowForm(false);
    setVersionSource(null);
    setTitle("");
    setLanguage("sq");
    setSurface("public");
    setContent(defaultDraftContent);
    setTargetUnitId(
      organizationUnits.find((unit) => unit.id === "national")?.id ?? organizationUnits[0]?.id ?? "national",
    );
  }

  function openNewDraft() {
    resetEditor();
    setShowForm(true);
  }

  function openVersionEditor(item: ContentItem) {
    setVersionSource(item);
    setTitle(item.title);
    setLanguage(item.language);
    setSurface(item.surface);
    setContent(item.body);
    setTargetUnitId(item.target_unit_id);
    setShowForm(true);
  }

  async function saveDraft(event: FormEvent) {
    event.preventDefault();
    const busyKey = versionSource ? `version:${versionSource.id}` : "create";
    setBusy(busyKey);
    try {
      if (versionSource) {
        await cmsAction({
          action: "create_content_version",
          adminRole: actorRole,
          contentId: versionSource.id,
          title,
          language,
          surface,
          content,
          targetUnitId,
        });
      } else {
        await cmsAction({
          action: "create_content_draft",
          adminRole: actorRole,
          title,
          language,
          surface,
          content,
          targetUnitId,
        });
      }
      resetEditor();
      await load();
      onDone(
        versionSource
          ? "Ndryshimet u ruajtën si version i ri draft dhe u audituan."
          : "Drafti u ruajt në CMS dhe u auditua.",
      );
    } catch (error) {
      onDone(error instanceof Error ? error.message : "Gabim në CMS.", "error");
    } finally {
      setBusy("");
    }
  }

  async function publish(item: ContentItem) {
    setBusy(`publish:${item.id}`);
    try {
      await cmsAction({ action: "publish_content", adminRole: actorRole, contentId: item.id });
      await load();
      onDone("Versioni u publikua dhe historia u ruajt.");
    } catch (error) {
      onDone(error instanceof Error ? error.message : "Gabim në CMS.", "error");
    } finally {
      setBusy("");
    }
  }

  const canEdit = actorRole === "coordinator";
  const visibleItems = resolvedRole === actorRole ? items : [];
  const isLoading = loading || resolvedRole !== actorRole;

  return (
    <div className="cms-workspace">
      <div className="module-intro">
        <div>
          <span className="section-kicker">RRJEDHË BOTIMI E LIDHUR</span>
          <h2>Përmbajtje me pronar, version dhe audit.</h2>
          <p>
            Drafti ruhet në bazë, pastaj publikohet me veprim të veçantë. Publikimet lokale shfaqen në
            portalet e Qendrës ose Pikës.
          </p>
        </div>
        {canEdit && (
          <button className="button" type="button" onClick={showForm ? resetEditor : openNewDraft}>
            {showForm ? "Mbyll redaktimin" : "+ Përmbajtje e re"}
          </button>
        )}
      </div>
      {canEdit && showForm && (
        <form className="cms-create-form" onSubmit={saveDraft}>
          <div className="full-row">
            <span className="section-kicker">
              {versionSource ? `VERSION I RI NGA v${versionSource.version}` : "DRAFT I RI"}
            </span>
            <strong>
              {versionSource
                ? "Redakto përmbajtjen para krijimit të versionit të ri."
                : "Krijo një hyrje të re në CMS."}
            </strong>
          </div>
          <label>
            Titulli
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              maxLength={160}
              placeholder="P.sh. Udhëzuesi i anëtarit"
            />
          </label>
          <label>
            Gjuha
            <select value={language} onChange={(event) => setLanguage(event.target.value)}>
              <option value="sq">Shqip</option>
              <option value="sr">Srpski</option>
              <option value="en">English</option>
            </select>
          </label>
          <label>
            Sipërfaqja
            <select value={surface} onChange={(event) => setSurface(event.target.value)}>
              <option value="public">Publikime · lokalet në portal</option>
              <option value="member">Portali i anëtarit</option>
              <option value="resources">Burimet e anëtarit</option>
            </select>
          </label>
          <label>
            Njësia organizative
            <select
              value={targetUnitId}
              onChange={(event) => setTargetUnitId(event.target.value)}
              disabled={Boolean(versionSource)}
            >
              {organizationUnits.map((unit) => (
                <option value={unit.id} key={unit.id}>
                  {unit.name}
                </option>
              ))}
            </select>
          </label>
          <label className="full-row">
            Përmbajtja
            <textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              minLength={10}
              maxLength={4000}
              rows={7}
              required
            />
          </label>
          <button className="button button-small" type="submit" disabled={Boolean(busy)}>
            {busy ? "Duke ruajtur…" : versionSource ? "Ruaj si version të ri →" : "Ruaj draftin →"}
          </button>
        </form>
      )}
      {isLoading ? (
        <div className="submodule-state">Duke ngarkuar përmbajtjen e CMS-it…</div>
      ) : loadError ? (
        <div className="submodule-state error">
          <strong>{loadError}</strong>
          <button type="button" onClick={() => void load()}>
            Provo përsëri
          </button>
        </div>
      ) : (
        <div className="admin-table simple">
          <div className="admin-table-head">
            <span>PËRMBAJTJA / SIPËRFAQJA</span>
            <span>GJUHA</span>
            <span>STATUSI</span>
            <span>VERSIONI</span>
            <span />
          </div>
          {visibleItems.map((item) => (
            <article key={item.id}>
              <div>
                <strong>{item.title}</strong>
                <small>
                  {surfaceLabels[item.surface] ?? item.surface} ·{" "}
                  {organizationUnits.find((unit) => unit.id === item.target_unit_id)?.name ??
                    item.target_unit_id}{" "}
                  · {new Date(item.updated_at).toLocaleDateString("sq-AL")}
                </small>
                <small>{item.body}</small>
              </div>
              <span>{item.language.toUpperCase()}</span>
              <i className={`status-chip ${item.status === "published" ? "green" : "amber"}`}>
                {item.status === "published" ? "Publikuar" : "Draft"}
              </i>
              <span>v{item.version}</span>
              {canEdit ? (
                <div className="table-actions">
                  <button type="button" disabled={Boolean(busy)} onClick={() => openVersionEditor(item)}>
                    {busy === `version:${item.id}`
                      ? "…"
                      : item.status === "published"
                        ? "Version i ri →"
                        : "Redakto →"}
                  </button>
                  {item.status !== "published" && (
                    <button
                      className="primary"
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => void publish(item)}
                    >
                      {busy === `publish:${item.id}` ? "…" : "Publiko →"}
                    </button>
                  )}
                </div>
              ) : (
                <span>Vetëm lexim</span>
              )}
            </article>
          ))}
        </div>
      )}
      <p className="inline-outcome">
        Shqipja (SQ) është gjuha bazë. SR dhe EN janë gjuhë për përmbajtje të ardhshme, jo ndërfaqe të
        përkthyera. Nëse mungojnë publikimet në gjuhën e kërkuar, portali shfaq SQ me njoftim të qartë. Numrat
        më poshtë përfshijnë edhe draftet.
      </p>
      <section className="translation-status">
        <div>
          <span>SQ</span>
          <strong>{visibleItems.filter((item) => item.language === "sq").length}</strong>
          <small>hyrje</small>
        </div>
        <div>
          <span>SR</span>
          <strong>{visibleItems.filter((item) => item.language === "sr").length}</strong>
          <small>hyrje</small>
        </div>
        <div>
          <span>EN</span>
          <strong>{visibleItems.filter((item) => item.language === "en").length}</strong>
          <small>hyrje</small>
        </div>
      </section>
      <div className="cms-integrity">
        <strong>Publikimi është i auditueshëm dhe i lidhur.</strong>
        <p>
          Draftet nuk dalin te përdoruesit. Versioni i publikuar shfaqet vetëm në sipërfaqen e zgjedhur,
          ndërsa versioni i fundit mbetet në histori.
        </p>
      </div>
    </div>
  );
}
