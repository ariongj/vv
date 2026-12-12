"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ProductShell, ShellNavItem } from "../components/ProductShell";
import { VotingAdmin } from "./VotingAdmin";
import { CmsAdmin } from "./CmsAdmin";
import { PopulationOperations } from "./PopulationOperations";
import { STATUTORY_STRUCTURE, organizationUnit } from "@/lib/organization";
import { useModuleNavigation } from "../components/useModuleNavigation";
import { AuditLog } from "./AuditLog";
import { privacyDeadline } from "@/lib/privacy-deadline";
import { downloadText } from "@/lib/download-text";
import { localToday } from "@/lib/birth-date";

type AdminRole = "coordinator" | "finance" | "privacy" | "auditor";
const roles: Record<AdminRole, { label: string; description: string; modules: string[] }> = {
  coordinator: {
    label: "Koordinim · sipas caktimit",
    description:
      "Aplikime, aktivizime, anëtarë, strukturë, ngjarje, komunikim, votime, moderim dhe CMS brenda qendrave të caktuara nga serveri.",
    modules: [
      "dashboard",
      "structure",
      "applications",
      "activations",
      "members",
      "population",
      "events",
      "communications",
      "voting",
      "suggestions",
      "cms",
      "security",
    ],
  },
  finance: {
    label: "Zyrtare Finance · Kombëtare",
    description: "Ledger dhe eksporte financiare; pa qasje në ide private ose vendime anëtarësimi.",
    modules: ["dashboard", "finance", "security"],
  },
  privacy: {
    label: "Zyrtare Privatësie · Kombëtare",
    description: "Kërkesat e privatësisë dhe auditimi përkatës; pa qasje në financa ose vendime anëtarësimi.",
    modules: ["dashboard", "privacy", "security"],
  },
  auditor: {
    label: "Audituese · Lexim dhe miratim",
    description:
      "Pamje e gjerë vetëm për lexim, përveç lirimit të rezultateve të një votimi të krijuar nga një person tjetër.",
    modules: [
      "dashboard",
      "structure",
      "applications",
      "activations",
      "members",
      "population",
      "events",
      "finance",
      "communications",
      "voting",
      "suggestions",
      "privacy",
      "cms",
      "security",
    ],
  },
};
const allNav: ShellNavItem[] = [
  { id: "dashboard", label: "Paneli kryesor", short: "Kreu" },
  { id: "structure", label: "Struktura organizative", short: "Struktura" },
  { id: "applications", label: "Aplikimet", short: "Aplikime" },
  { id: "members", label: "Anëtarët", short: "Anëtarë" },
  { id: "population", label: "Popullsia dhe të dhënat", short: "Të dhënat" },
  { id: "activations", label: "Aktivizimet", short: "Aktivizime" },
  { id: "events", label: "Ngjarjet", short: "Ngjarje" },
  { id: "finance", label: "Financat", short: "Financa" },
  { id: "communications", label: "Komunikimi", short: "Komunikim" },
  { id: "voting", label: "Votime dhe konsultime", short: "Votime" },
  { id: "suggestions", label: "Idetë dhe moderimi", short: "Ide" },
  { id: "privacy", label: "Privatësia", short: "Privatësi" },
  { id: "cms", label: "Përmbajtja / CMS", short: "CMS" },
  { id: "security", label: "Siguria dhe auditi", short: "Siguri" },
];
const titles: Record<string, [string, string]> = {
  dashboard: ["Mirëmëngjes, Nora.", "Pamja operative sipas rolit aktiv."],
  applications: ["Aplikimet", "Shqyrtim njerëzor, arsye të dokumentuara dhe qasje e kufizuar."],
  members: ["Anëtarët", "Kërkim sipas statusit dhe qendrës."],
  structure: ["Struktura organizative", "Niveli kombëtar, Qendrat, Pikat dhe përgjegjësitë statutore."],
  activations: ["Aktivizimet", "Lidhje e kontrolluar mes një anëtari ekzistues dhe llogarisë së tij."],
  population: [
    "Popullsia dhe operacionet",
    "Kapaciteti 400K, importet me pako dhe gjurmueshmëria e të dhënave.",
  ],
  events: ["Menaxhimi i ngjarjeve", "Kapacitet, dukshmëri dhe regjistrime private."],
  finance: ["Financat dhe pajtimi", "Kontributet vullnetare ndahen nga çdo kuotë statutore."],
  communications: ["Qendra e komunikimit", "Vetëm audiencë me pëlqim të verifikuar."],
  voting: ["Votime dhe konsultime", "Pyetje, audiencë, afat, privatësi dhe rregull rezultati."],
  suggestions: ["Idetë dhe moderimi", "Pronar, identitet i mbrojtur dhe përgjigje e dokumentuar."],
  privacy: ["Kërkesat e privatësisë", "Afate dhe përgjegjësi për çdo kërkesë."],
  cms: ["Përmbajtja dhe përkthimet", "Draft, versionim dhe publikim i auditueshëm."],
  security: ["Siguria dhe auditi", "Sinjale, seanca dhe procedura operative."],
};

type ApiApplication = {
  id: string;
  reference_number: string;
  status: string;
  assigned_center_id?: string;
  assigned_point_id?: string;
  submitted_at?: number;
  first_name?: string | null;
  last_name?: string | null;
  municipality?: string | null;
  phone?: string | null;
  personal_number_masked?: string | null;
};
type ApiMember = {
  id: string;
  application_id?: string | null;
  application_reference?: string | null;
  membership_number: string;
  first_name: string;
  last_name: string;
  local_center_id?: string | null;
  local_point_id?: string | null;
  status: string;
  joined_at: number;
  updated_at: number;
};
type AuditEntry = {
  id: string;
  actor_user_id?: string | null;
  action: string;
  target_type: string;
  target_id: string;
  safe_metadata_json: string;
  created_at: number;
};
type Suggestion = {
  id: string;
  category: string;
  title: string;
  status: string;
  private_submission: number;
  updated_at: number;
};
type PrivacyRequest = {
  details?: string;
  id: string;
  reference_number: string;
  request_type: string;
  status: string;
  owner_role: string;
  due_at: number;
  created_at: number;
};
type AdminEvent = {
  id: string;
  title: string;
  description?: string;
  location?: string;
  event_date: number;
  visibility: string;
  capacity: number;
  target_unit_id: string;
  status: string;
};
type ActivationRequest = {
  id: string;
  reference_number: string;
  member_number: string;
  claim_email?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  local_center_id?: string | null;
  user_id?: string | null;
  status: string;
  review_reason?: string | null;
  created_at: number;
  updated_at: number;
};
type CampaignTest = {
  id: string;
  channel: string;
  language: string;
  title: string;
  body?: string;
  target_unit_id: string;
  recipient_count: number;
  status: string;
  created_at: number;
};
type OrganizationUnitRow = {
  id: string;
  parent_id: string | null;
  unit_type: "national" | "center" | "point";
  name: string;
  municipality?: string | null;
  demo_only: number;
  status: string;
  sort_order: number;
  member_count: number;
  pending_count: number;
};
type Contribution = {
  transaction_reference: string;
  amount_cents: number;
  payment_type: string;
  status: string;
  created_at: number;
};
type CapacityConfiguration = {
  target_population: number;
  import_batch_size: number;
  peak_ballot_sessions: number;
  design_status: string;
  assumptions_json: string;
  updated_at: number;
};
type PopulationCounters = {
  application_total: number;
  application_pending: number;
  demo_member_total: number;
  last_event_at: number;
  updated_at: number;
};
type DataOperation = {
  id: string;
  operation_type: string;
  status: string;
  source_label: string;
  target_rows: number;
  batch_size: number;
  processed_rows: number;
  failed_rows: number;
  dry_run: number;
  requested_by_role: string;
  created_at: number;
  updated_at: number;
  completed_at?: number | null;
};
type ApplicationPage = {
  limit: number;
  nextCursor: string | null;
  hasMore: boolean;
  query: string;
  status: string;
};
type MemberPage = {
  limit: number;
  nextCursor: string | null;
  hasMore: boolean;
  query: string;
  status: string;
};
type AdminAccess = { role: AdminRole; scope: "centers" | "national"; centerIds: string[] };
type AdminData = {
  applications: ApiApplication[];
  applicationPage: ApplicationPage;
  members: ApiMember[];
  memberPage: MemberPage;
  suggestions: Suggestion[];
  privacyRequests: PrivacyRequest[];
  adminEvents: AdminEvent[];
  campaignTests: CampaignTest[];
  organizationUnits: OrganizationUnitRow[];
  contributions: Contribution[];
  audits: AuditEntry[];
  capacity: CapacityConfiguration;
  population: PopulationCounters;
  dataOperations: DataOperation[];
  activationRequests: ActivationRequest[];
  financeSummary?: { record_count: number; amount_cents: number } | null;
  access?: AdminAccess | null;
};
const emptyData: AdminData = {
  applications: [],
  applicationPage: { limit: 25, nextCursor: null, hasMore: false, query: "", status: "all" },
  members: [],
  memberPage: { limit: 25, nextCursor: null, hasMore: false, query: "", status: "all" },
  suggestions: [],
  privacyRequests: [],
  adminEvents: [],
  campaignTests: [],
  organizationUnits: [],
  contributions: [],
  audits: [],
  dataOperations: [],
  activationRequests: [],
  capacity: {
    target_population: 400000,
    import_batch_size: 5000,
    peak_ballot_sessions: 50000,
    design_status: "loading",
    assumptions_json: "{}",
    updated_at: 0,
  },
  population: {
    application_total: 0,
    application_pending: 0,
    demo_member_total: 0,
    last_event_at: 0,
    updated_at: 0,
  },
};

