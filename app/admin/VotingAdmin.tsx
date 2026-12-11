"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type AdminRole = "coordinator" | "finance" | "privacy" | "auditor";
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
};
type PollOption = { id: string; poll_id: string; label: string; position: number };
type PollVote = { poll_id: string; option_id: string; vote_count: number };

type AudienceRule = {
  audience?: "center" | "all_active";
  centerId?: string | null;
};

function readAudienceRule(value: string): AudienceRule {
  try {
    const parsed = JSON.parse(value) as AudienceRule;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function centerName(centerId?: string | null) {
  if (!centerId) return "qendrës së caktuar";
  const label = centerId.replace(/^center-/, "").replaceAll("-", " ");
  return label.charAt(0).toLocaleUpperCase("sq-AL") + label.slice(1);
}

function audienceLabel(rule: AudienceRule) {
  if (rule.audience === "all_active") return "Të gjithë anëtarët aktivë · nivel kombëtar";
  if (rule.audience === "center") return `Anëtarët aktivë · ${centerName(rule.centerId)}`;
  return "Audiencë e përcaktuar në sistem";
}

function normalizeOption(value: string) {
  return value.trim().normalize("NFKC").toLocaleLowerCase("sq-AL");
}

export function VotingAdmin({
  actorRole,
  onDone,
}: {
  actorRole: AdminRole;
  onDone: (message: string, type?: "success" | "error") => void;
}) {
  const [polls, setPolls] = useState<AdminPoll[]>([]);
  const [pollOptions, setPollOptions] = useState<PollOption[]>([]);
  const [pollVotes, setPollVotes] = useState<PollVote[]>([]);
  const [question, setQuestion] = useState("Cilin prioritet duhet ta trajtojmë në konsultimin e radhës?");
  const [options, setOptions] = useState([
    "Qasshmëria në ngjarje",
    "Konsultimet digjitale",
    "Aktivitetet e qendrave lokale",
  ]);
  const [ballotType, setBallotType] = useState("secret");
  const [audience, setAudience] = useState("center");
  const [resultVisibility, setResultVisibility] = useState("after_close");
  const [durationDays, setDurationDays] = useState(7);
  const [managed, setManaged] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadedRole, setLoadedRole] = useState<AdminRole | null>(null);
  const activeRoleRef = useRef(actorRole);
  const requestRef = useRef<{ id: number; controller: AbortController } | null>(null);
  const requestSequenceRef = useRef(0);

  const load = useCallback(async () => {
    const roleAtRequest = actorRole;
    if (activeRoleRef.current !== roleAtRequest) return;
    requestRef.current?.controller.abort();
    const controller = new AbortController();
    const requestId = ++requestSequenceRef.current;
    requestRef.current = { id: requestId, controller };
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch(
        `/api/demo?scope=voting&view=admin&adminRole=${encodeURIComponent(roleAtRequest)}`,
        { signal: controller.signal },
      );
      const data = (await response.json().catch(() => ({}))) as {
        polls?: AdminPoll[];
        pollOptions?: PollOption[];
        pollVotes?: PollVote[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "Votimet nuk u ngarkuan.");
      if (
        controller.signal.aborted ||
        requestId !== requestSequenceRef.current ||
        activeRoleRef.current !== roleAtRequest
      )
        return;
      setPolls(data.polls ?? []);
      setPollOptions(data.pollOptions ?? []);
      setPollVotes(data.pollVotes ?? []);
      setLoadedRole(roleAtRequest);
    } catch (error) {
      if (
        controller.signal.aborted ||
        requestId !== requestSequenceRef.current ||
        activeRoleRef.current !== roleAtRequest
      )
        return;
      setLoadError(error instanceof Error ? error.message : "Votimet nuk u ngarkuan.");
    } finally {
      if (
        !controller.signal.aborted &&
        requestId === requestSequenceRef.current &&
        activeRoleRef.current === roleAtRequest
      )
        setLoading(false);
    }
  }, [actorRole]);

  useEffect(() => {
    activeRoleRef.current = actorRole;
    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(timer);
      requestRef.current?.controller.abort();
    };
  }, [actorRole, load]);

  const trimmedQuestion = question.trim();
  const trimmedOptions = options.map((option) => option.trim());
  const normalizedOptions = trimmedOptions.map(normalizeOption);
  const pollValidationError = !trimmedQuestion
    ? "Shkruaj pyetjen e votimit."
    : trimmedOptions.some((option) => !option)
      ? "Secila alternativë duhet të ketë tekst."
      : new Set(normalizedOptions).size !== normalizedOptions.length
        ? "Alternativat duhet të jenë të ndryshme nga njëra-tjetra."
        : normalizedOptions.includes(normalizeOption("Abstenoj"))
          ? "Mos shto “Abstenoj” si alternativë; sistemi e shton automatikisht."
          : "";

  async function create() {
    if (pollValidationError) {
      onDone(pollValidationError, "error");
      return;
    }
    setBusyAction("create");
    try {
      const response = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_poll",
          adminRole: actorRole,
          title: trimmedQuestion,
          options: [...trimmedOptions, "Abstenoj"],
          ballotType,
          audience,
          resultVisibility,
          durationDays,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Votimi nuk u krijua.");
      await load();
      onDone("Votimi QA u hap me rregullat e audiencës të ruajtura dhe veprimin të audituar.");
    } catch (error) {
      onDone(error instanceof Error ? error.message : "Votimi nuk u krijua.", "error");
    } finally {
      setBusyAction("");
    }
  }

  async function release(pollId: string) {
    setBusyAction(`release:${pollId}`);
    try {
      const response = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "release_poll_results", adminRole: actorRole, pollId }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Rezultatet nuk u liruan.");
      await load();
      onDone("Rezultatet u liruan pas miratimit të auditorit.");
    } catch (error) {
      onDone(error instanceof Error ? error.message : "Rezultatet nuk u liruan.", "error");
    } finally {
      setBusyAction("");
    }
  }

  const canCreate = actorRole === "coordinator";
  const roleDataReady = loadedRole === actorRole;
  return (
    <div className={`voting-admin${canCreate ? "" : " voting-readonly"}`}>
      {canCreate ? (
        <section className="poll-builder">
          <div className="poll-builder-heading">
            <span>VOTIM I RI · QA</span>
            <h2>Pyetje e qartë. Rregulla para hapjes.</h2>
            <p>
              Koordinatori hap votimin. Auditori mund të lirojë vetëm rezultatet që kërkojnë kontroll të dytë.
            </p>
          </div>
          <label>
            Pyetja e ballotës
            <input
              value={question}
              maxLength={180}
              disabled={!canCreate}
              onChange={(event) => setQuestion(event.target.value)}
            />
          </label>
          <div className="poll-options-editor">
            <span>ALTERNATIVAT</span>
            {options.map((option, index) => (
              <label key={index}>
                <input
                  aria-label="Alternativë"
                  placeholder="Shkruaj alternativën"
                  value={option}
                  maxLength={120}
                  disabled={!canCreate}
                  onChange={(event) =>
                    setOptions((current) =>
                      current.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)),
                    )
                  }
                />
              </label>
            ))}
            <small>“Abstenoj” shtohet automatikisht si alternativë e veçantë.</small>
          </div>
          <div className="poll-rules">
            <label>
              Lloji i ballotës
              <select
                value={ballotType}
                disabled={!canCreate}
                onChange={(event) => setBallotType(event.target.value)}
              >
                <option value="secret">Sekrete</option>
                <option value="identified">E identifikuar</option>
              </select>
            </label>
            <label>
              Audienca
              <select
                value={audience}
                disabled={!canCreate}
                onChange={(event) => setAudience(event.target.value)}
              >
                <option value="center">Anëtarë aktivë · qendra e rolit</option>
                <option value="all_active">Anëtarë aktivë · nivel kombëtar</option>
              </select>
            </label>
            <label>
              Rezultatet
              <select
                value={resultVisibility}
                disabled={!canCreate}
                onChange={(event) => setResultVisibility(event.target.value)}
              >
                <option value="after_close">Vetëm pas mbylljes</option>
                <option value="after_audit">Pas miratimit të auditit</option>
              </select>
            </label>
            <label>
              Kohëzgjatja
              <select
                value={durationDays}
                disabled={!canCreate}
                onChange={(event) => setDurationDays(Number(event.target.value))}
              >
                <option value={7}>7 ditë</option>
                <option value={3}>3 ditë</option>
                <option value={14}>14 ditë</option>
              </select>
            </label>
          </div>
          <div className="poll-approval">
            <p>
              <span>✓</span>
              {audience === "center"
                ? "Audienca kufizohet te qendra e caktuar për rolin koordinues."
                : "Audienca përfshin anëtarët aktivë në nivel kombëtar."}
            </p>
            <p>
              <span>✓</span>
              {ballotType === "secret"
                ? "Zgjedhja ndahet nga identiteti i votuesit."
                : "Ballota e identifikuar ruan lidhjen me votuesin."}
            </p>
            <p>
              <span>✓</span>
              {resultVisibility === "after_audit"
                ? "Rezultatet kërkojnë auditor tjetër pas mbylljes."
                : "Rezultatet bëhen të disponueshme vetëm pas mbylljes."}
            </p>
            <p>
              <span>✓</span>Audienca ngrihet si snapshot në çastin e hapjes.
            </p>
          </div>
          {canCreate && pollValidationError && (
            <p className="submodule-state error" role="alert">
              {pollValidationError}
            </p>
          )}
          <button
            className="button"
            type="button"
            disabled={Boolean(busyAction) || !canCreate || Boolean(pollValidationError)}
            onClick={create}
          >
            {canCreate ? (busyAction === "create" ? "Duke hapur…" : "Hap votimin QA →") : "Vetëm lexim"}
          </button>
        </section>
      ) : (
        <section className="poll-builder">
          <h2>Kontrolli i votimeve</h2>
          <p>
            Roli Auditor nuk krijon ose ndryshon votime. Kontrollo rregullat dhe rezultatet; miratimi kërkon
            një krijues tjetër.
          </p>
        </section>
      )}
      <aside className="poll-list" aria-busy={loading}>
        <span>VOTIMET</span>
        {loading ? (
          <div className="submodule-state" aria-live="polite">
            Duke ngarkuar votimet…
          </div>
        ) : loadError ? (
          <div className="submodule-state error" role="alert">
            <strong>{loadError}</strong>
            <button type="button" onClick={() => void load()}>
              Provo përsëri
            </button>
          </div>
        ) : !roleDataReady ? (
          <div className="submodule-state">Duke përgatitur pamjen e rolit…</div>
        ) : polls.length === 0 ? (
          <p>Nuk ka votime në audiencën e këtij roli.</p>
        ) : (
          polls.map((poll) => {
            const rule = readAudienceRule(poll.audience_rule_json);
            const closed = poll.status === "closed";
            const released = Boolean(poll.results_released_at);
            const requiresAudit = poll.result_visibility === "after_audit";
            const countsVisible = closed && (actorRole === "auditor" || !requiresAudit || released);
            const canRelease =
              actorRole === "auditor" &&
              closed &&
              requiresAudit &&
              !released &&
              poll.created_by_current_user !== 1;
            const releaseBusy = busyAction === `release:${poll.id}`;
            const resultState =
              poll.status === "draft"
                ? "Draft: votimi nuk është hapur dhe nuk ka rezultate."
                : !closed
                  ? "Numërimi mbetet i fshehur derisa votimi të mbyllet."
                  : requiresAudit && !released
                    ? actorRole === "auditor"
                      ? "Numërimi është i disponueshëm për kontroll; rezultatet ende nuk u janë liruar anëtarëve."
                      : "Rezultatet janë në pritje të miratimit nga auditori."
                    : requiresAudit
                      ? "Rezultatet janë liruar pas auditimit."
                      : "Rezultatet janë të disponueshme pas mbylljes.";
            return (
              <article key={poll.id}>
                <div>
                  <i className={poll.status === "open" ? "open" : ""} />
                  <strong>
                    {poll.status === "open" ? "HAPUR" : poll.status === "draft" ? "DRAFT" : "MBYLLUR"}
                  </strong>
                </div>
                <h3>{poll.title}</h3>
                <dl>
                  <div>
                    <dt>Audienca</dt>
                    <dd>{audienceLabel(rule)}</dd>
                  </div>
                  <div>
                    <dt>Ballota</dt>
                    <dd>{poll.ballot_type === "secret" ? "Sekrete" : "E identifikuar"}</dd>
                  </div>
                  <div>
                    <dt>Rezultatet</dt>
                    <dd>
                      {requiresAudit
                        ? released
                          ? "Të liruara pas auditit"
                          : "Kërkojnë audit"
                        : "Pas mbylljes"}
                    </dd>
                  </div>
                  <div>
                    <dt>Mbyllet</dt>
                    <dd>
                      {new Date(poll.closes_at).toLocaleString("sq-AL", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </dd>
                  </div>
                </dl>
                <button
                  type="button"
                  aria-expanded={managed === poll.id}
                  onClick={() => setManaged((current) => (current === poll.id ? "" : poll.id))}
                >
                  {managed === poll.id ? "Mbyll detajet ↑" : "Shiko rregullat dhe rezultatet →"}
                </button>
                {canRelease && (
                  <button type="button" disabled={Boolean(busyAction)} onClick={() => release(poll.id)}>
                    {releaseBusy ? "Duke liruar…" : "Liro rezultatet →"}
                  </button>
                )}
                {actorRole === "auditor" &&
                  closed &&
                  requiresAudit &&
                  !released &&
                  poll.created_by_current_user === 1 && (
                    <p className="submodule-state">
                      Kërkohet një auditor tjetër: krijuesi nuk mund t’i lirojë rezultatet e veta.
                    </p>
                  )}
                {managed === poll.id && (
                  <div className="poll-result-detail">
                    <p>
                      <strong>Audienca:</strong> {audienceLabel(rule)}. Snapshot-i i kualifikimit nuk ndryshon
                      pas hapjes.
                    </p>
                    <p>
                      <strong>Rregulli:</strong>{" "}
                      {poll.ballot_type === "secret" ? "Ballotë sekrete" : "Ballotë e identifikuar"};{" "}
                      {requiresAudit ? "publikim vetëm pas auditimit" : "publikim pas mbylljes"}.
                    </p>
                    {pollOptions
                      .filter((option) => option.poll_id === poll.id)
                      .map((option) => {
                        const count = pollVotes.find(
                          (vote) => vote.poll_id === poll.id && vote.option_id === option.id,
                        )?.vote_count;
                        return (
                          <div key={option.id}>
                            <span>{option.label}</span>
                            <strong>
                              {countsVisible ? Number(count ?? 0).toLocaleString("sq-AL") : "—"}
                            </strong>
                          </div>
                        );
                      })}
                    <small aria-live="polite">{resultState}</small>
                  </div>
                )}
              </article>
            );
          })
        )}
        <div className="poll-integrity">
          <strong>Integriteti i votimit</strong>
          <p>Pjesëmarrja dhe fatura e anëtarit nuk ndajnë identifikues me alternativën e ballotës sekrete.</p>
        </div>
      </aside>
    </div>
  );
}
