"use client";

import { useEffect, useRef, useState } from "react";
import { formatDateTime, formatNumber, formatTime, relativeDay } from "@/lib/format";
import { CopyReference } from "../apliko/CopyReference";
import { Art } from "../components/Art";
import { ShellIcon, type ShellIconName } from "../components/ShellIcon";
import { errorText, plural, postDemo, PortalError, PollRecord, Tone, VotingData } from "./portal-data";
import { markPollSeen } from "./seenPolls";
import { Chip, EmptyState, Failure, Loading, Note, ProblemNote, useNow } from "./ui";

/**
 * Said in the empty state because a new poll sends every voter on its list a
 * notice in the portal (the "Votim i ri" notice written by create_poll).
 */
const NEW_POLL_NOTICE = " dhe merr njoftim në portal";

/**
 * A poll takes votes until its closing time, also while the page stays open.
 * Without a time, the poll is taken as the server read it.
 */
const isOpen = (poll: PollRecord, now: number | null) =>
  poll.status === "open" && (now === null || poll.closes_at > now);

/**
 * When a poll closes, in words: "Mbyllet sot në orën 18:30", "Mbyllet nesër në orën 18:30",
 * "Mbyllet pas 3 ditësh, më 23 dhjetor 2026, 18:30", or for a closed poll
 * "U mbyll më 23 dhjetor 2026, 18:30".
 */
export function closingText(closesAt: number, now: number, closed = closesAt <= now) {
  if (closed) return `U mbyll më ${formatDateTime(closesAt)}`;
  const day = relativeDay(closesAt, now);
  if (day === "sot" || day === "nesër") return `Mbyllet ${day} në orën ${formatTime(closesAt)}`;
  return day ? `Mbyllet ${day}, më ${formatDateTime(closesAt)}` : `Mbyllet më ${formatDateTime(closesAt)}`;
}

type PollGroups = { waiting: PollRecord[]; voted: PollRecord[]; closed: PollRecord[] };

/**
 * The polls in the order a member works through them: those waiting for their
 * vote, those voted while still open, then the closed ones. Among open polls
 * the one that closes first comes first, as on the home; among closed polls
 * the latest to close comes first.
 */
function groupPolls(polls: PollRecord[], now: number | null): PollGroups {
  const soonest = (a: PollRecord, b: PollRecord) => a.closes_at - b.closes_at;
  const open = polls.filter((poll) => isOpen(poll, now));
  return {
    waiting: open.filter((poll) => !poll.has_voted).sort(soonest),
    voted: open.filter((poll) => poll.has_voted).sort(soonest),
    closed: polls.filter((poll) => !isOpen(poll, now)).sort((a, b) => b.closes_at - a.closes_at),
  };
}

/**
 * The poll a member most likely came for: the first one waiting for their
 * vote, the one the home lists first. It follows the list as the server read
 * it, so a ballot that closes on screen stays there with its closed note
 * instead of giving way to the next one.
 */
function preferredPoll(polls: PollRecord[]): PollRecord | undefined {
  const { waiting, voted, closed } = groupPolls(polls, null);
  return waiting[0] ?? voted[0] ?? closed[0];
}

/** The drawing in front of a poll in the list: a ballot that waits, a vote given, results to read, or closed. */
function pollIcon(poll: PollRecord, open: boolean): ShellIconName {
  if (poll.results_available) return "chart";
  if (poll.has_voted) return "check";
  return open ? "ballot" : "lock";
}

/** Where a poll stands for this member. A closed poll they voted in says both. */
function stateChips(poll: PollRecord, open: boolean) {
  const chips: { label: string; tone: Tone }[] = [];
  if (poll.has_voted) chips.push({ label: "Ke votuar", tone: "success" });
  else if (open) chips.push({ label: "I hapur", tone: "accent" });
  if (!open) chips.push({ label: "I mbyllur", tone: "neutral" });
  return chips;
}

