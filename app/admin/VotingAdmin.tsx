"use client";

import { FormEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { SECRET_BALLOT_MINIMUM_ELECTORATE } from "@/app/api/demo/rules";
import { formatDate, formatDateTime, formatNumber, formatTime } from "@/lib/format";
import { FormErrorSummary, FormField } from "../components/FormField";
import { adminRead, adminWrite } from "./adminApi";
import { ConfirmDialog } from "./AdminDialog";
import { ballotLabel, pollAudienceLabel, relativeDay, resultRuleLabel, unitName } from "./adminText";
import type { AdminAccess, AdminRole, OrganizationUnitRow } from "./adminTypes";
import {
  AdminTable,
  FilterChips,
  ModuleFailure,
  ModuleLoading,
  Notice,
  RecordFacts,
  RecordName,
  RowToggle,
  SectionHead,
  ShellIcon,
  StatePill,
  useNow,
  type Column,
} from "./AdminUi";

type AdminPoll = {
  id: string;
  title: string;
  audience_rule_json: string;
  ballot_type: string;
  result_visibility: string;
  status: string;
  opens_at: number;
  closes_at: number;
  results_released_at?: number | null;
  created_by_current_user?: number;
  /** Set on a secret poll that closed with too few ballots to show a tally by option without revealing choices. */
  results_withheld?: number;
  ballots_cast?: number;
};
type PollOption = { id: string; poll_id: string; label: string; position: number };
type PollVote = { poll_id: string; option_id: string; vote_count: number };
/** Accounts that could vote if a poll opened now, nationally (unscoped roles only) and by Center. */
type Voters = { national: number | null; centers: Record<string, number> };
type VotingRead = {
  polls?: AdminPoll[];
  pollOptions?: PollOption[];
  pollVotes?: PollVote[];
  voters?: Voters;
  /** Whether results may wait for an audit: only when an auditor other than this person could release them. */
  resultRules?: { afterClose: boolean; afterAudit: boolean };
};

type AudienceRule = { audience?: "center" | "all_active"; centerId?: string | null };
type Field =
  "title" | "options" | "audience" | "centerId" | "ballotType" | "resultVisibility" | "durationDays";
const FIELD_ORDER: Field[] = [
  "title",
  "options",
  "audience",
  "centerId",
  "ballotType",
  "resultVisibility",
  "durationDays",
];

const ABSTAIN = "Abstenoj";
/** Eight alternatives at most, one of them the abstention the system adds. */
const MAXIMUM_OPTIONS = 7;
const LOAD_FAILED = "Votimet nuk u lexuan. Provo përsëri.";

function readAudienceRule(value: string): AudienceRule {
  try {
    const parsed = JSON.parse(value) as AudienceRule;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function normalizeOption(value: string) {
  return value.trim().normalize("NFKC").toLocaleLowerCase("sq");
}

/** The state of a poll in words. Drafts are never counted, closed polls only when the rule allows it. */
function pollState(poll: AdminPoll) {
  if (poll.status === "draft") return { label: "Draft, pa votim", tone: "warning" } as const;
  if (poll.status === "open") return { label: "Hapur", tone: "success" } as const;
  if (poll.results_released_at) return { label: "Mbyllur, rezultate të liruara", tone: "neutral" } as const;
  return { label: "Mbyllur", tone: "neutral" } as const;
}

/*
 * Consultations of the members. A coordinator opens a poll with its rules
 * fixed in advance: the audience, whether the ballot is secret, when results
 * appear and how long it runs. The list of voters is frozen as a snapshot
 * when the poll opens. The console only ever reads totals per alternative;
 * who voted for what is never sent to it.
 */
export function VotingAdmin({
  actorRole,
  access,
  units = [],
  onDone,
}: {
  actorRole: AdminRole;
  access?: AdminAccess | null;
  units?: OrganizationUnitRow[];
  onDone: (message: string, type?: "success" | "error") => void;
}) {
  const now = useNow();
  const [polls, setPolls] = useState<AdminPoll[]>([]);
  const [pollOptions, setPollOptions] = useState<PollOption[]>([]);
  const [pollVotes, setPollVotes] = useState<PollVote[]>([]);
  const [voters, setVoters] = useState<Voters | null>(null);
  const [afterAudit, setAfterAudit] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState("all");
  const [opened, setOpened] = useState("");
  const [releasing, setReleasing] = useState<AdminPoll | null>(null);
  const [closingEarly, setClosingEarly] = useState<AdminPoll | null>(null);
  const requestRef = useRef<{ id: number; controller: AbortController } | null>(null);
  const sequence = useRef(0);

  const load = useCallback(async () => {
    requestRef.current?.controller.abort();
    const controller = new AbortController();
    const id = ++sequence.current;
    requestRef.current = { id, controller };
    setLoading(true);
    setLoadError("");
    const params = new URLSearchParams({ scope: "voting", view: "admin", adminRole: actorRole });
    const result = await adminRead<VotingRead>(params, LOAD_FAILED, controller.signal);
    if (id !== sequence.current) return;
    setLoading(false);
    if (!result.ok) {
      setLoadError(result.error);
      return;
    }
    setPolls(result.data.polls ?? []);
    setPollOptions(result.data.pollOptions ?? []);
    setPollVotes(result.data.pollVotes ?? []);
    setVoters(result.data.voters ?? null);
    setAfterAudit(result.data.resultRules?.afterAudit !== false);
  }, [actorRole]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(timer);
      sequence.current += 1;
      requestRef.current?.controller.abort();
    };
  }, [load]);

  const canCreate = actorRole === "coordinator";
  const open = polls.filter((poll) => poll.status === "open");
  const closedPolls = polls.filter((poll) => poll.status === "closed");
  const awaitingRelease = closedPolls.filter(
    (poll) => poll.result_visibility === "after_audit" && !poll.results_released_at,
  );
  const rows =
    filter === "open"
      ? open
      : filter === "closed"
        ? closedPolls
        : filter === "release"
          ? awaitingRelease
          : polls;

  const columns: Column<AdminPoll>[] = [
    {
      id: "question",
      header: "Pyetja",
      primary: true,
      width: "minmax(240px, 2.2fr)",
      cell: (poll) => (
        <RecordName name={poll.title} note={pollAudienceLabel(readAudienceRule(poll.audience_rule_json))} />
      ),
    },
    {
      id: "ballot",
      header: "Ballota",
      minor: true,
      width: "minmax(110px, 0.7fr)",
      cell: (poll) => ballotLabel(poll.ballot_type),
    },
    {
      id: "closes",
      header: "Mbyllet",
      width: "minmax(140px, 0.9fr)",
      cell: (poll) => (
        <span className="date-cell">
          {formatDate(poll.closes_at, "short")}, {formatTime(poll.closes_at)}
          <small>{relativeDay(poll.closes_at, now)}</small>
        </span>
      ),
    },
    {
      id: "status",
      header: "Gjendja",
      width: "minmax(150px, 1fr)",
      cell: (poll) => <StatePill state={pollState(poll)} />,
    },
    {
      id: "actions",
      header: "Veprimet",
      actions: true,
      cell: (poll) => (
        <RowToggle
          expanded={opened === poll.id}
          verb="Rregullat dhe rezultatet"
          record={`për ${poll.title}`}
          onClick={() => setOpened((current) => (current === poll.id ? "" : poll.id))}
        />
      ),
    },
  ];

  return (
    <div className="voting-view">
      {canCreate ? (
        <PollBuilder
          access={access}
          units={units}
          voters={voters}
          afterAudit={afterAudit}
          actorRole={actorRole}
          onCreated={(message) => {
            onDone(message);
            void load();
          }}
        />
      ) : (
        <Notice title="Kontrolli i votimeve">
          Ky rol nuk hap dhe nuk ndryshon votime. Rezultatet që kërkojnë audit i liron një person tjetër nga
          ai që e hapi votimin.
        </Notice>
      )}

      <section className="admin-section">
        <SectionHead
          title="Votimet"
          icon="ballot"
          note="Konsola sheh vetëm numrin e votave për çdo alternativë, kurrë kush për çfarë votoi."
        >
          <button type="button" className="admin-button" disabled={loading} onClick={() => void load()}>
            <ShellIcon name="refresh" size={16} />
            {loading ? "Duke lexuar…" : "Rifresko votimet"}
          </button>
        </SectionHead>
        {loading && !polls.length ? (
          <ModuleLoading label="Duke lexuar votimet…" />
        ) : loadError && !polls.length ? (
          <ModuleFailure
            title="Votimet nuk u lexuan."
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
            <FilterChips
              label="Cilat votime shfaqen"
              value={filter}
              onChange={setFilter}
              options={[
                { id: "all", label: "Të gjitha", count: polls.length },
                { id: "open", label: "Të hapura", count: open.length },
                { id: "closed", label: "Të mbyllura", count: closedPolls.length },
                { id: "release", label: "Presin lirimin", count: awaitingRelease.length },
              ]}
            />
            <AdminTable
              caption="Votimet"
              columns={columns}
              rows={rows}
              rowKey={(poll) => poll.id}
              busy={loading}
              emptyArt="kuvendi"
              detail={(poll) =>
                opened === poll.id ? (
                  <PollDetail
                    poll={poll}
                    actorRole={actorRole}
                    options={pollOptions.filter((option) => option.poll_id === poll.id)}
                    votes={pollVotes.filter((vote) => vote.poll_id === poll.id)}
                    onRelease={() => setReleasing(poll)}
                    onCloseEarly={() => setClosingEarly(poll)}
                  />
                ) : null
              }
              empty={
                <>
                  <strong>
                    {filter === "all" ? "Ende nuk ka votime në këtë fushë." : "Asnjë votim në këtë listë."}
                  </strong>
                  <p>
                    {canCreate
                      ? "Hap një votim me formularin më lart; ai shfaqet këtu menjëherë."
                      : "Votimet që hapin koordinatorët shfaqen këtu."}
                  </p>
                </>
              }
            />
          </>
        )}
      </section>

      {releasing && (
        <ConfirmDialog
          title="Liro rezultatet"
          subtitle={releasing.title}
          confirmLabel="Liro rezultatet"
          busyLabel="Duke liruar…"
          onClose={() => setReleasing(null)}
          onConfirm={async () => {
            const poll = releasing;
            const result = await adminWrite<{ existing?: boolean }>(
              { action: "release_poll_results", adminRole: actorRole, pollId: poll.id },
              "Rezultatet nuk u liruan. Provo përsëri.",
            );
            if (!result.ok) return result;
            onDone(
              result.data.existing
                ? "Rezultatet e këtij votimi ishin liruar tashmë."
                : `Rezultatet e «${poll.title}» u liruan; anëtarët e audiencës i shohin tani.`,
            );
            void load();
            return null;
          }}
        >
          <p>
            Anëtarët e audiencës i shohin rezultatet menjëherë pas lirimit. Lirimi ruhet në audit si miratim
            nga një person i dytë dhe nuk kthehet mbrapsht.
          </p>
        </ConfirmDialog>
      )}
      {closingEarly && (
        <ConfirmDialog
          title="Mbyll votimin para kohe"
          subtitle={`${closingEarly.title} · mbyllet ${formatDateTime(closingEarly.closes_at)}`}
          confirmLabel="Mbyll votimin"
          busyLabel="Duke mbyllur…"
          danger
          reason={{
            label: "Arsyeja e mbylljes së hershme",
            hint: "Ruhet në auditim bashkë me orën e planifikuar të mbylljes.",
            minLength: 10,
            maxLength: 300,
          }}
          onClose={() => setClosingEarly(null)}
          onConfirm={async (reason) => {
            const poll = closingEarly;
            const result = await adminWrite<{ existing?: boolean }>(
              { action: "close_poll", adminRole: actorRole, pollId: poll.id, reason },
              "Votimi nuk u mbyll. Provo përsëri.",
            );
            if (!result.ok) return result;
            onDone(
              result.data.existing
                ? `«${poll.title}» ishte mbyllur tashmë.`
                : `«${poll.title}» u mbyll. Vota të reja nuk pranohen më.`,
            );
            void load();
            return null;
          }}
        >
          <p>
            Anëtarët nuk mund të votojnë më nga ky çast, edhe pse votimi ishte planifikuar të mbyllej më vonë.
            Rezultatet ndjekin rregullin e votimit pas mbylljes. Mbyllja nuk kthehet mbrapsht.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function PollDetail({
  poll,
  actorRole,
  options,
  votes,
  onRelease,
  onCloseEarly,
}: {
  poll: AdminPoll;
  actorRole: AdminRole;
  options: PollOption[];
  votes: PollVote[];
  onRelease: () => void;
  onCloseEarly: () => void;
}) {
  const rule = readAudienceRule(poll.audience_rule_json);
  const closed = poll.status === "closed";
  const released = Boolean(poll.results_released_at);
  const requiresAudit = poll.result_visibility === "after_audit";
  // Drafts and open polls never show a number; a closed poll shows them to the
  // auditor, and to others once its rule allows it.
  const countsVisible = closed && (actorRole === "auditor" || !requiresAudit || released);
  const canRelease =
    actorRole === "auditor" && closed && requiresAudit && !released && poll.created_by_current_user !== 1;
  const withheld = Boolean(poll.results_withheld);
  const total = withheld
    ? Number(poll.ballots_cast ?? 0)
    : votes.reduce((sum, vote) => sum + Number(vote.vote_count || 0), 0);
  const resultState =
    poll.status === "draft"
      ? "Draft: votimi nuk është hapur dhe nuk ka rezultate."
      : !closed
        ? "Numrat mbeten të fshehur derisa votimi të mbyllet."
        : withheld
          ? "Votimi u mbyll."
          : requiresAudit && !released
            ? actorRole === "auditor"
              ? "Numrat janë të dukshëm për kontroll; anëtarët nuk i shohin ende."
              : "Rezultatet presin lirimin nga auditori."
            : requiresAudit
              ? "Rezultatet u liruan pas auditit dhe anëtarët i shohin."
              : "Rezultatet janë të dukshme për anëtarët pas mbylljes.";

  return (
    <>
      <RecordFacts
        facts={[
          ["Audienca", pollAudienceLabel(rule)],
          ["Ballota", ballotLabel(poll.ballot_type)],
          ["Rezultatet", resultRuleLabel(poll.result_visibility)],
          ["Hapur më", formatDateTime(poll.opens_at)],
          ["Mbyllet më", formatDateTime(poll.closes_at)],
          ...(released
            ? ([["Liruar më", formatDateTime(poll.results_released_at)]] as Array<[string, string]>)
            : []),
        ]}
      />
      <div className="poll-results">
        <p className="detail-note" aria-live="polite">
          {resultState}
          {countsVisible ? ` Gjithsej ${formatNumber(total)} ${total === 1 ? "votë" : "vota"}.` : ""}
          {countsVisible && withheld
            ? " Numërimi sipas alternativave nuk shfaqet për askënd, sepse me kaq pak vota të fshehta do të tregonte si votoi secili."
            : ""}
        </p>
        <ul>
          {options.map((option) => {
            const count = Number(votes.find((vote) => vote.option_id === option.id)?.vote_count ?? 0);
            const share = total ? Math.round((count / total) * 100) : 0;
            return (
              <li key={option.id}>
                <span>{option.label}</span>
                {countsVisible && withheld ? (
                  <strong className="muted">Nuk shfaqet</strong>
                ) : countsVisible ? (
                  <>
                    <span className="poll-bar" aria-hidden="true">
                      <i style={{ width: `${share}%` }} />
                    </span>
                    <strong>
                      {formatNumber(count)} <small>{share}%</small>
                    </strong>
                  </>
                ) : (
                  <strong className="muted">Pa numra</strong>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {actorRole === "coordinator" && poll.status === "open" && (
        <div className="detail-actions">
          <button type="button" className="admin-button danger" onClick={onCloseEarly}>
            <ShellIcon name="ban" size={16} />
            Mbyll para kohe
          </button>
          <p>Votimi mbyllet menjëherë; vota të reja nuk pranohen më.</p>
        </div>
      )}
      {canRelease ? (
        <div className="detail-actions">
          <button type="button" className="admin-button primary" onClick={onRelease}>
            <ShellIcon name="eye" size={16} />
            Liro rezultatet
          </button>
          <p>Lirimi i bën rezultatet të dukshme për anëtarët e audiencës.</p>
        </div>
      ) : actorRole === "auditor" &&
        closed &&
        requiresAudit &&
        !released &&
        poll.created_by_current_user === 1 ? (
        <p className="detail-note">
          Ti e ke hapur këtë votim, ndaj rezultatet duhet t’i lirojë një auditor tjetër.
        </p>
      ) : null}
    </>
  );
}

/** How many accounts could vote, as a sentence start. */
function voterCountText(count: number) {
  if (count === 0) return "Askush nuk mund të votojë";
  return `${formatNumber(count)} ${count === 1 ? "anëtar mund të votojë" : "anëtarë mund të votojnë"}`;
}

function PollBuilder({
  access,
  units,
  voters,
  afterAudit,
  actorRole,
  onCreated,
}: {
  access?: AdminAccess | null;
  units: OrganizationUnitRow[];
  voters: Voters | null;
  /** False when no other auditor could release held results, so the builder does not offer that rule. */
  afterAudit: boolean;
  actorRole: AdminRole;
  onCreated: (message: string) => void;
}) {
  const national = access?.scope === "national";
  const centers = units.filter(
    (unit) => unit.unit_type === "center" && (national || !access || access.centerIds.includes(unit.id)),
  );
  const [title, setTitle] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [ballotType, setBallotType] = useState("secret");
  const [audience, setAudience] = useState("center");
  const [centerId, setCenterId] = useState("");
  const [chosenVisibility, setResultVisibility] = useState("after_close");
  const resultVisibility = afterAudit ? chosenVisibility : "after_close";
  const [durationDays, setDurationDays] = useState("7");
  const [problems, setProblems] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState("");
  const [confirming, setConfirming] = useState(false);
  const summary = useRef<HTMLDivElement>(null);
  const prefix = useId();
  const fieldId = (field: Field) => `${prefix}-${field}`;
  const chosenCenter = centers.length === 1 ? centers[0].id : centerId;
  const chosenCenterRow = centers.find((unit) => unit.id === chosenCenter);
  const audienceSize =
    audience === "all_active"
      ? units.find((unit) => unit.unit_type === "national")?.member_count
      : chosenCenterRow?.member_count;
  const voterCount = !voters
    ? undefined
    : audience === "all_active"
      ? (voters.national ?? undefined)
      : chosenCenter
        ? (voters.centers[chosenCenter] ?? 0)
        : undefined;

  function clear(field: Field) {
    if (problems[field]) setProblems((current) => ({ ...current, [field]: undefined }));
  }
  function show(found: Partial<Record<Field, string>>) {
    setProblems(found);
    const first = FIELD_ORDER.find((field) => found[field]);
    window.requestAnimationFrame(() => {
      const target =
        first === "options"
          ? document.querySelector<HTMLInputElement>(`[data-option-list="${prefix}"] input`)
          : first
            ? document.getElementById(fieldId(first))
            : summary.current;
      target?.focus();
    });
  }

  function validate() {
    const found: Partial<Record<Field, string>> = {};
    const question = title.trim();
    if (!question) found.title = "Shkruaj pyetjen e votimit.";
    else if (question.length > 180) found.title = "Pyetja mund të ketë më së shumti 180 shenja.";
    const filled = options.map((option) => option.trim());
    const normalized = filled.map(normalizeOption);
    if (filled.some((option) => !option))
      found.options = "Plotëso çdo alternativë ose hiqe atë që nuk të duhet.";
    else if (filled.length < 2) found.options = "Votimi kërkon së paku dy alternativa.";
    else if (new Set(normalized).size !== normalized.length)
      found.options = "Dy alternativa kanë të njëjtin tekst. Ndrysho njërën prej tyre.";
    else if (normalized.includes(normalizeOption(ABSTAIN)))
      found.options = "Mos e shto «Abstenoj»: sistemi e shton vetë si alternativë të veçantë.";
    if (audience === "center" && !chosenCenter) found.centerId = "Zgjidh Qendrën për të cilën hapet votimi.";
    return found;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setFailure("");
    const found = validate();
    if (Object.values(found).some(Boolean)) {
      show(found);
      return;
    }
    setProblems({});
    setConfirming(true);
  }

  async function create() {
    const question = title.trim();
    const result = await adminWrite<{ eligibilityCount?: number; existing?: boolean }>(
      {
        action: "create_poll",
        adminRole: actorRole,
        title: question,
        options: [...options.map((option) => option.trim()), ABSTAIN],
        ballotType,
        audience,
        ...(audience === "center" && chosenCenter ? { centerId: chosenCenter } : {}),
        resultVisibility,
        durationDays: Number(durationDays),
      },
      "Votimi nuk u hap. Provo përsëri.",
    );
    if (!result.ok) {
      const field = result.field as Field | undefined;
      if (field && FIELD_ORDER.includes(field)) {
        // The rule concerns a field of the form: show it there, where it can be changed.
        show({ [field]: result.error });
        return null;
      }
      setFailure(result.error);
      return result;
    }
    setTitle("");
    setOptions(["", ""]);
    onCreated(
      `Votimi «${question}» u hap për ${formatNumber(result.data.eligibilityCount ?? 0)} anëtarë me të drejtë vote.`,
    );
    return null;
  }

  const listed = FIELD_ORDER.filter((field) => problems[field]).map((field) => ({
    fieldId: field === "options" ? undefined : fieldId(field),
    message: problems[field],
  }));
  const durations = ["3", "7", "14"];
  return (
    <section className="admin-panel poll-builder-panel">
      <SectionHead
        title="Votim i ri"
        icon="plus"
        note="Rregullat vendosen para hapjes dhe nuk ndryshojnë më."
      />
      <form className="admin-form" onSubmit={submit} noValidate>
        <FormErrorSummary
          title="Votimi nuk u hap."
          problems={failure ? [{ message: failure }] : listed}
          summaryRef={summary}
        />
        <FormField
          label="Pyetja e ballotës"
          required
          id={fieldId("title")}
          error={problems.title}
          className="wide"
        >
          {(control) => (
            <input
              {...control}
              value={title}
              maxLength={180}
              autoComplete="off"
              placeholder="P.sh. Cilin prioritet të trajtojmë në konsultimin e radhës?"
              onChange={(event) => {
                setTitle(event.target.value);
                clear("title");
              }}
            />
          )}
        </FormField>
        <fieldset
          className="wide poll-option-fields"
          data-option-list={prefix}
          aria-describedby={problems.options ? `${prefix}-options-error` : `${prefix}-options-hint`}
        >
          <legend>
            Alternativat
            <span className="form-field-required" aria-hidden="true">
              *
            </span>
          </legend>
          {options.map((option, position) => (
            <div key={position} className="poll-option-row">
              <input
                aria-label={`Alternativa ${option.trim() ? `«${option.trim()}»` : "e re"}`}
                aria-invalid={problems.options && !option.trim() ? true : undefined}
                value={option}
                maxLength={120}
                placeholder="Shkruaj alternativën"
                onChange={(event) => {
                  const value = event.target.value;
                  setOptions((current) => current.map((item, at) => (at === position ? value : item)));
                  clear("options");
                }}
              />
              {options.length > 2 && (
                <button
                  type="button"
                  className="admin-button quiet"
                  onClick={() => setOptions((current) => current.filter((_, at) => at !== position))}
                >
                  Hiq<span className="sr-only"> alternativën {option.trim()}</span>
                </button>
              )}
            </div>
          ))}
          <div className="poll-option-foot">
            <button
              type="button"
              className="admin-button"
              disabled={options.length >= MAXIMUM_OPTIONS}
              onClick={() => setOptions((current) => [...current, ""])}
            >
              <ShellIcon name="plus" size={16} />
              Shto alternativë
            </button>
            <p id={`${prefix}-options-hint`} className="form-field-hint">
              «{ABSTAIN}» shtohet vetë si alternativë e veçantë. Deri në {MAXIMUM_OPTIONS} alternativa të
              tjera.
            </p>
          </div>
          {problems.options && (
            <p className="form-field-error" id={`${prefix}-options-error`}>
              {problems.options}
            </p>
          )}
        </fieldset>
        <FormField label="Audienca" required id={fieldId("audience")} error={problems.audience}>
          {(control) => (
            <select
              {...control}
              value={audience}
              onChange={(event) => {
                setAudience(event.target.value);
                clear("audience");
                clear("centerId");
                clear("ballotType");
              }}
            >
              <option value="center">
                {centers.length > 1 ? "Anëtarët aktivë të një Qendre" : "Anëtarët aktivë të Qendrës së rolit"}
              </option>
              {(national || !access) && (
                <option value="all_active">Të gjithë anëtarët aktivë, nivel kombëtar</option>
              )}
            </select>
          )}
        </FormField>
        {audience === "center" &&
          (centers.length > 1 ? (
            <FormField label="Qendra" required id={fieldId("centerId")} error={problems.centerId}>
              {(control) => (
                <select
                  {...control}
                  value={centerId}
                  onChange={(event) => {
                    setCenterId(event.target.value);
                    clear("centerId");
                    clear("ballotType");
                  }}
                >
                  <option value="">Zgjidh Qendrën</option>
                  {centers.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name} · {formatNumber(Number(unit.member_count) || 0)} anëtarë aktivë
                    </option>
                  ))}
                </select>
              )}
            </FormField>
          ) : (
            <div className="form-field">
              <span className="form-field-label">Qendra</span>
              <p className="poll-fixed-center" id={fieldId("centerId")}>
                {centers[0]
                  ? unitName(centers[0].id, centers[0].name)
                  : "Asnjë Qendër e caktuar për këtë rol"}
              </p>
              {problems.centerId && <p className="form-field-error">{problems.centerId}</p>}
            </div>
          ))}
        <FormField
          label="Lloji i ballotës"
          required
          id={fieldId("ballotType")}
          error={problems.ballotType}
          hint={
            ballotType === "secret"
              ? `Zgjedhja ndahet nga votuesi. Kërkon së paku ${SECRET_BALLOT_MINIMUM_ELECTORATE} anëtarë me të drejtë vote.`
              : "Vota ruan lidhjen me votuesin; përdore vetëm kur rregullorja e kërkon."
          }
        >
          {(control) => (
            <select
              {...control}
              value={ballotType}
              onChange={(event) => {
                setBallotType(event.target.value);
                clear("ballotType");
              }}
            >
              <option value="secret">Sekrete</option>
              <option value="identified">E identifikuar</option>
            </select>
          )}
        </FormField>
        <FormField
          label="Rezultatet"
          required
          id={fieldId("resultVisibility")}
          error={problems.resultVisibility}
          hint={
            resultVisibility === "after_audit"
              ? "Pas mbylljes, një auditor tjetër i liron rezultatet."
              : afterAudit
                ? "Anëtarët i shohin rezultatet sapo votimi mbyllet."
                : "Anëtarët i shohin rezultatet sapo votimi mbyllet. Lirimi pas auditit kërkon një auditor tjetër, që këtu nuk ekziston."
          }
        >
          {(control) => (
            <select
              {...control}
              value={resultVisibility}
              onChange={(event) => setResultVisibility(event.target.value)}
            >
              <option value="after_close">Pas mbylljes</option>
              {afterAudit && <option value="after_audit">Pas miratimit të auditit</option>}
            </select>
          )}
        </FormField>
        <FormField label="Kohëzgjatja" required id={fieldId("durationDays")} error={problems.durationDays}>
          {(control) => (
            <select
              {...control}
              value={durationDays}
              onChange={(event) => setDurationDays(event.target.value)}
            >
              {durations.map((days) => (
                <option key={days} value={days}>
                  {days} ditë
                </option>
              ))}
            </select>
          )}
        </FormField>
        <div className="admin-form-actions">
          <p className="compose-reach">
            {voterCount !== undefined ? (
              <>
                <strong>{voterCountText(voterCount)} sipas gjendjes tani.</strong> Votojnë vetëm anëtarët me
                llogari aktive në portal
                {audienceSize !== undefined
                  ? `; regjistri ka ${formatNumber(Number(audienceSize) || 0)} anëtarë aktivë në këtë audiencë, por kush nuk ka llogari nuk voton`
                  : ""}
                . Lista përfundimtare ngrihet në çastin e hapjes.
              </>
            ) : (
              "Lista e votuesve ngrihet në çastin e hapjes: anëtarët me llogari aktive në portal. Pas hapjes nuk ndryshon më."
            )}
          </p>
          <button type="submit" className="admin-button primary">
            <ShellIcon name="send" size={16} />
            Hap votimin
          </button>
        </div>
      </form>
      {confirming && (
        <ConfirmDialog
          title="Hap votimin"
          subtitle={title.trim()}
          confirmLabel="Hap votimin tani"
          busyLabel="Duke hapur…"
          onClose={() => setConfirming(false)}
          onConfirm={create}
        >
          <RecordFacts
            facts={[
              [
                "Audienca",
                audience === "all_active"
                  ? "Të gjithë anëtarët aktivë, nivel kombëtar"
                  : `Anëtarët aktivë · ${chosenCenterRow?.name ?? unitName(chosenCenter, "Qendra e rolit")}`,
              ],
              ...(voterCount !== undefined
                ? ([["Votues tani", `${voterCountText(voterCount)}, me llogari aktive në portal`]] as Array<
                    [string, string]
                  >)
                : []),
              ["Ballota", ballotLabel(ballotType)],
              ["Rezultatet", resultRuleLabel(resultVisibility)],
              ["Kohëzgjatja", `${durationDays} ditë`],
              ["Alternativat", [...options.map((option) => option.trim()), ABSTAIN].join(" · ")],
            ]}
          />
          <p className="muted">
            Pas hapjes rregullat, teksti dhe lista e votuesve nuk ndryshojnë. Votimi mbyllet vetë në fund të
            afatit, ose më herët nga Koordinimi me një arsye që ruhet në audit.
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