type AdminLoadOptions = {
  applicationStatus?: string;
  query?: string;
  cursor?: string | null;
  memberStatus?: string;
  memberQuery?: string;
  memberCursor?: string | null;
};

function accessScopeLabel(access?: AdminAccess | null) {
  if (!access) return "Fusha e API-së: duke u verifikuar…";
  if (access.scope === "national") return "Fusha e API-së: kombëtare";
  const centers = access.centerIds.map(
    (id) =>
      organizationUnit(id)?.name ??
      `Qendra ${id
        .replace(/^center-/, "")
        .split("-")
        .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
        .join(" ")}`,
  );
  return `Fusha e API-së: ${centers.length ? centers.join(", ") : "pa qendër të caktuar"}`;
}

export function AdminPlatform({
  administrator,
  allowedRoles,
  logoutHref,
}: {
  administrator: { displayName: string; email: string };
  allowedRoles: AdminRole[];
  logoutHref: string;
}) {
  const [role, setRole] = useState<AdminRole>(allowedRoles[0]),
    [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null),
    [busy, setBusy] = useState(""),
    [data, setData] = useState<AdminData>(emptyData);
  const [active, setActive] = useModuleNavigation(roles[role].modules);
  const [initialLoading, setInitialLoading] = useState(true),
    [refreshing, setRefreshing] = useState(false),
    [loadError, setLoadError] = useState(""),
    [lastUpdated, setLastUpdated] = useState(0);
  const requestState = useRef<{ sequence: number; controller: AbortController | null }>({
    sequence: 0,
    controller: null,
  });
  const loadOptions = useRef<AdminLoadOptions>({});
  const load = useCallback(
    async (options: AdminLoadOptions = {}) => {
      options = { ...loadOptions.current, ...options };
      loadOptions.current = options;
      requestState.current.controller?.abort();
      const sequence = requestState.current.sequence + 1;
      const controller = new AbortController();
      requestState.current = { sequence, controller };
      setRefreshing(true);
      setLoadError("");
      const params = new URLSearchParams({
        scope: "admin",
        adminRole: role,
        limit: "25",
        memberLimit: "25",
        applicationStatus: options.applicationStatus ?? "all",
        memberStatus: options.memberStatus ?? "all",
      });
      if (options.query) params.set("query", options.query);
      if (options.cursor) params.set("cursor", options.cursor);
      if (options.memberQuery) params.set("memberQuery", options.memberQuery);
      if (options.memberCursor) params.set("memberCursor", options.memberCursor);
      try {
        const response = await fetch(`/api/demo?${params.toString()}`, { signal: controller.signal });
        const next = (await response.json()) as AdminData & { error?: string };
        if (!response.ok) throw new Error(next.error || "Të dhënat administrative nuk u ngarkuan.");
        if (requestState.current.sequence !== sequence) return;
        setData({
          ...emptyData,
          ...next,
          capacity: next.capacity ?? emptyData.capacity,
          population: next.population ?? emptyData.population,
          applicationPage: next.applicationPage ?? emptyData.applicationPage,
          memberPage: next.memberPage ?? emptyData.memberPage,
        });
        setLastUpdated(Date.now());
      } catch (error) {
        if (controller.signal.aborted || requestState.current.sequence !== sequence) return;
        const message = error instanceof Error ? error.message : "Të dhënat administrative nuk u ngarkuan.";
        setLoadError(message);
        throw error;
      } finally {
        if (requestState.current.sequence === sequence) {
          requestState.current.controller = null;
          setInitialLoading(false);
          setRefreshing(false);
        }
      }
    },
    [role],
  );
  useEffect(() => {
    const timer = window.setTimeout(
      () =>
        void load().catch(() =>
          setToast({
            message: "Të dhënat administrative nuk u ngarkuan. Përdor Rifresko për ta provuar sërish.",
            type: "error",
          }),
        ),
      0,
    );
    return () => {
      window.clearTimeout(timer);
      requestState.current.controller?.abort();
    };
  }, [load]);
  const nav = allNav
    .filter((item) => roles[role].modules.includes(item.id))
    .map((item) =>
      item.id === "applications"
        ? { ...item, count: data.population.application_pending || undefined }
        : item.id === "activations"
          ? {
              ...item,
              count:
                data.activationRequests.filter((row) => row.status === "human_review").length || undefined,
            }
          : item.id === "privacy"
            ? {
                ...item,
                count: data.privacyRequests.filter((row) => row.status !== "completed").length || undefined,
              }
            : item,
    );
  const [configuredTitle, subtitle] = titles[active] ?? titles.dashboard;
  const title =
    active === "dashboard"
      ? `Mirë se erdhe, ${administrator.displayName.split(" ")[0] || "Administrator"}.`
      : configuredTitle;
  const initials =
    administrator.displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "AD";
  function flash(message: string, type: "success" | "error" = "success") {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 4200);
  }
  async function action(key: string, body: Record<string, unknown>, success: string) {
    setBusy(key);
    try {
      const response = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, adminRole: role }),
      });
      const result = (await response.json()) as { error?: string; filename?: string; content?: string };
      if (!response.ok) throw new Error(result.error || "Veprimi nuk u krye.");
      if (result.filename && result.content) downloadText(result.filename, result.content);
      let refreshFailed = false;
      try {
        await load();
      } catch {
        refreshFailed = true;
      }
      flash(refreshFailed ? `${success} Pamja nuk u rifreskua; përdor butonin Rifresko.` : success);
    } catch (error) {
      flash(error instanceof Error ? error.message : "Gabim", "error");
    } finally {
      setBusy("");
    }
  }
  function changeRole(next: AdminRole) {
    requestState.current.controller?.abort();
    requestState.current.sequence += 1;
    loadOptions.current = {};
    setData(emptyData);
    setInitialLoading(true);
    setLoadError("");
    setLastUpdated(0);
    setRole(next);
    setActive("dashboard");
  }
  const readOnly = role === "auditor";
  const scopeLabel = accessScopeLabel(data.access);
  const coordinatorLabel =
    data.access?.role === "coordinator"
      ? data.access.scope === "national"
        ? "Koordinator · Kombëtar"
        : "Koordinator · Qendrat e caktuara"
      : roles.coordinator.label;
  const roleLabel = role === "coordinator" ? coordinatorLabel : roles[role].label;

  return (
    <ProductShell
      variant="admin"
      active={active}
      onChange={setActive}
      nav={nav}
      title={title}
      subtitle={subtitle}
      logoutHref={logoutHref}
      profile={{ initials, name: administrator.displayName, role: roleLabel }}
    >
      {toast && (
        <div className={`toast ${toast.type}`} role={toast.type === "error" ? "alert" : "status"}>
          <span>{toast.type === "error" ? "!" : "✓"}</span>
          {toast.message}
        </div>
      )}
      <div className="role-scope">
        <label htmlFor="admin-role">ROLI I CAKTUAR NGA SERVERI</label>
        <select
          id="admin-role"
          value={role}
          onChange={(event) => changeRole(event.target.value as AdminRole)}
        >
          {allowedRoles.map((key) => (
            <option value={key} key={key}>
              {key === "coordinator" ? coordinatorLabel : roles[key].label}
            </option>
          ))}
        </select>
        <p>
          {role === "coordinator" && data.access?.scope === "national"
            ? "Autoritet kombëtar: kjo llogari mund të punojë në të gjitha Qendrat. Llogaritë lokale kërkojnë caktim të veçantë në server."
            : roles[role].description}
        </p>
        <strong>{scopeLabel}</strong>
        {readOnly && <strong>LEXIM + MIRATIM REZULTATESH</strong>}
      </div>
      <section className={`admin-data-status ${loadError ? "error" : "ready"}`} aria-live="polite">
        <div>
          <i />
          <span>
            {loadError ? "LIDHJA ME BAZËN KËRKON VËMENDJE" : refreshing ? "DUKE RIFRESKUAR" : "BAZA E LIDHUR"}
          </span>
          <strong>
            {loadError ||
              (lastUpdated
                ? `Përditësuar në ${new Date(lastUpdated).toLocaleTimeString("sq-AL", { hour: "2-digit", minute: "2-digit" })}`
                : "Duke ngarkuar të dhënat operative…")}
          </strong>
        </div>
        <button type="button" disabled={refreshing} onClick={() => void load().catch(() => undefined)}>
          {refreshing ? "Duke rifreskuar…" : "Rifresko të dhënat"}
        </button>
      </section>
      {initialLoading ? (
        <AdminLoading />
      ) : loadError && !lastUpdated ? (
        <AdminLoadFailure onRetry={() => void load().catch(() => undefined)} />
      ) : (
        <>
          {active === "dashboard" && (
            <AdminDashboard role={role} onNavigate={setActive} data={data} scopeLabel={scopeLabel} />
          )}
          {active === "structure" && (
            <OrganizationStructure units={data.organizationUnits} scopeLabel={scopeLabel} />
          )}
          {active === "applications" && (
            <Applications
              rows={data.applications}
              page={data.applicationPage}
              busy={busy}
              canAct={role === "coordinator"}
              scopeLabel={scopeLabel}
              onLoad={load}
              onReview={(id, status, reason) =>
                action(
                  id,
                  { action: "review_application", applicationId: id, status, reason },
                  "Vendimi, arsyeja publike dhe hyrja e auditimit u ruajtën.",
                )
              }
            />
          )}
          {active === "activations" && (
            <ActivationQueue
              items={data.activationRequests}
              canAct={role === "coordinator"}
              busy={busy}
              onReview={(id, status, reason) =>
                action(
                  `activation-${id}`,
                  { action: "review_activation", requestId: id, status, reason },
                  "Vendimi i aktivizimit u ruajt dhe anëtari u njoftua.",
                )
              }
            />
          )}
          {active === "members" && <Members rows={data.members} page={data.memberPage} onLoad={load} />}
          {active === "population" && (
            <PopulationOperations
              capacity={data.capacity}
              population={data.population}
              operations={data.dataOperations}
              canPlan={role === "coordinator"}
              busy={busy === "population-plan"}
              onCreatePlan={(targetRows, batchSize, sourceLabel) =>
                action(
                  "population-plan",
                  { action: "create_population_plan", targetRows, batchSize, sourceLabel },
                  "Plani i thatë u ruajt dhe u auditua; asnjë e dhënë nuk u importua.",
                )
              }
            />
          )}
          {active === "events" && (
            <AdminEvents
              items={data.adminEvents}
              units={data.organizationUnits}
              canAct={role === "coordinator"}
              busy={busy}
              onCreate={(body) =>
                action("event", { action: "create_event", ...body }, "Drafti i ngjarjes u krijua.")
              }
              onPublish={(id) =>
                action(
                  `event-${id}`,
                  { action: "publish_event", eventId: id },
                  "Ngjarja u publikua dhe tani shfaqet te audienca e zgjedhur.",
                )
              }
            />
          )}
          {active === "finance" && (
            <Finance
              items={data.contributions}
              summary={data.financeSummary}
              canExport={role === "finance"}
              busy={busy}
              onExport={(type) =>
                action(
                  `export-${type}`,
                  { action: "generate_export", exportType: type },
                  "Eksporti QA u gjenerua dhe u auditua.",
                )
              }
            />
          )}
          {active === "communications" && (
            <Communications
              tests={data.campaignTests}
              units={data.organizationUnits}
              canAct={role === "coordinator"}
              busy={busy}
              onTest={(body) =>
                action(
                  "campaign",
                  { action: "test_campaign", ...body },
                  body.channel === "inapp"
                    ? "Njoftimi u dërgua në portalet e audiencës së zgjedhur."
                    : "Testi i audiencës u ruajt; ofruesi i jashtëm nuk u thirr.",
                )
              }
            />
          )}
          {active === "voting" && (
            <VotingAdmin
              actorRole={role}
              onDone={(message, type) => {
                flash(message, type);
                void load().catch(() => undefined);
              }}
            />
          )}
          {active === "suggestions" && (
            <Moderation
              items={data.suggestions}
              canAct={role === "coordinator"}
              busy={busy}
              onAssign={(id) =>
                action(
                  `idea-${id}`,
                  { action: "assign_suggestion", suggestionId: id },
                  "Ideja u caktua te moderatori.",
                )
              }
            />
          )}
          {active === "privacy" && (
            <PrivacyAdmin
              items={data.privacyRequests}
              canAct={role === "privacy"}
              busy={busy}
              onUpdate={(id, status) =>
                action(
                  `privacy-${id}`,
                  { action: "update_privacy_request", requestId: id, status },
                  status === "in_progress"
                    ? "Kërkesa kaloi në proces dhe u auditua."
                    : status === "completed"
                      ? "Kërkesa u përfundua dhe u auditua."
                      : "Përpunimi i kërkesës u kufizua dhe u auditua.",
                )
              }
            />
          )}
          {active === "cms" && (
            <CmsAdmin
              actorRole={role}
              onDone={(message, type) => {
                flash(message, type);
                void load().catch(() => undefined);
              }}
            />
          )}
          {active === "security" && <Security key={role} role={role} />}
        </>
      )}
    </ProductShell>
  );
}