export function Voting({
  data,
  error,
  onReload,
  onVoted,
  focus = null,
  onFocused,
  onNavigate,
  onOpenCalendar,
  accountId,
}: {
  /** Null until the first answer has arrived. */
  data: VotingData | null;
  error: PortalError | null;
  /** Reads the voting list again; a quiet read keeps the screen as it is when it fails. */
  onReload: (options?: { quiet?: boolean }) => Promise<unknown>;
  /** The vote is stored; the portal refreshes its counts. */
  onVoted: (pollId: string, receipt: string | null) => Promise<unknown>;
  /** A poll the home, a notice or a link pointed to: its ballot opens with its heading focused. */
  focus?: { id: string } | null;
  /** The pointed poll was shown, or is not in this member's list; the request is spent. */
  onFocused?: () => void;
  /** Opens another module: the home after the last vote, the events from an empty list. */
  onNavigate?: (module: string) => void;
  /** Opens the events on their month view, Kalendari; without it, the events open on their list. */
  onOpenCalendar?: () => void;
  /** The account whose seen results are noted, so the home stops pointing to them. */
  accountId?: string | null;
}) {
  const [chosenPollId, setChosenPollId] = useState("");
  const [selected, setSelected] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [problem, setProblem] = useState("");
  const [problemSignedOut, setProblemSignedOut] = useState(false);
  const [justVoted, setJustVoted] = useState("");
  // A choice the server refused because a vote already exists or the poll
  // closed meanwhile, for example from another tab. It is named on the poll
  // after the list is read again, so it never looks as if it had counted.
  const [rejected, setRejected] = useState<{ pollId: string; label: string } | null>(null);
  const [chosen, setChosen] = useState(0);
  // A link named a poll this member cannot vote in; said above the ballot.
  const [missing, setMissing] = useState(false);
  const now = useNow();
  const casting = useRef(false);
  const outcome = useRef<HTMLDivElement>(null);
  const confirmHeading = useRef<HTMLHeadingElement>(null);
  const ballotHeading = useRef<HTMLHeadingElement>(null);
  const ballotForm = useRef<HTMLFormElement>(null);
  // "Ndrysho zgjedhjen" gives way to the choices again; the choice made takes focus.
  const [backToChoice, setBackToChoice] = useState(0);

  const polls = data?.polls ?? [];
  const groups = groupPolls(polls, now);
  // A poll pointed to opens at once; the effect below then makes it the chosen one.
  const pointed = focus ? polls.find((item) => item.id === focus.id) : undefined;
  const poll = pointed ?? polls.find((item) => item.id === chosenPollId) ?? preferredPoll(polls);
  const pollId = poll?.id ?? "";
  const voted = Boolean(poll?.has_voted);
  const refusedHere = rejected?.pollId === pollId && justVoted !== pollId ? rejected : null;
  // Closed by the server, or past its closing time while the page stayed open.
  const open = poll ? isOpen(poll, now) : false;
  const closedNow = !open;
  const showMissing = missing || Boolean(data && focus && !pointed);
  const resultsShown = poll?.results_available ? pollId : "";

  // After a vote is stored, or a choice was refused, the outcome takes focus,
  // so it is read out and the keyboard continues from there.
  useEffect(() => {
    if (voted && justVoted && justVoted === pollId) outcome.current?.focus();
  }, [justVoted, pollId, voted]);
  useEffect(() => {
    if (refusedHere && (voted || closedNow)) outcome.current?.focus();
  }, [refusedHere, voted, closedNow]);
  // A poll picked from the list may start below the fold, on a phone under
  // the bottom bar: its heading comes into view and takes focus.
  useEffect(() => {
    if (!chosen) return;
    const heading = ballotHeading.current;
    if (!heading) return;
    const top = heading.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.5) heading.scrollIntoView({ block: "start" });
    heading.focus({ preventScroll: true });
  }, [chosen]);
  // The confirmation takes focus at its heading and comes into view down to its buttons, under the sentence that
  // the vote is final, when it fits between the top bar and the bottom bar; when it does not, its heading leads.
  useEffect(() => {
    if (!confirming) return;
    const heading = confirmHeading.current;
    heading?.focus({ preventScroll: true });
    heading?.closest(".pt-ballot-confirm")?.scrollIntoView({ block: "nearest" });
  }, [confirming]);
  useEffect(() => {
    if (!backToChoice) return;
    ballotForm.current?.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.focus();
  }, [backToChoice]);
  // Coming from the home, a notice or a link for one poll: once the list is
  // read, its ballot opens and its heading takes focus, after the shell has
  // focused the module heading. Spent once shown, so a later visit opens on
  // the poll that waits first.
  useEffect(() => {
    if (!focus || !data) return;
    const timer = window.setTimeout(() => {
      if (data.polls.some((item) => item.id === focus.id)) {
        setMissing(false);
        setChosenPollId(focus.id);
        setSelected("");
        setConfirming(false);
        setProblem("");
        setChosen((count) => count + 1);
      } else {
        setMissing(true);
      }
      onFocused?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [focus, data, onFocused]);
  // Results looked at here are not pointed to again from the home.
  useEffect(() => {
    if (accountId && resultsShown) markPollSeen(accountId, resultsShown);
  }, [accountId, resultsShown]);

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
        module="voting"
      />
    );
  if (!data) return <Loading label="Duke ngarkuar votimet e tua…" />;

  const missingNote = showMissing && (
    <Note tone="warning">
      <strong>Ky votim nuk është në listën tënde.</strong>
      <p>
        Lista e votuesve ngrihet në çastin kur hapet votimi. Nëse u bëre anëtar ose ndryshove Qendrën pas
        hapjes, ky votim nuk të përfshin.
      </p>
    </Note>
  );
  if (!poll)
    return (
      <div className="pt-voting">
        {missingNote}
        <EmptyState
          art="votimi"
          title="Nuk ka asnjë votim për ty tani."
          note={`Një votim i ri për ty e gjen këtu${NEW_POLL_NOTICE}. Lista e votuesve ngrihet në çastin kur hapet votimi, prandaj një votim i hapur para anëtarësimit tënd nuk të përfshin.`}
          action={
            (onOpenCalendar || onNavigate) && (
              <button
                className="pt-btn"
                type="button"
                onClick={() => (onOpenCalendar ? onOpenCalendar() : onNavigate?.("events"))}
              >
                Shiko kalendarin e takimeve
              </button>
            )
          }
        />
      </div>
    );

  const options = data.pollOptions.filter((item) => item.poll_id === poll.id);
  const secret = poll.ballot_type === "secret";
  const soon = open ? relativeDay(poll.closes_at, now) : "";
  const soonLabel = soon === "sot" ? "Mbyllet sot" : soon === "nesër" ? "Mbyllet nesër" : "";
  // The ballot that waits next, once this one is done.
  const next = groups.waiting.find((item) => item.id !== poll.id);
  // A group that would hold only the poll already on screen is left out.
  const others = (items: PollRecord[]) => items.some((item) => item.id !== poll.id);
  const listGroups = [
    { key: "waiting", title: "Presin votën tënde", items: groups.waiting },
    { key: "voted", title: "Ke votuar", items: groups.voted },
  ].filter((group) => others(group.items));
  const closedList = others(groups.closed) ? groups.closed : [];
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
    setMissing(false);
    setChosenPollId(id);
    setSelected("");
    setConfirming(false);
    setProblem("");
    setChosen((count) => count + 1);
  }

  async function cast() {
    if (!poll || !selected || casting.current) return;
    casting.current = true;
    // The ballot stays on this poll whatever the list holds after the answer.
    setChosenPollId(poll.id);
    setBusy(true);
    setProblem("");
    setProblemSignedOut(false);
    try {
      const response = await postDemo({ action: "vote", pollId: poll.id, optionId: selected });
      // The portal marks the poll as voted at once and then reads the list again.
      const refreshed = onVoted(poll.id, typeof response.receipt === "string" ? response.receipt : null);
      setSelected("");
      setConfirming(false);
      setJustVoted(poll.id);
      await refreshed;
    } catch (caught) {
      const reason = errorText(caught, "Provo përsëri.");
      const conflict = caught instanceof PortalError && caught.status === 409;
      // The ballot, the choice and the message stay on screen; the button is the retry.
      setProblem(`${conflict ? "Kjo zgjedhje nuk u regjistrua." : "Vota nuk u regjistrua."} ${reason}`);
      setProblemSignedOut(caught instanceof PortalError && caught.signedOut);
      if (conflict) setRejected({ pollId: poll.id, label: selectedOption?.label ?? "" });
      // The list may have changed meanwhile (the poll closed, the vote was
      // already stored from another device); show what the server holds now.
      // Without a connection this read fails too, and the screen stays as it is.
      void onReload({ quiet: true }).catch(() => undefined);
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

  const pollButton = (item: PollRecord) => {
    const itemOpen = isOpen(item, now);
    const current = item.id === poll.id;
    return (
      <li key={item.id}>
        <button
          type="button"
          className={current ? "is-current" : ""}
          aria-current={current ? "true" : undefined}
          disabled={busy}
          onClick={() => choosePoll(item.id)}
        >
          <span className="pt-poll-icon" aria-hidden="true">
            <ShellIcon name={pollIcon(item, itemOpen)} size={20} />
          </span>
          <strong>{item.title}</strong>
          <span>
            {stateChips(item, itemOpen).map((chip) => (
              <Chip key={chip.label} tone={chip.tone}>
                {chip.label}
              </Chip>
            ))}
            {item.results_available ? <Chip tone="success">Rezultatet janë gati</Chip> : null}
          </span>
          <small>{closingText(item.closes_at, now, !itemOpen)}</small>
        </button>
      </li>
    );
  };

  return (
    <div className="pt-voting">
      {missingNote}
      {!groups.waiting.length && !justVoted && (
        <Note quiet>
          <strong>Nuk të pret asnjë votim tani.</strong>
          <p>Më poshtë janë votimet ku ke marrë pjesë dhe rezultatet e tyre.</p>
        </Note>
      )}
      <div className="pt-voting-layout">
        <section className="pt-card pt-ballot" aria-labelledby="pt-ballot-title">
          {/* A hand choosing on a phone while the vote is open; the assembly once it is over. */}
          <Art
            name={open && !voted ? "votimi" : "kuvendi"}
            className="pt-ballot-cover"
            eager
            sizes="(max-width: 980px) 100vw, 760px"
          />
          <header className="pt-ballot-head">
            <div className="pt-chip-row">
              {stateChips(poll, open).map((chip) => (
                <Chip key={chip.label} tone={chip.tone}>
                  {chip.label}
                </Chip>
              ))}
              <Chip>{secret ? "Votë e fshehtë" : "Votë me emër"}</Chip>
              {soonLabel && <Chip tone="warning">{soonLabel}</Chip>}
            </div>
            <small>{closingText(poll.closes_at, now, !open)}</small>
          </header>
          <h2 id="pt-ballot-title" ref={ballotHeading} tabIndex={-1}>
            {poll.title}
          </h2>
          {poll.description && <p className="pt-ballot-lead">{poll.description}</p>}

          {voted ? (
            <div className="pt-ballot-done" ref={outcome} tabIndex={-1}>
              <span aria-hidden="true">✓</span>
              <div>
                <h3>{refusedHere ? "Ke votuar më parë në këtë votim." : "Vota jote është regjistruar."}</h3>
                {refusedHere && (
                  <Note tone="warning">
                    {refusedHere.label
                      ? `Zgjedhja «${refusedHere.label}» nuk u regjistrua.`
                      : "Zgjedhja e fundit nuk u regjistrua."}{" "}
                    Vota jote ishte dhënë tashmë nga një pajisje ose skedë tjetër dhe vlen ajo.
                  </Note>
                )}
                <p>
                  {secret
                    ? "Kodi më poshtë vërteton vetëm që ke marrë pjesë. Ai nuk tregon cilën alternativë zgjodhe dhe nuk lidhet me të."
                    : "Kodi më poshtë vërteton pjesëmarrjen tënde në këtë votim."}{" "}
                  Vota nuk mund të ndryshohet ose të jepet përsëri.
                </p>
                {poll.receipt ? (
                  <CopyReference
                    reference={poll.receipt}
                    label="Kodi i pjesëmarrjes"
                    noun="code"
                    hint="Ruaje nëse do të vërtetosh që ke marrë pjesë."
                  />
                ) : (
                  <dl>
                    <dt>Kodi i pjesëmarrjes</dt>
                    <dd>I ruajtur në llogarinë tënde</dd>
                  </dl>
                )}
                <div className="pt-ballot-next">
                  {next ? (
                    <>
                      <div>
                        <p>Të pret një votim tjetër: «{next.title}»</p>
                        <small>{closingText(next.closes_at, now)}</small>
                      </div>
                      <button className="button" type="button" onClick={() => choosePoll(next.id)}>
                        Vazhdo te votimi tjetër
                      </button>
                    </>
                  ) : (
                    <>
                      <p>Nuk të pret asnjë votim tjetër.</p>
                      {onNavigate && (
                        <button className="pt-btn" type="button" onClick={() => onNavigate("dashboard")}>
                          Kthehu te përmbledhja
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : !open ? (
            <div ref={outcome} tabIndex={-1} className="pt-focus-target">
              <Note quiet={!refusedHere} tone={refusedHere ? "warning" : "info"}>
                <strong>Ky votim është mbyllur pa votën tënde.</strong>
                <p>
                  {refusedHere
                    ? `${refusedHere.label ? `Zgjedhja «${refusedHere.label}»` : "Vota jote"} nuk u regjistrua, sepse votimi u mbyll para se ajo të mbërrinte.`
                    : "Pas mbylljes nuk pranohen më vota."}
                </p>
              </Note>
            </div>
          ) : confirming && selectedOption ? (
            <div className="pt-ballot-confirm">
              <h3 ref={confirmHeading} tabIndex={-1}>
                Konfirmo votën
              </h3>
              <p className="pt-ballot-question">{poll.title}</p>
              <dl>
                <dt>Zgjedhja jote</dt>
                <dd>{selectedOption.label}</dd>
              </dl>
              <p>
                {secret
                  ? "Votë e fshehtë: sistemi ruan që ke votuar, por jo cilën alternativë zgjodhe."
                  : "Votë me emër: organizatorët e autorizuar e shohin zgjedhjen tënde."}
              </p>
              <p>Pas dorëzimit vota nuk mund të ndryshohet ose të tërhiqet.</p>
              {problem && (
                <ProblemNote problem={{ message: problem, signedOut: problemSignedOut }} module="voting" />
              )}
              {/* While the vote is on its way the buttons say they wait but keep focus, so a failed vote is
                  retried from where it was sent. */}
              <div className="pt-actions">
                <button
                  className="pt-btn"
                  type="button"
                  aria-disabled={busy}
                  onClick={() => {
                    if (casting.current) return;
                    setConfirming(false);
                    setBackToChoice((count) => count + 1);
                  }}
                >
                  Ndrysho zgjedhjen
                </button>
                <button className="button" type="button" aria-disabled={busy} onClick={() => void cast()}>
                  {busy ? "Duke regjistruar…" : "Dorëzo votën"}
                </button>
              </div>
            </div>
          ) : (
            <form
              className="pt-ballot-form"
              ref={ballotForm}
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
                        // A choice keeps its ballot on screen whatever the list holds next.
                        setChosenPollId(poll.id);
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
                      const leading = count > 0 && count === Math.max(...counts.map((item) => item.count));
                      return (
                        <li key={option.id} className={leading ? "is-leading" : undefined}>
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
                    Gjithsej {formatNumber(totalVotes)} {plural(totalVotes, "votë", "vota")}.{" "}
                    {secret
                      ? "Shfaqen vetëm numrat e përbashkët, kurrë kush si votoi."
                      : "Kjo ishte votë me emër: portali publikon vetëm numrat, por organizatorët e autorizuar e shohin zgjedhjen e secilit."}
                  </p>
                </>
              )}
            </section>
          ) : (
            resultsRule && <p className="pt-results-rule">{resultsRule}</p>
          )}
        </section>

        <div className="pt-voting-side">
          {(listGroups.length > 0 || closedList.length > 0) && (
            <nav className="pt-poll-list" aria-label="Votimet ku ke të drejtë pjesëmarrjeje">
              {listGroups.map((group) => (
                <div className="pt-poll-group" key={group.key}>
                  <h3>{group.title}</h3>
                  <ul>{group.items.map(pollButton)}</ul>
                </div>
              ))}
              {closedList.length > 0 && (
                <details className="pt-poll-group">
                  <summary>Votimet e mbyllura dhe rezultatet</summary>
                  <ul>{closedList.map(pollButton)}</ul>
                </details>
              )}
            </nav>
          )}
          <aside className="pt-ballot-trust" aria-labelledby="pt-trust-title">
            <span className="pt-eyebrow">
              <ShellIcon name="shield" size={18} />
              Si mbrohet vota
            </span>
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
                Çdo anëtar me të drejtë vote jep vetëm një votë. Lista e pjesëmarrësve u mbyll kur u hap
                votimi.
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
    </div>
  );
}
