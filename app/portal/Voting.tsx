"use client";

import { useEffect, useRef, useState } from "react";
import { formatDateTime, formatNumber } from "@/lib/format";
import { errorText, plural, postDemo, PortalError, PollRecord, VotingData } from "./portal-data";
import { Chip, Failure, Loading, Note } from "./ui";

function pollState(poll: PollRecord) {
  if (poll.has_voted) return { label: "Ke votuar", tone: "success" as const };
  if (poll.status === "open") return { label: "I hapur", tone: "accent" as const };
  return { label: "I mbyllur", tone: "neutral" as const };
}

/** The poll a member most likely came for: one still waiting for their vote. */
function preferredPoll(polls: PollRecord[]) {
  return (
    polls.find((item) => item.status === "open" && !item.has_voted) ??
    polls.find((item) => item.status === "open") ??
    polls[0]
  );
}

export function Voting({
  data,
  error,
  onReload,
  onVoted,
}: {
  /** Null until the first answer has arrived. */
  data: VotingData | null;
  error: PortalError | null;
  onReload: () => Promise<unknown>;
  /** The vote is stored; the portal refreshes its counts. */
  onVoted: (pollId: string, receipt: string | null) => Promise<unknown>;
}) {
  const [chosenPollId, setChosenPollId] = useState("");
  const [selected, setSelected] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [problem, setProblem] = useState("");
  const [justVoted, setJustVoted] = useState("");
  const casting = useRef(false);
  const outcome = useRef<HTMLDivElement>(null);
  const confirmHeading = useRef<HTMLHeadingElement>(null);

  const polls = data?.polls ?? [];
  const poll = polls.find((item) => item.id === chosenPollId) ?? preferredPoll(polls);
  const pollId = poll?.id ?? "";
  const voted = Boolean(poll?.has_voted);

  // After a vote is stored the confirmation takes focus, so it is read out
  // and the keyboard continues from there.
  useEffect(() => {
    if (voted && justVoted && justVoted === pollId) outcome.current?.focus();
  }, [justVoted, pollId, voted]);
  useEffect(() => {
    if (confirming) confirmHeading.current?.focus();
  }, [confirming]);

  async function retry() {
    setRetrying(true);
    try {
      await onReload();
    } catch {
      // The failure stays on screen with its retry.
    } finally {
      setRetrying(false);
    }
  }

  if (!data && error)
    return (
      <Failure
        title="Votimet nuk u ngarkuan."
        message={error.message}
        onRetry={() => void retry()}
        retrying={retrying}
        signedOut={error.signedOut}
      />
    );
  if (!data) return <Loading label="Duke ngarkuar votimet e tua…" />;
  if (!poll)
    return (
      <div className="empty-state">
        <strong>Nuk ka asnjë votim të hapur për ty.</strong>
        <p>
          Kur Qendra jote ose niveli kombëtar hap një konsultim ku ke të drejtë vote, ai shfaqet këtu dhe merr
          njoftim në portal.
        </p>
      </div>
    );

  const options = data.pollOptions.filter((item) => item.poll_id === poll.id);
  const open = poll.status === "open";
  const secret = poll.ballot_type === "secret";
  const state = pollState(poll);
  const selectedOption = options.find((item) => item.id === selected);
  const counts = options.map((option) => ({
    option,
    count: Number(
      data.pollVotes.find((vote) => vote.poll_id === poll.id && vote.option_id === option.id)?.vote_count ??
        0,
    ),
  }));
  const totalVotes = counts.reduce((sum, item) => sum + item.count, 0);

  function choosePoll(id: string) {
    setChosenPollId(id);
    setSelected("");
    setConfirming(false);
    setProblem("");
  }

  async function cast() {
    if (!poll || !selected || casting.current) return;
    casting.current = true;
    setBusy(true);
    setProblem("");
    try {
      const response = await postDemo({ action: "vote", pollId: poll.id, optionId: selected });
      // The portal marks the poll as voted at once and then reads the list again.
      const refreshed = onVoted(poll.id, typeof response.receipt === "string" ? response.receipt : null);
      setSelected("");
      setConfirming(false);
      setJustVoted(poll.id);
      await refreshed;
    } catch (caught) {
      setProblem(errorText(caught, "Vota nuk u regjistrua. Provo përsëri."));
      // The list may have changed meanwhile (the poll closed, the vote was
      // already stored from another device); show what the server holds now.
      void onReload().catch(() => undefined);
    } finally {
      casting.current = false;
      setBusy(false);
    }
  }

  const resultsRule = poll.results_available
    ? null
    : poll.result_visibility === "after_close"
      ? open
        ? `Rezultatet publikohen kur votimi mbyllet, më ${formatDateTime(poll.closes_at)}.`
        : "Rezultatet po përgatiten për publikim."
      : "Rezultatet publikohen pasi t’i lirojë komisioni i auditimit. Deri atëherë askush nuk i sheh në portal.";

  return (
    <div className="pt-voting">
      {polls.length > 1 && (
        <nav className="pt-poll-list" aria-label="Votimet ku ke të drejtë pjesëmarrjeje">
          {polls.map((item) => {
            const itemState = pollState(item);
            return (
              <button
                type="button"
                key={item.id}
                className={item.id === poll.id ? "is-current" : ""}
                aria-current={item.id === poll.id ? "true" : undefined}
                disabled={busy}
                onClick={() => choosePoll(item.id)}
              >
                <strong>{item.title}</strong>
                <span>
                  <Chip tone={itemState.tone}>{itemState.label}</Chip>
                  <small>
                    {item.status === "open" ? "Mbyllet" : "U mbyll"} më {formatDateTime(item.closes_at)}
                  </small>
                </span>
              </button>
            );
          })}
        </nav>
      )}
      <div className="pt-voting-layout">
        <section className="pt-card pt-ballot" aria-labelledby="pt-ballot-title">
          <header className="pt-ballot-head">
            <div className="pt-chip-row">
              <Chip tone={state.tone}>{state.label}</Chip>
              <Chip>{secret ? "Votë e fshehtë" : "Votë me emër"}</Chip>
            </div>
            <small>
              {open ? "Mbyllet" : "U mbyll"} më {formatDateTime(poll.closes_at)}
            </small>
          </header>
          <h2 id="pt-ballot-title">{poll.title}</h2>
          {poll.description && <p className="pt-ballot-lead">{poll.description}</p>}

          {voted ? (
            <div className="pt-ballot-done" ref={outcome} tabIndex={-1}>
              <span aria-hidden="true">✓</span>
              <div>
                <h3>Vota jote është regjistruar.</h3>
                <p>
                  {secret
                    ? "Kodi më poshtë vërteton vetëm që ke marrë pjesë. Ai nuk tregon cilën alternativë zgjodhe dhe nuk lidhet me të."
                    : "Kodi më poshtë vërteton pjesëmarrjen tënde në këtë votim."}{" "}
                  Vota nuk mund të ndryshohet ose të jepet përsëri.
                </p>
                <dl>
                  <dt>Kodi i pjesëmarrjes</dt>
                  <dd>{poll.receipt || "I ruajtur në llogarinë tënde"}</dd>
                </dl>
              </div>
            </div>
          ) : !open ? (
            <Note quiet>
              <strong>Ky votim është mbyllur pa votën tënde.</strong>
              <p>Pas mbylljes nuk pranohen më vota.</p>
            </Note>
          ) : confirming && selectedOption ? (
            <div className="pt-ballot-confirm">
              <h3 ref={confirmHeading} tabIndex={-1}>
                Konfirmo votën
              </h3>
              <dl>
                <dt>Zgjedhja jote</dt>
                <dd>{selectedOption.label}</dd>
              </dl>
              <p>Pas dorëzimit vota nuk mund të ndryshohet ose të tërhiqet.</p>
              {problem && <Note tone="error">{problem}</Note>}
              <div className="pt-actions">
                <button className="pt-btn" type="button" disabled={busy} onClick={() => setConfirming(false)}>
                  Ndrysho zgjedhjen
                </button>
                <button className="button" type="button" disabled={busy} onClick={() => void cast()}>
                  {busy ? "Duke regjistruar…" : "Dorëzo votën"}
                </button>
              </div>
            </div>
          ) : (
            <form
              className="pt-ballot-form"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                if (!selected) {
                  setProblem("Zgjidh një alternativë për të vazhduar.");
                  return;
                }
                setProblem("");
                setConfirming(true);
              }}
            >
              <fieldset aria-describedby={problem ? "pt-ballot-problem" : undefined}>
                <legend>Zgjidh një alternativë</legend>
                {options.map((option) => (
                  <label className="pt-option" key={option.id}>
                    <input
                      type="radio"
                      name={`poll-option-${poll.id}`}
                      checked={selected === option.id}
                      onChange={() => {
                        setSelected(option.id);
                        setProblem("");
                      }}
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </fieldset>
              {problem && (
                <Note tone="error" id="pt-ballot-problem">
                  {problem}
                </Note>
              )}
              <button className="button" type="submit">
                Vazhdo te konfirmimi
              </button>
            </form>
          )}

          {poll.results_available ? (
            <section className="pt-results" aria-labelledby="pt-results-title">
              <h3 id="pt-results-title">Rezultatet</h3>
              {poll.results_withheld ? (
                <p>
                  U hodhën {formatNumber(poll.ballots_cast ?? 0)}{" "}
                  {plural(poll.ballots_cast ?? 0, "votë", "vota")}. Numërimi sipas alternativave nuk
                  publikohet, sepse me kaq pak vota do të tregonte si votoi secili.
                </p>
              ) : totalVotes === 0 ? (
                <p>Votimi u mbyll pa asnjë votë të regjistruar.</p>
              ) : (
                <>
                  <ul>
                    {counts.map(({ option, count }) => {
                      const share = Math.round((count / totalVotes) * 100);
                      return (
                        <li key={option.id}>
                          <div>
                            <span>{option.label}</span>
                            <b>
                              {formatNumber(count)} {plural(count, "votë", "vota")} · {share}%
                            </b>
                          </div>
                          <i aria-hidden="true">
                            <span style={{ width: `${share}%` }} />
                          </i>
                        </li>
                      );
                    })}
                  </ul>
                  <p>
                    Gjithsej {formatNumber(totalVotes)} {plural(totalVotes, "votë", "vota")}. Shfaqen vetëm
                    numrat e përbashkët, kurrë kush si votoi.
                  </p>
                </>
              )}
            </section>
          ) : (
            resultsRule && <p className="pt-results-rule">{resultsRule}</p>
          )}
        </section>

        <aside className="pt-ballot-trust" aria-labelledby="pt-trust-title">
          <span className="pt-eyebrow">Si mbrohet vota</span>
          <h3 id="pt-trust-title">
            {secret ? "Zgjedhja jote mbetet e fshehtë." : "Kjo është votë me emër."}
          </h3>
          <ul>
            <li>
              {secret
                ? "Sistemi ruan që ke votuar, por jo cilën alternativë zgjodhe. Fletëvotimi ruhet pa emër dhe pa orën e dorëzimit."
                : "Zgjedhja jote ruhet e lidhur me llogarinë tënde dhe mund të shihet nga organizatorët e autorizuar. Nuk publikohet me emër."}
            </li>
            <li>
              Çdo anëtar me të drejtë vote jep vetëm një votë. Lista e pjesëmarrësve u mbyll kur u hap votimi.
            </li>
            <li>
              {poll.result_visibility === "after_close"
                ? "Rezultatet shfaqen vetëm si numra të përbashkët, pasi të mbyllet votimi."
                : "Rezultatet shfaqen vetëm si numra të përbashkët, pasi t’i lirojë komisioni i auditimit."}
            </li>
          </ul>
          <small>Konsultim në mjedis testimi. Nuk është zgjedhje statutore.</small>
        </aside>
      </div>
    </div>
  );
}