function AdminLoading() {
  return (
    <div className="admin-load-panel" role="status">
      <span className="admin-loader" />
      <div>
        <strong>Duke lidhur panelin me bazën operative…</strong>
        <p>Po ngarkohen aplikimet, anëtarët, votimet, CMS-i dhe auditimi.</p>
      </div>
    </div>
  );
}
function AdminLoadFailure({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="admin-load-panel error" role="alert">
      <span>!</span>
      <div>
        <strong>Të dhënat administrative nuk u ngarkuan.</strong>
        <p>Asnjë numër zero nuk po paraqitet si fakt. Provo sërish lidhjen me D1.</p>
        <button type="button" onClick={onRetry}>
          Provo përsëri →
        </button>
      </div>
    </div>
  );
}

function AdminDashboard({
  role,
  onNavigate,
  data,
  scopeLabel,
}: {
  role: AdminRole;
  onNavigate: (id: string) => void;
  data: AdminData;
  scopeLabel: string;
}) {
  const allMetrics = [
    { label: "APLIKIME NË SISTEM", value: data.population.application_total, target: "applications" },
    { label: "NË RADHË", value: data.population.application_pending, target: "applications" },
    { label: "REKORDE ANËTARËSH", value: data.population.demo_member_total, target: "members" },
    { label: "KONTRIBUTE", value: Number(data.financeSummary?.record_count ?? 0), target: "finance" },
    { label: "IDE", value: data.suggestions.length, target: "suggestions" },
    { label: "KËRKESA PRIVATËSIE", value: data.privacyRequests.length, target: "privacy" },
  ];
  const metrics = allMetrics.filter((item) => roles[role].modules.includes(item.target));
  const queue =
    role === "coordinator"
      ? data.applications
          .filter((item) =>
            ["submitted", "local_review", "under_local_review", "additional_information_requested"].includes(
              item.status,
            ),
          )
          .slice(0, 4)
          .map((item) => ({
            id: item.id,
            title: [item.first_name, item.last_name].filter(Boolean).join(" ") || item.reference_number,
            detail: statusLabels[item.status] || item.status,
            target: "applications",
          }))
      : role === "privacy"
        ? data.privacyRequests
            .filter((item) => ["open", "in_progress"].includes(item.status))
            .slice(0, 4)
            .map((item) => ({
              id: item.id,
              title: item.reference_number,
              detail: item.request_type,
              target: "privacy",
            }))
        : role === "finance"
          ? data.contributions.slice(0, 4).map((item) => ({
              id: item.transaction_reference,
              title: item.transaction_reference,
              detail: `€${(item.amount_cents / 100).toFixed(2)} · ${item.status}`,
              target: "finance",
            }))
          : data.audits.slice(0, 4).map((item) => ({
              id: item.id,
              title: item.action,
              detail: item.target_type,
              target: "security",
            }));
  return (
    <div className="admin-dashboard">
      <section className="admin-metrics">
        {metrics.map((item) => (
          <button type="button" key={item.label} onClick={() => onNavigate(item.target)}>
            <span>{item.label}</span>
            <strong>{item.value.toLocaleString("sq-AL")}</strong>
            <small>Rekorde QA brenda fushës së rolit</small>
            <i>→</i>
          </button>
        ))}
      </section>
      <div className="admin-two-col">
        <section className="admin-queue">
          <div className="panel-heading">
            <div>
              <span>PUNA JOTE</span>
              <h2>
                {role === "coordinator" || role === "privacy"
                  ? "Në pritje të veprimit"
                  : "Regjistrat e fundit"}
              </h2>
              <p>Deri në katër nga rekordet e ngarkuara për rolin tënd.</p>
            </div>
          </div>
          {queue.map((item) => (
            <article key={item.id}>
              <span className="priority">QA</span>
              <div>
                <strong>{item.title}</strong>
                <small>{item.detail}</small>
              </div>
              <button type="button" onClick={() => onNavigate(item.target)}>
                Shqyrto →
              </button>
            </article>
          ))}
          {!queue.length && (
            <div className="table-empty">
              <strong>Asnjë rekord në këtë pamje.</strong>
              <span>Rifresko të dhënat ose hap modulin përkatës.</span>
            </div>
          )}
        </section>
        <section className="admin-activity">
          <div className="panel-heading">
            <div>
              <span>GJURMA OPERATIVE</span>
              <h2>Veprimet e fundit</h2>
              <p>Ngjarje të ruajtura në auditin e sistemit.</p>
            </div>
          </div>
          {data.audits.slice(0, 4).map((item) => (
            <article key={item.id}>
              <div>
                <strong>{item.action}</strong>
                <small>
                  {new Date(item.created_at).toLocaleString("sq-AL")} · {item.target_type}
                </small>
              </div>
            </article>
          ))}
          {!data.audits.length && (
            <div className="table-empty">
              <strong>Nuk ka ngjarje të dukshme për këtë rol.</strong>
            </div>
          )}
          <button className="text-link" type="button" onClick={() => onNavigate("security")}>
            Hap auditin →
          </button>
        </section>
      </div>
      <section className="scope-map">
        <div>
          <span>FUSHA AKTIVE</span>
          <h2>{roles[role].label}</h2>
          <p>
            {roles[role].description}
            <br />
            {scopeLabel}
          </p>
        </div>
        <div className="scope-visual">
          <span>LEXIMI I ADMINIT</span>
          <strong>25</strong>
          <small>rekorde për faqe · keyset</small>
        </div>
        <button type="button" onClick={() => onNavigate("security")}>
          Shiko kontrollet →
        </button>
      </section>
      <section className="capacity-command">
        <div>
          <span>PLANIFIKIMI I KAPACITETIT · JO GJENDJE AKTUALE</span>
          <h2>{data.capacity.target_population.toLocaleString("sq-AL")} rekorde si objektiv.</h2>
          <p>Objektiv inxhinierik i patestuar në shkallë kombëtare; jo numër real anëtarësh.</p>
        </div>
        <dl>
          <div>
            <dt>PAKO IMPORTI · PLAN</dt>
            <dd>{data.capacity.import_batch_size.toLocaleString("sq-AL")}</dd>
          </div>
          <div>
            <dt>SEANCA BALLOTE · TARGET</dt>
            <dd>{data.capacity.peak_ballot_sessions.toLocaleString("sq-AL")}</dd>
          </div>
        </dl>
        {roles[role].modules.includes("population") && (
          <button type="button" onClick={() => onNavigate("population")}>
            Hap qendrën e të dhënave →
          </button>
        )}
      </section>
    </div>
  );
}

