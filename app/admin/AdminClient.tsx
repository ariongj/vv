"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ProductShell, ShellNavItem } from "../components/ProductShell";
import { useModuleNavigation } from "../components/useModuleNavigation";
import { formatTime } from "@/lib/format";
import { adminRead, adminWrite } from "./adminApi";
import { unitName } from "./adminText";
import type { AdminAccess, AdminAction, AdminData, AdminLoadOptions, AdminRole } from "./adminTypes";
import {
  ModuleFailure,
  ModuleLoading,
  Notice,
  SessionNotice,
  ShellIcon,
  SignInAgain,
  SignInContext,
  AuditTrailContext,
  useSessionEnded,
} from "./AdminUi";
import { AdminDashboard } from "./Dashboard";
import { OrganizationStructure } from "./Structure";
import { Applications, type ApplicationTarget } from "./Applications";
import { ActivationQueue } from "./Activations";
import { Members } from "./Members";
import { PopulationOperations } from "./PopulationOperations";
import { AdminEvents } from "./Events";
import { Finance } from "./Finance";
import { Communications } from "./Communications";
import { VotingAdmin } from "./VotingAdmin";
import { Moderation } from "./Moderation";
import { PrivacyAdmin } from "./PrivacyAdmin";
import { CmsAdmin } from "./CmsAdmin";
import { Security } from "./Security";

export const roles: Record<AdminRole, { label: string; description: string; modules: string[] }> = {
  coordinator: {
    label: "Koordinim · sipas caktimit",
    description:
      "Aplikime, aktivizime, anëtarë, strukturë, ngjarje, komunikim, votime, moderim dhe përmbajtje brenda Qendrave të caktuara nga serveri.",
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
    label: "Financa · sipas caktimit",
    description:
      "Regjistri i kontributeve dhe eksportet financiare; pa qasje në ide private ose vendime anëtarësimi.",
    modules: ["dashboard", "finance", "security"],
  },
  privacy: {
    label: "Privatësi · sipas caktimit",
    description: "Kërkesat e privatësisë dhe auditimi përkatës; pa qasje në financa ose vendime anëtarësimi.",
    modules: ["dashboard", "privacy", "security"],
  },
  auditor: {
    label: "Auditim · lexim dhe miratim",
    description:
      "Pamje e gjerë vetëm për lexim, përveç lirimit të rezultateve të një votimi të hapur nga një person tjetër.",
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
  dashboard: ["Paneli kryesor", "Puna që pret dhe veprimet e fundit, sipas rolit aktiv."],
  applications: ["Aplikimet", "Shqyrtim njerëzor, me arsye të shkruar për çdo vendim."],
  members: ["Anëtarët", "Regjistri i anëtarëve, sipas statusit dhe Qendrës."],
  structure: ["Struktura organizative", "Niveli kombëtar, Qendrat, Pikat dhe përgjegjësitë statutore."],
  activations: ["Aktivizimet", "Lidhja e një anëtari ekzistues me llogarinë e tij, pas verifikimit."],
  population: ["Popullsia dhe të dhënat", "Kapaciteti i planifikuar, planet e importit dhe gjurmueshmëria."],
  events: ["Ngjarjet", "Drafte, publikim dhe audienca e çdo ngjarjeje."],
  finance: ["Financat", "Kontributet vullnetare dhe eksportet e audituara."],
  communications: ["Komunikimi", "Njoftime për një audiencë të caktuar të organizatës."],
  voting: ["Votime dhe konsultime", "Pyetja, audienca, afati, fshehtësia dhe rregulli i rezultateve."],
  suggestions: ["Idetë dhe moderimi", "Idetë e anëtarëve, me identitet të mbrojtur."],
  privacy: ["Privatësia", "Kërkesat e anëtarëve për të dhënat e tyre, me afat për secilën."],
  cms: ["Përmbajtja", "Drafte, versione dhe publikim i auditueshëm."],
  security: ["Siguria dhe auditi", "Gjurma e veprimeve dhe kontrollet e konsolës."],
};

const emptyData: AdminData = {
  applications: [],
  applicationPage: { limit: 25, nextCursor: null, hasMore: false, query: "", status: "all" },
  applicationCounts: [],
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

const LOAD_FAILED = "Serveri nuk ktheu të dhënat e rolit.";

/** Where the server lets this role work: the whole organization or the named Centers. */
function accessScopeLabel(access?: AdminAccess | null) {
  if (!access) return "duke u verifikuar…";
  if (access.scope === "national") return "niveli kombëtar";
  const centers = access.centerIds.map((id) => unitName(id, "Qendër e panjohur"));
  return centers.length ? centers.join(", ") : "asnjë Qendër e caktuar";
}

function subscribeToHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  window.addEventListener("popstate", callback);
  return () => {
    window.removeEventListener("hashchange", callback);
    window.removeEventListener("popstate", callback);
  };
}
const currentHash = () => window.location.hash.slice(1);

type Feedback = { message: string; type: "success" | "error" };

export function AdminPlatform({
  administrator,
  allowedRoles,
  initialRole,
  assignmentScope,
  logoutHref,
  signInHref,
}: {
  administrator: { displayName: string; email: string };
  allowedRoles: AdminRole[];
  /** The role named in the address (?rol=…), so a reload or a bookmark keeps it. */
  initialRole?: AdminRole;
  /**
   * Known on the server from the account's assignment, whose Centers limit every role in it, so a role's name
   * never changes on screen.
   */
  assignmentScope?: "national" | "centers";
  logoutHref: string;
  signInHref: string;
}) {
  const [role, setRole] = useState<AdminRole>(
      initialRole && allowedRoles.includes(initialRole) ? initialRole : allowedRoles[0],
    ),
    [feedback, setFeedback] = useState<Feedback | null>(null),
    [busy, setBusy] = useState(""),
    [data, setData] = useState<AdminData>(emptyData);
  const [active, setActive] = useModuleNavigation(roles[role].modules);
  const requested = useSyncExternalStore(subscribeToHash, currentHash, () => "");
  const sessionEnded = useSessionEnded();
  const [initialLoading, setInitialLoading] = useState(true),
    [refreshing, setRefreshing] = useState(false),
    [loadError, setLoadError] = useState(""),
    [lastUpdated, setLastUpdated] = useState(0);
  const requestState = useRef<{ sequence: number; controller: AbortController | null }>({
    sequence: 0,
    controller: null,
  });
  const loadOptions = useRef<AdminLoadOptions>({});
  const [applicationTarget, setApplicationTarget] = useState<ApplicationTarget | null>(null);
  /** The reference or title the audit log opens filtered to, when a record's trail was asked for. */
  const [auditQuery, setAuditQuery] = useState("");
  // Leaving the log by any way (menu, back button, a link) forgets the record it was opened for.
  const [shownModule, setShownModule] = useState(active);
  if (shownModule !== active) {
    setShownModule(active);
    if (active !== "security" && auditQuery) setAuditQuery("");
  }
  const running = useRef(false);
  const feedbackTimer = useRef(0);

  const flash = useCallback((message: string, type: Feedback["type"] = "success") => {
    window.clearTimeout(feedbackTimer.current);
    setFeedback({ message, type });
    // A confirmation leaves by itself; a problem stays until it is read and closed.
    if (type === "success") feedbackTimer.current = window.setTimeout(() => setFeedback(null), 7000);
  }, []);
  useEffect(() => () => window.clearTimeout(feedbackTimer.current), []);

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
      if (options.applicationOrder) params.set("applicationOrder", options.applicationOrder);
      if (options.memberOrder) params.set("memberOrder", options.memberOrder);
      if (options.query) params.set("query", options.query);
      if (options.cursor) params.set("cursor", options.cursor);
      if (options.memberQuery) params.set("memberQuery", options.memberQuery);
      if (options.memberCursor) params.set("memberCursor", options.memberCursor);
      const result = await adminRead<Partial<AdminData>>(params, LOAD_FAILED, controller.signal);
      // A newer read has started: its answer is the one that counts.
      if (requestState.current.sequence !== sequence) return result.ok;
      requestState.current.controller = null;
      setInitialLoading(false);
      setRefreshing(false);
      if (!result.ok) {
        setLoadError(result.error);
        return false;
      }
      const next = result.data;
      setData({
        ...emptyData,
        ...next,
        capacity: next.capacity ?? emptyData.capacity,
        population: next.population ?? emptyData.population,
        applicationPage: next.applicationPage ?? emptyData.applicationPage,
        memberPage: next.memberPage ?? emptyData.memberPage,
      });
      setLastUpdated(Date.now());
      return true;
    },
    [role],
  );
  useEffect(() => {
    const state = requestState.current;
    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(timer);
      state.controller?.abort();
    };
  }, [load]);

  const action: AdminAction = async (key, body, success, options) => {
    // One write at a time: a second press while a request runs changes nothing.
    if (running.current)
      return {
        ok: false,
        status: 0,
        error: "Një veprim tjetër është ende duke u ruajtur. Prit pak dhe provo përsëri.",
        code: "busy",
      };
    running.current = true;
    setBusy(key);
    const result = await adminWrite<never>(
      { ...body, adminRole: role },
      "Veprimi nuk u krye. Provo përsëri.",
    );
    if (result.ok) {
      const refreshed = await load();
      const message = typeof success === "function" ? success(result.data) : success;
      flash(refreshed ? message : `${message} Pamja nuk u rifreskua; përdor butonin Rifresko.`);
    } else {
      if (!options?.quietFailure) flash(result.error, "error");
      // A conflict means the record changed under the open view: load what is there now.
      if (result.status === 409) void load();
    }
    running.current = false;
    setBusy("");
    return result;
  };

  function changeRole(next: AdminRole) {
    if (next === role) return;
    requestState.current.controller?.abort();
    requestState.current.sequence += 1;
    loadOptions.current = {};
    window.clearTimeout(feedbackTimer.current);
    setFeedback(null);
    setData(emptyData);
    setInitialLoading(true);
    setLoadError("");
    setLastUpdated(0);
    // The module stays open when the new role has it too; otherwise the console goes home.
    if (!roles[next].modules.includes(active)) setActive("dashboard");
    setRole(next);
    // The address carries the role, so a reload, a bookmark or a shared link opens the same console.
    const url = new URL(window.location.href);
    url.searchParams.set("rol", next);
    window.history.replaceState(window.history.state, "", url);
  }

  // A link to a module of another role of this account, without a role in the address, opens with that role.
  const switchedForLink = useRef(false);
  useEffect(() => {
    if (switchedForLink.current) return;
    switchedForLink.current = true;
    const wanted = window.location.hash.slice(1);
    if (initialRole || !wanted || roles[role].modules.includes(wanted)) return;
    const owner = allowedRoles.find((key) => roles[key].modules.includes(wanted));
    if (!owner) return;
    const timer = window.setTimeout(() => changeRole(owner), 0);
    return () => window.clearTimeout(timer);
    // Only the address the console opened with is read, once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
                count:
                  data.privacyRequests.filter((row) => row.status === "open" || row.status === "in_progress")
                    .length || undefined,
              }
            : item,
    );
  const [configuredTitle, subtitle] = titles[active] ?? titles.dashboard;
  const firstName = administrator.displayName.split(" ")[0];
  const title = active === "dashboard" && firstName ? `Mirë se erdhe, ${firstName}.` : configuredTitle;
  const initials =
    administrator.displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "AD";
  const readOnly = role === "auditor";
  const scopeLabel = data.access || !loadError ? accessScopeLabel(data.access) : "e paverifikuar";
  const knownScope = assignmentScope ?? data.access?.scope;
  // The Centers of an assignment limit every role in it, so each name says where the role works.
  const scopedNames: Record<Exclude<AdminRole, "auditor">, [national: string, centers: string]> = {
    coordinator: ["Koordinim · kombëtar", "Koordinim · Qendrat e caktuara"],
    finance: ["Financa · kombëtare", "Financa · Qendrat e caktuara"],
    privacy: ["Privatësi · kombëtare", "Privatësi · Qendrat e caktuara"],
  };
  const roleName = (key: AdminRole) =>
    key === "auditor" || !knownScope ? roles[key].label : scopedNames[key][knownScope === "national" ? 0 : 1];
  const roleDescription =
    role === "coordinator" && data.access?.scope === "national"
      ? "Autoritet kombëtar: kjo llogari punon në të gjitha Qendrat. Llogaritë lokale kërkojnë caktim të veçantë në server."
      : roles[role].description;

  // A link or a typed address can name a module this role does not have.
  const forbidden =
    requested !== active && !roles[role].modules.includes(requested)
      ? allNav.find((item) => item.id === requested)
      : undefined;
  const rolesWithForbidden = forbidden
    ? allowedRoles.filter((key) => roles[key].modules.includes(forbidden.id))
    : [];

  const reload = () => void load();
  const coordinator = role === "coordinator";
  const openAudit = useCallback(
    (query: string) => {
      setAuditQuery(query.trim());
      setActive("security");
    },
    [setActive],
  );

  return (
    <SignInContext.Provider value={signInHref}>
      <AuditTrailContext.Provider value={roles[role].modules.includes("security") ? openAudit : null}>
        <ProductShell
          variant="admin"
          active={active}
          onChange={(module) => {
            setAuditQuery("");
            setActive(module);
          }}
          nav={nav}
          title={title}
          subtitle={subtitle}
          logoutHref={logoutHref}
          profile={{ initials, name: administrator.displayName, role: roleName(role) }}
        >
          <div className="admin-feedback">
            <div role="status" aria-live="polite">
              {feedback?.type === "success" && (
                <FeedbackToast feedback={feedback} onClose={() => setFeedback(null)} />
              )}
            </div>
            <div role="alert">
              {feedback?.type === "error" && (
                <FeedbackToast feedback={feedback} onClose={() => setFeedback(null)} />
              )}
            </div>
          </div>
          <div className="console-bar">
            <div className="console-role">
              <label htmlFor="admin-role">Roli aktiv</label>
              <select
                id="admin-role"
                value={role}
                onChange={(event) => changeRole(event.target.value as AdminRole)}
              >
                {allowedRoles.map((key) => (
                  <option value={key} key={key}>
                    {roleName(key)}
                  </option>
                ))}
              </select>
            </div>
            <p className="console-scope">
              <span>
                <ShellIcon name="pin" size={16} />
                Fusha e rolit: <strong>{scopeLabel}</strong>
              </span>
              {readOnly && (
                <span className="state-pill neutral">
                  <ShellIcon name="eye" size={13} />
                  Vetëm lexim
                </span>
              )}
            </p>
            <div
              className={`console-sync${loadError ? " failed" : refreshing ? " working" : ""}`}
              aria-live="polite"
            >
              <span>
                {loadError
                  ? lastUpdated
                    ? `Rifreskimi dështoi · të dhënat janë nga ora ${formatTime(lastUpdated)}`
                    : "Baza nuk u lexua"
                  : refreshing
                    ? "Duke rifreskuar…"
                    : lastUpdated
                      ? `Baza e lidhur · përditësuar në ${formatTime(lastUpdated)}`
                      : "Duke u lidhur me bazën…"}
              </span>
              {sessionEnded ? (
                <SignInAgain quiet />
              ) : (
                (lastUpdated || !loadError) && (
                  <button type="button" className="admin-button" disabled={refreshing} onClick={reload}>
                    <ShellIcon name="refresh" size={16} />
                    {loadError ? "Provo përsëri" : "Rifresko"}
                  </button>
                )
              )}
            </div>
          </div>
          <SessionNotice />
          {loadError && lastUpdated && !sessionEnded ? (
            <Notice tone="warning" title="Të dhënat nuk u rifreskuan.">
              {loadError} Lista më poshtë mbetet ajo e orës {formatTime(lastUpdated)}.
            </Notice>
          ) : null}
          {forbidden && (
            <Notice
              tone="warning"
              title={`Moduli «${forbidden.label}» nuk hapet me rolin ${roleName(role)}.`}
            >
              {rolesWithForbidden.length ? (
                <>
                  Ai i përket një roli tjetër të kësaj llogarie:{" "}
                  {rolesWithForbidden.map((key) => (
                    <button type="button" className="admin-button" key={key} onClick={() => changeRole(key)}>
                      Kalo te roli {roleName(key)}
                    </button>
                  ))}
                </>
              ) : (
                "Kjo llogari nuk ka një rol që e sheh këtë modul. Po shfaqet paneli kryesor."
              )}
            </Notice>
          )}
          {initialLoading ? (
            <ModuleLoading label="Duke ngarkuar të dhënat e rolit…" />
          ) : loadError && !lastUpdated ? (
            <ModuleFailure
              title="Të dhënat nuk u ngarkuan."
              message={`${loadError} Asnjë numër nuk shfaqet derisa të lexohet baza.`}
              onRetry={reload}
              busy={refreshing}
            />
          ) : (
            <>
              {active === "dashboard" && (
                <AdminDashboard
                  role={role}
                  roleLabel={roleName(role)}
                  roleDescription={roleDescription}
                  modules={roles[role].modules}
                  onNavigate={(module, open) => {
                    if (module === "applications" && open) setApplicationTarget(open);
                    setActive(module);
                  }}
                  data={data}
                  scopeLabel={scopeLabel}
                />
              )}
              {active === "structure" && (
                <OrganizationStructure units={data.organizationUnits} scopeLabel={scopeLabel} />
              )}
              {active === "applications" && (
                <Applications
                  rows={data.applications}
                  page={data.applicationPage}
                  counts={data.applicationCounts}
                  canAct={coordinator}
                  role={role}
                  target={applicationTarget}
                  onTargetShown={() => setApplicationTarget(null)}
                  onLoad={load}
                  action={action}
                />
              )}
              {active === "activations" && (
                <ActivationQueue items={data.activationRequests} canAct={coordinator} action={action} />
              )}
              {active === "members" && (
                <Members
                  rows={data.members}
                  page={data.memberPage}
                  onLoad={load}
                  onOpenApplication={(open) => {
                    setApplicationTarget(open);
                    setActive("applications");
                  }}
                />
              )}
              {active === "population" && (
                <PopulationOperations
                  capacity={data.capacity}
                  population={data.population}
                  operations={data.dataOperations}
                  canPlan={coordinator}
                  national={(assignmentScope ?? data.access?.scope) !== "centers"}
                  busy={busy === "population-plan"}
                  action={action}
                />
              )}
              {active === "events" && (
                <AdminEvents
                  items={data.adminEvents}
                  units={data.organizationUnits}
                  canAct={coordinator}
                  action={action}
                />
              )}
              {active === "finance" && (
                <Finance
                  items={data.contributions}
                  summary={data.financeSummary}
                  role={role}
                  canExport={role === "finance"}
                  busy={busy}
                  action={action}
                />
              )}
              {active === "communications" && (
                <Communications
                  tests={data.campaignTests}
                  units={data.organizationUnits}
                  canAct={coordinator}
                  action={action}
                />
              )}
              {active === "voting" && (
                <VotingAdmin
                  actorRole={role}
                  access={data.access}
                  units={data.organizationUnits}
                  onDone={(message, type) => {
                    flash(message, type);
                    void load();
                  }}
                />
              )}
              {active === "suggestions" && (
                <Moderation items={data.suggestions} canAct={coordinator} busy={busy} action={action} />
              )}
              {active === "privacy" && (
                <PrivacyAdmin
                  items={data.privacyRequests}
                  notes={data.privacyNotes}
                  canAct={role === "privacy"}
                  action={action}
                />
              )}
              {active === "cms" && (
                <CmsAdmin
                  actorRole={role}
                  onDone={(message, type) => {
                    flash(message, type);
                    void load();
                  }}
                />
              )}
              {active === "security" && <Security key={role} role={role} auditQuery={auditQuery} />}
            </>
          )}
        </ProductShell>
      </AuditTrailContext.Provider>
    </SignInContext.Provider>
  );
}

function FeedbackToast({ feedback, onClose }: { feedback: Feedback; onClose: () => void }) {
  return (
    <div className={`toast ${feedback.type}`}>
      <span aria-hidden="true">{feedback.type === "error" ? "!" : "✓"}</span>
      <p>{feedback.message}</p>
      <button type="button" className="toast-close" aria-label="Mbyll njoftimin" onClick={onClose}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.4" />
        </svg>
      </button>
    </div>
  );
}