const statusLabels: Record<string, string> = {
  submitted: "Dorëzuar",
  local_review: "Shqyrtim lokal",
  under_local_review: "Në shqyrtim",
  additional_information_requested: "Kërkon informata",
  approved: "Aprovuar",
  suspended: "Pezulluar",
  declined: "Refuzuar",
  rejected: "Refuzuar",
  withdrawn: "Tërhequr",
  archived: "Arkivuar",
};
const applicationTransitions: Record<string, Array<[string, string]>> = {
  submitted: [
    ["under_local_review", "Nis shqyrtimin"],
    ["additional_information_requested", "Kërko informata"],
    ["approved", "Aprovo"],
    ["declined", "Refuzo"],
  ],
  local_review: [
    ["under_local_review", "Vazhdo shqyrtimin"],
    ["additional_information_requested", "Kërko informata"],
    ["approved", "Aprovo"],
    ["declined", "Refuzo"],
  ],
  under_local_review: [
    ["additional_information_requested", "Kërko informata"],
    ["approved", "Aprovo"],
    ["declined", "Refuzo"],
  ],
  additional_information_requested: [
    ["under_local_review", "Rihap shqyrtimin"],
    ["approved", "Aprovo"],
    ["declined", "Refuzo"],
    ["withdrawn", "Shëno tërheqjen"],
  ],
  approved: [
    ["suspended", "Pezullo"],
    ["withdrawn", "Shëno tërheqjen"],
    ["archived", "Arkivo"],
  ],
  suspended: [
    ["approved", "Rikthe si aktiv"],
    ["withdrawn", "Shëno tërheqjen"],
    ["archived", "Arkivo"],
  ],
};
function Applications({
  rows,
  page,
  busy,
  canAct,
  scopeLabel,
  onLoad,
  onReview,
}: {
  rows: ApiApplication[];
  page: ApplicationPage;
  busy: string;
  canAct: boolean;
  scopeLabel: string;
  onLoad: (options?: AdminLoadOptions) => Promise<void>;
  onReview: (id: string, status: string, reason: string) => void;
}) {
  const [filter, setFilter] = useState(page.status || "all"),
    [query, setQuery] = useState(page.query || ""),
    [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(""),
    [decision, setDecision] = useState(""),
    [reason, setReason] = useState("");
  async function refresh(nextFilter = filter, nextQuery = query, cursor?: string | null) {
    setLoading(true);
    try {
      await onLoad({ applicationStatus: nextFilter, query: nextQuery, cursor });
    } finally {
      setLoading(false);
    }
  }
  function changeFilter(next: string) {
    setFilter(next);
    void refresh(next, query);
  }
  function search(event: FormEvent) {
    event.preventDefault();
    void refresh(filter, query);
  }
  function openReview(item: ApiApplication) {
    setSelected((current) => (current === item.id ? "" : item.id));
    setDecision(applicationTransitions[item.status]?.[0]?.[0] ?? "");
    setReason("");
  }
  function submitReview(item: ApiApplication) {
    if (!decision || reason.trim().length < 8) return;
    onReview(item.id, decision, reason.trim());
    setSelected("");
    setDecision("");
    setReason("");
  }
  return (
    <>
      <div className="scope-warning">
        <strong>{canAct ? scopeLabel : `Pamje vetëm për lexim · ${scopeLabel}`}</strong>
        <span>Kërkimi dhe filtrimi ekzekutohen në server; asnjë vendim nuk merret pa arsye të shkruar.</span>
      </div>
      <form className="admin-toolbar" onSubmit={search}>
        <div>
          {[
            ["all", "Të gjitha"],
            ["submitted", "Të reja"],
            ["under_local_review", "Në shqyrtim"],
            ["additional_information_requested", "Kërkojnë informata"],
            ["approved", "Aprovuar"],
            ["declined", "Refuzuar"],
          ].map(([id, label]) => (
            <button
              className={filter === id ? "active" : ""}
              aria-pressed={filter === id}
              type="button"
              key={id}
              onClick={() => changeFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <label>
          <span className="sr-only">Kërko aplikime</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Prefiksi i referencës…"
          />
        </label>
        <button className="admin-search-button" type="submit" disabled={loading}>
          {loading ? "…" : "Kërko"}
        </button>
      </form>
      <div className="admin-table applications-table">
        <div className="admin-table-head">
          <span>REFERENCA / APLIKANTI</span>
          <span>QENDRA</span>
          <span>DORËZUAR</span>
          <span>STATUSI</span>
          <span>KONTAKTI</span>
          <span />
        </div>
        {rows.map((item) => {
          const transitions = applicationTransitions[item.status] ?? [];
          const expanded = selected === item.id;
          return (
            <article key={item.id}>
              <div>
                <strong>{item.reference_number}</strong>
                <small>
                  {item.first_name
                    ? `${item.first_name} ${item.last_name ?? ""} · ${item.personal_number_masked || "pa identifikues"}`
                    : "Rekord QA i inicializuar"}
                </small>
              </div>
              <span>
                {item.municipality ||
                  (item.assigned_center_id
                    ? (organizationUnit(item.assigned_center_id)?.municipality ??
                      item.assigned_center_id.replace("center-", ""))
                    : "Pa caktim")}
              </span>
              <span>{item.submitted_at ? new Date(item.submitted_at).toLocaleDateString("sq-AL") : "—"}</span>
              <i className={`status-chip ${item.status === "approved" ? "green" : "amber"}`}>
                {statusLabels[item.status] || item.status}
              </i>
              <span>{item.phone || "Pa kontakt testues"}</span>
              <div className="table-actions">
                {canAct && transitions.length ? (
                  <button
                    type="button"
                    className="primary"
                    aria-expanded={expanded}
                    onClick={() => openReview(item)}
                    disabled={busy === item.id}
                  >
                    {busy === item.id ? "Duke ruajtur…" : expanded ? "Mbyll" : "Shqyrto →"}
                  </button>
                ) : (
                  <span>{canAct ? "Status i mbyllur" : "Vetëm lexim"}</span>
                )}
              </div>
              {expanded && (
                <div className="activation-review full-row">
                  <p>
                    <strong>
                      {item.first_name || "Aplikant"} {item.last_name || "QA"}
                    </strong>
                    <br />
                    {item.reference_number}
                    <br />
                    Statusi aktual: {statusLabels[item.status] || item.status}
                  </p>
                  <label>
                    Vendimi
                    <select value={decision} onChange={(event) => setDecision(event.target.value)}>
                      {transitions.map(([value, label]) => (
                        <option value={value} key={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Arsyeja publike
                    <textarea
                      value={reason}
                      minLength={8}
                      rows={3}
                      placeholder="Shkruaj arsyen specifike që do ta shohë aplikanti…"
                      onChange={(event) => setReason(event.target.value)}
                    />
                  </label>
                  <div>
                    <button type="button" onClick={() => setSelected("")}>
                      Anulo
                    </button>
                    <button
                      className="primary"
                      type="button"
                      disabled={busy === item.id || !decision || reason.trim().length < 8}
                      onClick={() => submitReview(item)}
                    >
                      Konfirmo vendimin
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
        {rows.length === 0 && (
          <div className="table-empty">
            <strong>Nuk u gjet asnjë aplikim.</strong>
            <span>Ndrysho filtrin ose kërkimin dhe provo përsëri.</span>
          </div>
        )}
      </div>
      <div className="pagination-rail">
        <span>
          {rows.length} rekorde · maksimumi {page.limit} për faqe
        </span>
        {page.hasMore && (
          <button type="button" disabled={loading} onClick={() => refresh(filter, query, page.nextCursor)}>
            Faqja tjetër →
          </button>
        )}
      </div>
    </>
  );
}

function ActivationQueue({
  items,
  canAct,
  busy,
  onReview,
}: {
  items: ActivationRequest[];
  canAct: boolean;
  busy: string;
  onReview: (id: string, status: "verified" | "rejected", reason: string) => void;
}) {
  const [selected, setSelected] = useState("");
  const [reason, setReason] = useState("");
  return (
    <div className="activation-admin">
      <div className="scope-warning">
        <strong>Verifikim njerëzor i detyrueshëm</strong>
        <span>
          Asnjë anëtarësi nuk lidhet automatikisht. Çdo vendim njofton kërkuesin dhe ruhet në audit.
        </span>
      </div>
      <div className="admin-table simple">
        <div className="admin-table-head">
          <span>REFERENCA</span>
          <span>ANËTARI</span>
          <span>STATUSI</span>
          <span>KRIJUAR</span>
          <span />
        </div>
        {items.map((item) => (
          <article key={item.id}>
            <strong>{item.reference_number}</strong>
            <span>{item.member_number}</span>
            <i className={`status-chip ${item.status === "verified" ? "green" : "amber"}`}>{item.status}</i>
            <span>{new Date(item.created_at).toLocaleDateString("sq-AL")}</span>
            <button
              type="button"
              aria-expanded={selected === item.id}
              onClick={() => {
                setSelected((current) => (current === item.id ? "" : item.id));
                setReason("");
              }}
            >
              {selected === item.id ? "Mbyll ↑" : "Shqyrto →"}
            </button>
            {selected === item.id && item.status === "human_review" && (
              <div className="activation-review full-row">
                <p>
                  <strong>
                    {item.first_name} {item.last_name}
                  </strong>
                  <br />
                  {item.claim_email || "Pa email të ruajtur"}
                  <br />
                  {item.local_center_id
                    ? (organizationUnit(item.local_center_id)?.municipality ??
                      item.local_center_id.replace("center-", ""))
                    : ""}
                  {!item.user_id && (
                    <>
                      <br />
                      <b>Rekord i vjetër pa pronar: mund të refuzohet, por jo të lidhet.</b>
                    </>
                  )}
                </p>
                <label>
                  Arsyeja publike
                  <textarea
                    value={reason}
                    minLength={8}
                    rows={3}
                    placeholder="Shkruaj arsyen specifike të vendimit…"
                    onChange={(event) => setReason(event.target.value)}
                  />
                </label>
                <div>
                  <button
                    type="button"
                    disabled={!canAct || busy === `activation-${item.id}` || reason.trim().length < 8}
                    onClick={() => onReview(item.id, "rejected", reason)}
                  >
                    Refuzo
                  </button>
                  <button
                    className="primary"
                    type="button"
                    disabled={
                      !item.user_id || !canAct || busy === `activation-${item.id}` || reason.trim().length < 8
                    }
                    onClick={() => onReview(item.id, "verified", reason)}
                  >
                    {item.user_id ? "Verifiko dhe lidhe" : "Pa pronar"}
                  </button>
                </div>
              </div>
            )}
            {selected === item.id && item.status !== "human_review" && (
              <p className="full-row">{item.review_reason || "Vendimi është mbyllur."}</p>
            )}
          </article>
        ))}
        {items.length === 0 && (
          <div className="table-empty">
            <strong>Nuk ka kërkesa aktivizimi në këtë fushë.</strong>
            <span>Kërkesat e reja do të shfaqen këtu.</span>
          </div>
        )}
      </div>
    </div>
  );
}

const memberStatusLabels: Record<string, string> = {
  active: "Aktiv",
  suspended: "Pezulluar",
  inactive: "Joaktiv",
};
function Members({
  rows,
  page,
  onLoad,
}: {
  rows: ApiMember[];
  page: MemberPage;
  onLoad: (options?: AdminLoadOptions) => Promise<void>;
}) {
  const [query, setQuery] = useState(page.query || ""),
    [status, setStatus] = useState(page.status || "all"),
    [open, setOpen] = useState(""),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  async function refresh(nextStatus = status, nextQuery = query, cursor?: string | null) {
    setLoading(true);
    setError("");
    try {
      await onLoad({ memberStatus: nextStatus, memberQuery: nextQuery, memberCursor: cursor });
    } catch {
      setError("Lista e anëtarëve nuk u rifreskua.");
    } finally {
      setLoading(false);
    }
  }
  function changeStatus(next: string) {
    setStatus(next);
    void refresh(next, query);
  }
  function search(event: FormEvent) {
    event.preventDefault();
    void refresh(status, query);
  }
  return (
    <>
      <div className="scope-warning">
        <strong>Regjistër i lidhur me aprovimet</strong>
        <span>Anëtarët e rinj krijohen vetëm pas vendimit njerëzor dhe ruhen në D1.</span>
      </div>
      <form className="admin-toolbar" onSubmit={search}>
        <div>
          {[
            ["all", "Të gjithë"],
            ["active", "Aktivë"],
            ["suspended", "Pezulluar"],
            ["inactive", "Joaktivë"],
          ].map(([id, label]) => (
            <button
              className={status === id ? "active" : ""}
              type="button"
              key={id}
              onClick={() => changeStatus(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <label>
          <span className="sr-only">Kërko anëtar</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Numri, emri ose mbiemri…"
          />
        </label>
        <button className="admin-search-button" type="submit" disabled={loading}>
          {loading ? "…" : "Kërko"}
        </button>
      </form>
      {error && (
        <div className="inline-admin-error" role="alert">
          {error}
        </div>
      )}
      <div className="admin-table simple members-table">
        <div className="admin-table-head">
          <span>ANËTARI</span>
          <span>QENDRA</span>
          <span>STATUSI</span>
          <span>ANËTARËSUAR</span>
          <span />
        </div>
        {rows.map((item) => (
          <article key={item.id}>
            <div>
              <strong>{item.membership_number}</strong>
              <small>
                {item.first_name} {item.last_name}
                {open === item.id && (
                  <>
                    <br />
                    Aplikimi: {item.application_reference || "rekord QA i inicializuar"}
                  </>
                )}
              </small>
            </div>
            <span>
              {item.local_center_id
                ? (organizationUnit(item.local_center_id)?.municipality ??
                  item.local_center_id.replace("center-", ""))
                : "Pa qendër"}
            </span>
            <i className={`status-chip ${item.status === "active" ? "green" : "amber"}`}>
              {memberStatusLabels[item.status] || item.status}
            </i>
            <span>{new Date(item.joined_at).toLocaleDateString("sq-AL")}</span>
            <button
              type="button"
              aria-expanded={open === item.id}
              onClick={() => setOpen((current) => (current === item.id ? "" : item.id))}
            >
              {open === item.id ? "Mbyll ↑" : "Hap →"}
            </button>
          </article>
        ))}
        {rows.length === 0 && (
          <div className="table-empty">
            <strong>Nuk u gjet asnjë anëtar.</strong>
            <span>Ndrysho filtrin ose kërkimin dhe provo përsëri.</span>
          </div>
        )}
      </div>
      <div className="pagination-rail">
        <span>
          {rows.length} rekorde · maksimumi {page.limit} për faqe
        </span>
        {page.hasMore && (
          <button type="button" disabled={loading} onClick={() => refresh(status, query, page.nextCursor)}>
            Faqja tjetër →
          </button>
        )}
      </div>
    </>
  );
}

function unitLabel(unitId: string) {
  return organizationUnit(unitId)?.name ?? unitId;
}

function OrganizationStructure({ units, scopeLabel }: { units: OrganizationUnitRow[]; scopeLabel: string }) {
  const national = units.find((unit) => unit.unit_type === "national");
  const centers = units.filter((unit) => unit.unit_type === "center");
  const points = units.filter((unit) => unit.unit_type === "point");
  return (
    <div className="organization-layout">
      <section className="organization-hero">
        <div>
          <span>STRUKTURA ORGANIZATIVE · QA</span>
          <h2>Një organizatë. Tri nivele të lidhura.</h2>
          <p>
            Administrimi ndjek hierarkinë kombëtare → Qendra komunale → Pika lokale. Çdo audiencë, ngjarje dhe
            njoftim ruan njësinë e synuar.
          </p>
        </div>
        <div className="organization-stats">
          <article>
            <strong>
              {national?.member_count ?? centers.reduce((sum, row) => sum + Number(row.member_count), 0)}
            </strong>
            <span>rekorde aktive QA</span>
          </article>
          <article>
            <strong>{centers.length}</strong>
            <span>Qendra në katalogun QA</span>
          </article>
          <article>
            <strong>{points.length}</strong>
            <span>Pika në regjistrin provizor</span>
          </article>
        </div>
      </section>
      <div className="scope-warning">
        <strong>{scopeLabel}</strong>
        <span>
          Qendrat janë shtresa komunale. Emrat aktualë të Pikave janë provizorë dhe duhet të zëvendësohen nga
          regjistri i autorizuar para përdorimit real.
        </span>
      </div>
      <section className="organization-tree" aria-label="Pema organizative">
        <div className="national-node">
          <div>
            <small>NIVELI KOMBËTAR</small>
            <strong>Këshilli, Kryesia dhe Sekretariati i Përgjithshëm</strong>
          </div>
          <i>{national?.pending_count ?? 0} në shqyrtim</i>
        </div>
        <div className="center-grid">
          {centers.map((center) => (
            <article key={center.id}>
              <header>
                <div>
                  <div>
                    <small>QENDRA</small>
                    <h3>{center.name}</h3>
                  </div>
                </div>
                <strong>
                  {center.member_count} anëtarë · {center.pending_count} në shqyrtim
                </strong>
              </header>
              <div>
                {points
                  .filter((point) => point.parent_id === center.id)
                  .map((point) => (
                    <div className="point-row" key={point.id}>
                      <div>
                        <b>{point.name}</b>
                        <small>
                          {point.member_count} anëtarë · {point.pending_count} në shqyrtim
                        </small>
                      </div>
                      <i>QA</i>
                    </div>
                  ))}
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="statutory-board">
        <div className="panel-heading">
          <div>
            <span>ROLET DHE ORGANET</span>
            <h2>Struktura sipas statutit publik</h2>
          </div>
        </div>
        <div>
          {STATUTORY_STRUCTURE.map((level) => (
            <article key={level.level}>
              <span>{level.level}</span>
              <h3>Organet</h3>
              <ul>
                {level.bodies.map((body) => (
                  <li key={body}>{body}</li>
                ))}
              </ul>
              <h3>Përgjegjësitë / udhëheqja</h3>
              <ul>
                {level.leadership.map((role) => (
                  <li key={role}>{role}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <p>
          Rolet “koordinator”, “financa”, “privatësi” dhe “auditor” në sistem janë profile teknike të lejeve;
          ato nuk paraqiten si tituj statutorë pa miratim organizativ.
        </p>
      </section>
    </div>
  );
}

function AdminEvents({
  items,
  units,
  canAct,
  busy,
  onCreate,
  onPublish,
}: {
  items: AdminEvent[];
  units: OrganizationUnitRow[];
  canAct: boolean;
  busy: string;
  onCreate: (body: Record<string, unknown>) => void;
  onPublish: (id: string) => void;
}) {
  const defaultUnit =
    units.find((unit) => unit.unit_type === "national")?.id ??
    units.find((unit) => unit.unit_type === "center")?.id ??
    "national";
  const [show, setShow] = useState(false),
    [title, setTitle] = useState("Forum i ri i Qendrës"),
    // A week ahead of today in Kosovo: the server refuses a date that has passed.
    [date, setDate] = useState(() => localToday(new Date(Date.now() + 7 * 86_400_000))),
    [visibility, setVisibility] = useState("members"),
    [capacity, setCapacity] = useState(100),
    [description, setDescription] = useState("Takim për kontrollin QA të publikimit dhe regjistrimit."),
    [location, setLocation] = useState("Prishtinë"),
    [targetUnitId, setTargetUnitId] = useState(defaultUnit);
  function submit(event: FormEvent) {
    event.preventDefault();
    onCreate({
      title,
      eventDate: new Date(`${date}T18:00:00`).getTime(),
      visibility,
      capacity,
      description,
      location,
      targetUnitId,
    });
  }
  return (
    <>
      <div className="module-intro">
        <div>
          <span className="section-kicker">{items.length} NGJARJE NË SISTEM</span>
          <h2>Një ngjarje, audienca e saktë.</h2>
          <p>
            Zgjidh nivelin kombëtar, një Qendër ose një Pikë. Anëtari sheh vetëm ngjarjet që përputhen me
            vendosjen e tij.
          </p>
        </div>
        {canAct && (
          <button className="button" type="button" onClick={() => setShow((current) => !current)}>
            {show ? "Mbyll" : "+ Ngjarje e re"}
          </button>
        )}
      </div>
      {show && (
        <form className="cms-create-form" onSubmit={submit}>
          <label>
            Titulli
            <input value={title} onChange={(event) => setTitle(event.target.value)} required />
          </label>
          <label>
            Data
            <input
              type="date"
              value={date}
              min={localToday(new Date(Date.now() + 86_400_000))}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </label>
          <label>
            Vendi
            <input value={location} onChange={(event) => setLocation(event.target.value)} required />
          </label>
          <label>
            Dukshmëria
            <select value={visibility} onChange={(event) => setVisibility(event.target.value)}>
              <option value="members">Vetëm anëtarë</option>
              <option value="public">Publike</option>
            </select>
          </label>
          <label>
            Audienca organizative
            <select value={targetUnitId} onChange={(event) => setTargetUnitId(event.target.value)}>
              {units.map((unit) => (
                <option value={unit.id} key={unit.id}>
                  {unit.unit_type === "point" ? `↳ ${unit.name}` : unit.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Kapaciteti
            <input
              type="number"
              min="1"
              max="10000"
              value={capacity}
              onChange={(event) => setCapacity(Number(event.target.value))}
            />
          </label>
          <label className="full-row">
            Përshkrimi
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              required
            />
          </label>
          <button className="button button-small" disabled={busy === "event"}>
            Ruaj draftin →
          </button>
        </form>
      )}
      <div className="admin-event-grid">
        {items.map((item) => (
          <article key={item.id}>
            <span>{new Date(item.event_date).toLocaleDateString("sq-AL")}</span>
            <h2>{item.title}</h2>
            <p>
              {item.visibility} · {item.status}
            </p>
            <em className="unit-chip">{unitLabel(item.target_unit_id || "national")}</em>
            <div>
              <small>KAPACITETI</small>
              <strong>{item.capacity}</strong>
            </div>
            {canAct && item.status === "draft" && item.visibility !== "private" && (
              <button type="button" disabled={busy === `event-${item.id}`} onClick={() => onPublish(item.id)}>
                Publiko →
              </button>
            )}
            {item.visibility === "private" && <small>Draft i vjetër: nuk publikohet pa modul ftese.</small>}
          </article>
        ))}
      </div>
    </>
  );
}

function Finance({
  items,
  summary,
  canExport,
  busy,
  onExport,
}: {
  items: Contribution[];
  summary?: AdminData["financeSummary"];
  canExport: boolean;
  busy: string;
  onExport: (type: string) => void;
}) {
  const total = Number(summary?.amount_cents ?? 0) / 100,
    recordCount = Number(summary?.record_count ?? 0);
  return (
    <div className="finance-admin">
      <section className="finance-metrics">
        <article>
          <span>KONTRIBUTE VULLNETARE</span>
          <strong>€{total.toFixed(2)}</strong>
          <small>Totali nga agregati i bazës</small>
        </article>
        <article>
          <span>REKORDE</span>
          <strong>{recordCount.toLocaleString("sq-AL")}</strong>
          <small>Gjithë ledger-i · jo vetëm 50 të fundit</small>
        </article>
      </section>
      <section className="annual-compliance">
        <div>
          <span>MONITORIMI I KUFIRIT</span>
          <h2>INDIVIDUAL_CONTRIBUTION_CAP · v2026.01</h2>
          <p>Kufi QA prej €2,000 për testim; jo rregull ligjor i verifikuar.</p>
        </div>
      </section>
      <div className="admin-table ledger">
        <div className="admin-table-head">
          <span>TRANSAKSIONI</span>
          <span>DATA</span>
          <span>LLOJI</span>
          <span>SHUMA</span>
          <span>STATUSI</span>
        </div>
        {items.map((item) => (
          <article key={item.transaction_reference}>
            <strong>{item.transaction_reference}</strong>
            <span>{new Date(item.created_at).toLocaleDateString("sq-AL")}</span>
            <span>{item.payment_type}</span>
            <b>€{(item.amount_cents / 100).toFixed(2)}</b>
            <i className="status-chip amber">{item.status}</i>
          </article>
        ))}
      </div>
      <section className="reconciliation">
        <div>
          <span>EKSPORTET</span>
          <h2>{canExport ? "Të autorizuara dhe të audituara" : "Jo të autorizuara për këtë rol"}</h2>
        </div>
        <div>
          {[
            ["accounting", "Eksport kontabiliteti"],
            ["legal", "Raport ligjor"],
            ["settlements", "Raport settlements"],
          ].map(([type, label]) => (
            <button
              type="button"
              key={type}
              disabled={!canExport || busy === `export-${type}`}
              onClick={() => onExport(type)}
            >
              {label}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function Communications({
  tests,
  units,
  canAct,
  busy,
  onTest,
}: {
  tests: CampaignTest[];
  units: OrganizationUnitRow[];
  canAct: boolean;
  busy: string;
  onTest: (body: Record<string, unknown>) => void;
}) {
  const defaultUnit =
    units.find((unit) => unit.unit_type === "national")?.id ??
    units.find((unit) => unit.unit_type === "center")?.id ??
    "national";
  const [channel, setChannel] = useState("inapp"),
    [language, setLanguage] = useState("sq"),
    [title, setTitle] = useState("Njoftim i Qendrës"),
    [message, setMessage] = useState("Takimi i radhës është publikuar në portalin tënd."),
    [targetUnitId, setTargetUnitId] = useState(defaultUnit);
  const selected = units.find((unit) => unit.id === targetUnitId);
  const estimate = selected?.member_count ?? 0;
  return (
    <div>
      <div className="communication-builder">
        <section>
          <span>NJOFTIM I RI</span>
          <h2>Komunikim sipas pemës organizative.</h2>
          <p>
            Mesazhi brenda portalit ruhet për audiencën e zgjedhur. Email, SMS dhe push krijojnë vetëm provë
            audience derisa të konfigurohet një ofrues i miratuar.
          </p>
          <div className="builder-fields">
            <label>
              Kanali
              <select value={channel} onChange={(event) => setChannel(event.target.value)}>
                <option value="inapp">Brenda portalit</option>
                <option value="email">Email me pëlqim · test</option>
                <option value="sms">SMS me pëlqim · test</option>
                <option value="push">Push me pëlqim · test</option>
              </select>
            </label>
            <label>
              Gjuha
              <select value={language} onChange={(event) => setLanguage(event.target.value)}>
                <option value="sq">Shqip</option>
                <option value="sr">Srpski</option>
                <option value="en">English</option>
              </select>
            </label>
            <label className="full-row">
              Audienca
              <select value={targetUnitId} onChange={(event) => setTargetUnitId(event.target.value)}>
                {units.map((unit) => (
                  <option value={unit.id} key={unit.id}>
                    {unit.unit_type === "point" ? `↳ ${unit.name}` : unit.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="full-row">
              Titulli
              <input value={title} onChange={(event) => setTitle(event.target.value)} />
            </label>
            <label className="full-row">
              Mesazhi
              <textarea rows={4} value={message} onChange={(event) => setMessage(event.target.value)} />
            </label>
          </div>
        </section>
        <aside>
          <span>PARAPAMJA E AUDIENCËS</span>
          <div className="audience-number">
            <strong>{estimate}</strong>
            <small>anëtarë aktivë në {selected?.name ?? "audiencë"}</small>
          </div>
          <div className="approval-steps">
            <p>
              <span>✓</span>Fusha e rolit kontrollohet në server
            </p>
            <p>
              <span>✓</span>Pëlqimi kontrollohet për kanalet e jashtme
            </p>
            <p>
              <span>✓</span>Çdo veprim ruhet në audit
            </p>
          </div>
          <button
            className="button"
            type="button"
            disabled={!canAct || busy === "campaign" || message.trim().length < 10}
            onClick={() => onTest({ channel, language, title, message, targetUnitId })}
          >
            {canAct
              ? channel === "inapp"
                ? "Dërgo në portalet QA →"
                : "Krijo testin pa dërgim →"
              : "Vetëm lexim"}
          </button>
        </aside>
      </div>
      {tests.length > 0 && (
        <div className="admin-table simple">
          <div className="admin-table-head">
            <span>NJOFTIMI</span>
            <span>AUDIenca</span>
            <span>KANALI</span>
            <span>REZULTATI</span>
          </div>
          {tests.map((test) => (
            <article key={test.id}>
              <div>
                <strong>{test.title}</strong>
                <small>
                  {test.recipient_count} marrës · {test.language.toUpperCase()}
                </small>
              </div>
              <span>{unitLabel(test.target_unit_id || "national")}</span>
              <span>{test.channel}</span>
              <i className={`status-chip ${test.status === "portal_delivered" ? "green" : "amber"}`}>
                {test.status === "portal_delivered" ? "Dërguar në portal" : "Vetëm test"}
              </i>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function Moderation({
  items,
  canAct,
  busy,
  onAssign,
}: {
  items: Suggestion[];
  canAct: boolean;
  busy: string;
  onAssign: (id: string) => void;
}) {
  return (
    <>
      <div className="moderation-board">
        <article>
          <span>Të gjitha</span>
          <strong>{items.length}</strong>
        </article>
        <article>
          <span>Në shqyrtim</span>
          <strong>{items.filter((item) => item.status === "in_review").length}</strong>
        </article>
        <article>
          <span>Të caktuara</span>
          <strong>{items.filter((item) => item.status === "assigned").length}</strong>
        </article>
      </div>
      <div className="admin-table simple moderation-table">
        <div className="admin-table-head">
          <span>IDEJA</span>
          <span>KATEGORIA</span>
          <span>PRIVATËSIA</span>
          <span>STATUSI</span>
          <span />
        </div>
        {items.map((item) => (
          <article key={item.id}>
            <strong>{item.title}</strong>
            <span>{item.category}</span>
            <span>{item.private_submission ? "Private" : "Anonime"}</span>
            <i className="status-chip amber">{item.status}</i>
            {canAct ? (
              <button type="button" disabled={busy === `idea-${item.id}`} onClick={() => onAssign(item.id)}>
                Cakto →
              </button>
            ) : (
              <span>Vetëm lexim</span>
            )}
          </article>
        ))}
      </div>
    </>
  );
}

function PrivacyAdmin({
  items,
  canAct,
  busy,
  onUpdate,
}: {
  items: PrivacyRequest[];
  canAct: boolean;
  busy: string;
  onUpdate: (id: string, status: "in_progress" | "completed" | "restricted") => void;
}) {
  const statusLabels: Record<string, string> = {
    open: "E hapur",
    in_progress: "Në proces",
    completed: "Përfunduar",
    restricted: "E kufizuar",
  };
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const overdueCount = items.filter((item) => privacyDeadline(item.status, item.due_at, now).overdue).length;
  const closedCount = items.filter(
    (item) => item.status === "completed" || item.status === "restricted",
  ).length;
  return (
    <div className="privacy-admin">
      <section className="privacy-deadlines">
        <article className="urgent">
          <span>TË HAPURA</span>
          <strong>{items.filter((item) => item.status === "open").length}</strong>
          <small>Kërkojnë veprim</small>
        </article>
        <article>
          <span>NË PROCES</span>
          <strong>{items.filter((item) => item.status === "in_progress").length}</strong>
          <small>Status pune, jo vlerësim i afatit</small>
        </article>
        <article className={overdueCount ? "urgent" : ""}>
          <span>ME VONESË</span>
          <strong>{overdueCount}</strong>
          <small>Kërkesa të hapura pas afatit</small>
        </article>
        <article>
          <span>TË MBYLLURA</span>
          <strong>{closedCount}</strong>
          <small>Përfunduar ose kufizuar</small>
        </article>
      </section>
      <div className="admin-table simple">
        <div className="admin-table-head">
          <span>KËRKESA</span>
          <span>LLOJI</span>
          <span>AFATI</span>
          <span>STATUSI</span>
          <span />
        </div>
        {items.map((item) => (
          <article key={item.id}>
            <div className="privacy-case-summary">
              <strong>{item.reference_number}</strong>
              <details>
                <summary>Përshkrimi i kërkesës</summary>
                <p>
                  {item.details ||
                    "Kërkesë e mëparshme pa përshkrim. Kërko sqarim përpara se të kryesh korrigjimin."}
                </p>
              </details>
            </div>
            <span>{item.request_type}</span>
            <span>
              {Number.isFinite(item.due_at) && item.due_at > 0
                ? new Date(item.due_at).toLocaleDateString("sq-AL")
                : "—"}
              <small
                className={privacyDeadline(item.status, item.due_at, now).overdue ? "deadline-overdue" : ""}
              >
                {privacyDeadline(item.status, item.due_at, now).label}
              </small>
            </span>
            <i className={`status-chip ${item.status === "completed" ? "green" : "amber"}`}>
              {statusLabels[item.status] || item.status}
            </i>
            {!canAct ? (
              <span>Vetëm lexim</span>
            ) : item.status === "open" ? (
              <button
                type="button"
                disabled={busy === `privacy-${item.id}`}
                onClick={() => onUpdate(item.id, "in_progress")}
              >
                Merre në proces →
              </button>
            ) : item.status === "in_progress" ? (
              <div className="table-actions">
                <button
                  type="button"
                  disabled={busy === `privacy-${item.id}`}
                  onClick={() => onUpdate(item.id, "restricted")}
                >
                  Kufizo
                </button>
                <button
                  className="primary"
                  type="button"
                  disabled={busy === `privacy-${item.id}`}
                  onClick={() => onUpdate(item.id, "completed")}
                >
                  Përfundo
                </button>
              </div>
            ) : (
              <span>Rasti është mbyllur</span>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

function Security({ role }: { role: AdminRole }) {
  const [open, setOpen] = useState("");
  const controls = [
    {
      id: "sessions",
      title: "Seancat administrative",
      detail:
        "Seancat përdorin cookie HttpOnly; qasja administrative kontrollohet sërish në server për çdo kërkesë.",
    },
    {
      id: "exports",
      title: "Eksportet e audituara",
      detail: "Vetëm roli financiar mund të gjenerojë skedar dhe çdo eksport krijon hyrje auditimi.",
    },
    {
      id: "signal",
      title: "Kufizimi dhe rikuperimi",
      detail:
        "Kërkesat admin janë të kufizuara, të faqezuara dhe mund të rifreskohen pa ngarkuar gjithë bazën.",
    },
  ];
  return (
    <div className="security-layout">
      <section className="security-overview">
        <div>
          <span>GJENDJA E SIGURISË</span>
          <h2>Kontrolle dhe auditim të lidhur</h2>
          <p>Pa kredenciale, token, identifikues realë ose të dhëna karte në log.</p>
        </div>
        <strong>{role === "auditor" ? "AUDIT I PËRGJITHSHËM" : "VEPRIMET E LLOGARISË"}</strong>
      </section>
      <div className="security-grid">
        {controls.map((item) => (
          <section key={item.id}>
            <span>KONTROLL</span>
            <h3>{item.title}</h3>
            <p>{open === item.id ? item.detail : "Hap kontrollin për shpjegim operacional."}</p>
            <button
              type="button"
              aria-expanded={open === item.id}
              onClick={() => setOpen((current) => (current === item.id ? "" : item.id))}
            >
              {open === item.id ? "Mbyll ↑" : "Hap kontrollin →"}
            </button>
          </section>
        ))}
      </div>
      <AuditLog role={role} />
      <section className="incident-list">
        <div className="panel-heading">
          <div>
            <span>PROCEDURAT E INCIDENTIT</span>
            <h2>Skedarët operativë</h2>
          </div>
        </div>
        {["Qasje e paautorizuar", "Marrje e llogarisë", "Abuzim me eksport", "Mashtrim pagese"].map(
          (item) => (
            <button
              type="button"
              key={item}
              aria-expanded={open === item}
              onClick={() => setOpen((current) => (current === item ? "" : item))}
            >
              <b>{item}</b>
              <i>{open === item ? "Izolo, ruaj provat, njofto pronarin dhe dokumento." : "Procedura →"}</i>
            </button>
          ),
        )}
      </section>
    </div>
  );
}
