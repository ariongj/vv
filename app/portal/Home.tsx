"use client";

import { FormEvent, type Ref, useEffect, useRef, useState } from "react";
import { CopyReference } from "../apliko/CopyReference";
import { Art, type ArtName, eventArt } from "../components/Art";
import { FormField } from "../components/FormField";
import { SafeLink as Link } from "../components/SafeLink";
import { ShellIcon, type ShellIconName } from "../components/ShellIcon";
import { dateParts, formatDate, formatDateTime, formatNumber, formatTime, relativeDay } from "@/lib/format";
import { organizationUnit } from "@/lib/organization";
import { clearDraft, readDraft, writeDraft } from "./drafts";
import {
  ActivationRequest,
  applicationState,
  errorText,
  initialsOf,
  isPendingStatus,
  isUnfinishedPrivacyRequest,
  MemberAccount,
  MemberEvent,
  placesLeft,
  plural,
  PortalData,
  PortalError,
  Problem,
  problemOf,
  privacyState,
  privacyTypeLabel,
  PublishedContent,
  rsvpState,
  suggestionState,
  Tone,
  UNDER_WAY_MS,
  VotingData,
} from "./portal-data";
import type { PrivacyRequestType } from "./PrivacyRequestComposer";
import { useSeenPolls } from "./seenPolls";
import { Chip, EmptyState, Note, ProblemNote, useNow } from "./ui";
import { CalendarLink } from "./CalendarLink";
import { eventWhen, WAITLISTED_MESSAGE } from "./EventRow";
import { requestDeadline, requestIcon, teamMessages } from "./Requests";
import { closingText } from "./Voting";

type Navigate = (module: string) => void;
/** Stores a registration and answers with the state the server keeps: going, waitlist or cancelled. */
type Rsvp = (eventId: string, status: "going" | "cancelled") => Promise<string>;
type OpenRequest = (type: PrivacyRequestType, details?: string) => void;
/**
 * Sends the answer to a request for information. existing: the same text had already answered the latest request;
 * waiting: the application still waits all the same, so the text was not taken as the answer to the request open now.
 */
export type AnswerInformation = (details: string) => Promise<{ existing: boolean; waiting: boolean }>;

/** How many rows a list on the home screen shows before it points to its module. */
const HOME_ROWS = 3;
/** A reply to an idea stays on the home for this long after it was written. */
const REPLY_DAYS = 30;
/** Material longer than this opens on request, so the home screen stays short. */
const LONG_TEXT = 220;
/** The length the data API accepts for an answer to a request for information. */
const ANSWER_MIN = 10;
const ANSWER_MAX = 2000;
/** An answer being written survives switching modules and signing in again in this tab. */
const ANSWER_DRAFT = "information-answer";
type AnswerDraft = { reference: string; details: string };
const isAnswerDraft = (value: unknown): value is AnswerDraft => {
  const draft = value as Partial<AnswerDraft> | null;
  return typeof draft?.reference === "string" && typeof draft.details === "string";
};

export function Home({
  data,
  voting,
  votingError,
  session,
  onNavigate,
  onOpenEvent,
  onOpenCalendar,
  onOpenPoll,
  onRsvp,
  eventsSeenAt = null,
  onRequest,
  onOpenRequest,
  onOpenRequests,
  onOpenIdea,
  onRetryVoting,
  onAnswer,
  onReload,
  focusCard = null,
  onCardFocused,
}: {
  data: PortalData;
  voting: VotingData | null;
  /** Why the voting list could not be read; the home then cannot say whether votes are open. */
  votingError: PortalError | null;
  session: { displayName: string; email: string };
  onNavigate: Navigate;
  /** Opens the events with this one in view. */
  onOpenEvent: (eventId: string) => void;
  /** Opens the events on their month view, Kalendari; without it, the events open on their list. */
  onOpenCalendar?: () => void;
  /** Opens the voting on this ballot; without it, the voting opens on the poll that waits first. */
  onOpenPoll?: (pollId: string) => void;
  /** Registers from the home in one tap; without it, a row's button opens the event in the events module. */
  onRsvp?: Rsvp;
  /** When the member last left the events; events published after it are marked "E re". Null marks none. */
  eventsSeenAt?: number | null;
  /** Opens a request to the team, for example a question about a decision. */
  onRequest: OpenRequest;
  /** Opens «Kërkesat e mia» with this request, by its reference, in view; without it, the module opens. */
  onOpenRequest?: (reference: string) => void;
  /** Opens «Kërkesat e mia» at the list of sent requests; without it, the module opens at its top. */
  onOpenRequests?: () => void;
  /** Opens the ideas with this one in view, where the team's reply shows; without it, the ideas open. */
  onOpenIdea?: (ideaId: string) => void;
  onRetryVoting: () => Promise<unknown>;
  /** Sends the answer to the administration's request for information to the application's reviewer. */
  onAnswer: AnswerInformation;
  /** Reads the account again, to show a state that changed in the meantime. */
  onReload: () => Promise<unknown>;
  /** Another screen pointed to the member card: it is brought into view and focused. */
  focusCard?: { card: true } | null;
  /** The card was shown; the request is spent, so a later visit opens at the top. */
  onCardFocused?: () => void;
}) {
  const { account } = data;
  const member = data.hasActiveMembership;
  const card = useRef<HTMLElement>(null);
  // After the shell has focused the module heading, the card takes the view and the focus.
  useEffect(() => {
    if (!focusCard) return;
    const timer = window.setTimeout(() => {
      onCardFocused?.();
      const target = card.current;
      if (!target) return;
      target.scrollIntoView({ block: "center" });
      target.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [focusCard, onCardFocused]);
  return (
    <div className="pt-home">
      {!member && (
        <ApplicationStatus
          data={data}
          email={session.email}
          onNavigate={onNavigate}
          onRequest={onRequest}
          onAnswer={onAnswer}
          onReload={onReload}
        />
      )}
      {member && (
        <Glance
          data={data}
          voting={voting}
          votingError={votingError}
          onNavigate={onNavigate}
          onOpenEvent={onOpenEvent}
          onOpenPoll={onOpenPoll}
        />
      )}
      <div className="pt-home-main">
        <Attention
          data={data}
          voting={voting}
          votingError={votingError}
          onNavigate={onNavigate}
          onOpenEvent={onOpenEvent}
          onOpenPoll={onOpenPoll}
          onRetryVoting={onRetryVoting}
        />
        <Upcoming
          data={data}
          onNavigate={onNavigate}
          onOpenEvent={onOpenEvent}
          onOpenCalendar={onOpenCalendar}
          onRsvp={onRsvp}
          seenAt={eventsSeenAt}
        />
        <MyRequests
          data={data}
          onNavigate={onNavigate}
          onOpenRequest={onOpenRequest}
          onOpenRequests={onOpenRequests}
          onOpenIdea={onOpenIdea}
        />
        {data.content.length > 0 && <Materials items={data.content} />}
      </div>
      <div className="pt-home-side">
        {member && account && <DigitalCard account={account} ref={card} />}
        <MemberAffiliation account={account} />
        {member ? <Shortcuts onNavigate={onNavigate} /> : <WhatOpens onNavigate={onNavigate} />}
      </div>
    </div>
  );
}

/**
 * What an account without active membership reads first: where the
 * application stands, what the administration wrote and what comes next.
 */
function ApplicationStatus({
  data,
  email,
  onNavigate,
  onRequest,
  onAnswer,
  onReload,
}: {
  data: PortalData;
  email: string;
  onNavigate: Navigate;
  onRequest: OpenRequest;
  onAnswer: AnswerInformation;
  onReload: () => Promise<unknown>;
}) {
  // Set once an answer is stored; the card then says so where the form was. A new object for every answer, so a
  // second request answered in the same visit takes the focus again.
  const [answered, setAnswered] = useState<{ outcome: "sent" | "existing" } | null>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (answered) confirmation.current?.focus();
  }, [answered]);
  const { account, applicationHistory: history, activation } = data;
  // A request to link an existing membership comes first while a person checks it, and once it is refused for an
  // account with nothing else: the way forward is that request, not a new application.
  if (activation && (activation.status === "human_review" || (!account && activation.status === "rejected")))
    return <ActivationStatus activation={activation} email={email} />;
  if (!account)
    return (
      <section className="pt-card pt-home-status has-art" aria-labelledby="pt-status-title">
        <StatusArt name="aplikimi" />
        <span className="pt-eyebrow">Anëtarësimi</span>
        <h2 id="pt-status-title">Kjo llogari nuk ka ende një aplikim për anëtarësim.</h2>
        <p>
          Plotëso aplikimin për t’u bërë anëtar. Pasi ta dorëzosh, këtu ndjek ecurinë e tij dhe lexon vendimin
          e administratës.
        </p>
        <div className="pt-actions">
          <Link className="button" href="/apliko">
            Fillo aplikimin
          </Link>
          <Link className="pt-btn" href="/aktivizo">
            Jam anëtar: lidhe anëtarësinë time
          </Link>
        </div>
        <small>Je kyçur si {email}.</small>
      </section>
    );

  const state = applicationState(account.status);
  const pending = isPendingStatus(account.status);
  const needsInformation = account.status === "additional_information_requested";
  const heading = needsInformation
    ? "Administrata kërkon të dhëna shtesë për aplikimin tënd."
    : pending
      ? "Aplikimi yt është në shqyrtim."
      : account.status === "declined"
        ? "Aplikimi yt nuk u aprovua."
        : account.status === "suspended"
          ? "Anëtarësia jote është pezulluar."
          : account.status === "withdrawn"
            ? "Aplikimi yt është tërhequr."
            : "Anëtarësia jote nuk është aktive.";
  const next = needsInformation
    ? "Lexo shënimin e administratës te ecuria më poshtë dhe shkruaj përgjigjen në fund të kësaj karte. Sapo ta dërgosh, aplikimi kthehet te personi që e shqyrton."
    : pending
      ? "Aplikimin e shqyrton një person i administratës, jo një sistem automatik. Sapo të merret vendimi, merr njoftim këtu dhe portali hapet vetë."
      : "Arsyen e gjen te shënimi i administratës më poshtë. Për çdo paqartësi mund t’i shkruash ekipit.";
  const center = account.assigned_center_id ? organizationUnit(account.assigned_center_id)?.name : null;
  // A picture belongs to an application still on its way; a refusal or a suspension is said without one.
  const hopeful = pending || needsInformation;
  return (
    <section
      className={`pt-card pt-home-status application-tracker${hopeful ? " has-art" : ""}`}
      aria-labelledby="pt-status-title"
    >
      {hopeful && <StatusArt name="aplikimi" />}
      <div className="pt-chip-row">
        <span className="pt-eyebrow">Aplikimi yt</span>
        <Chip tone={state.tone}>{state.label}</Chip>
      </div>
      <h2 id="pt-status-title">{heading}</h2>
      <p>{next}</p>
      <dl className="pt-facts">
        <div>
          <dt>Referenca</dt>
          <dd className="pt-reference">{account.reference_number}</dd>
        </div>
        {account.submitted_at ? (
          <div>
            <dt>Dorëzuar më</dt>
            <dd>{formatDate(account.submitted_at)}</dd>
          </div>
        ) : null}
        <div>
          <dt>Qendra</dt>
          <dd>{center ?? account.municipality}</dd>
        </div>
        <div>
          <dt>Ndryshimi i fundit</dt>
          <dd>{formatDateTime(account.updated_at, "short")}</dd>
        </div>
      </dl>
      {history.length > 0 && (
        <div className="pt-timeline-wrap">
          <h3>Ecuria e aplikimit</h3>
          <ul className="pt-timeline">
            {history.map((entry, index) => (
              <li key={entry.id} className={index === 0 ? "is-current" : undefined}>
                <strong>{applicationState(entry.to_status).label}</strong>
                <time dateTime={new Date(entry.created_at).toISOString()}>
                  {formatDateTime(entry.created_at, "short")}
                </time>
                {entry.public_reason && <p>{entry.public_reason}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {needsInformation ? (
        <InformationAnswer
          key={account.reference_number}
          reference={account.reference_number}
          owner={email}
          onAnswer={onAnswer}
          onAnswered={(outcome) => setAnswered({ outcome })}
          onReload={onReload}
        />
      ) : answered && pending ? (
        <div className="pt-timeline-wrap pt-focus-target" ref={confirmation} tabIndex={-1}>
          <Note tone="success">
            <strong>
              {answered.outcome === "existing"
                ? "Kjo përgjigje ishte dërguar tashmë."
                : "Përgjigjja jote u dërgua."}
            </strong>{" "}
            Aplikimi u kthye te personi që e shqyrton; vendimin e merr këtu dhe në njoftime.
          </Note>
        </div>
      ) : null}
      <div className="pt-actions">
        {needsInformation ? null : pending ? (
          <button className="pt-btn" type="button" onClick={() => onNavigate("notifications")}>
            Shiko njoftimet
          </button>
        ) : (
          <button className="button" type="button" onClick={() => onRequest("contact")}>
            Bëj një pyetje
          </button>
        )}
        <button className="pt-link" type="button" onClick={() => onNavigate("privacy")}>
          Kontrollo të dhënat e profilit
        </button>
      </div>
    </section>
  );
}

/** The picture at the side of the status card, or over it on a phone; the first picture of the home. */
function StatusArt({ name }: { name: ArtName }) {
  return <Art name={name} className="pt-status-art" eager sizes="(max-width: 760px) 100vw, 360px" />;
}

/** The account's request to link an existing membership: while a person checks it, or once it was refused. */
function ActivationStatus({ activation, email }: { activation: ActivationRequest; email: string }) {
  const reason = activation.review_reason?.trim();
  if (activation.status === "human_review")
    return (
      <section className="pt-card pt-home-status pt-activation has-art" aria-labelledby="pt-status-title">
        <StatusArt name="qendra" />
        <div className="pt-chip-row">
          <span className="pt-eyebrow">Aktivizimi i anëtarësisë</span>
          <Chip tone="warning">Në verifikim</Chip>
        </div>
        <h2 id="pt-status-title">Kërkesa jote për aktivizim po verifikohet.</h2>
        <div className="pt-activation-facts">
          <CopyReference reference={activation.reference_number} label="Referenca" />
          <dl className="pt-facts">
            <div>
              <dt>Dërguar më</dt>
              <dd>{formatDateTime(activation.created_at, "short")}</dd>
            </div>
          </dl>
        </div>
        <p>
          Një person i administratës krahason të dhënat me regjistrin. Vendimin e sheh këtu dhe te njoftimet.
        </p>
        <div className="pt-actions">
          <Link className="pt-btn" href="/aktivizo">
            Shiko kërkesën për aktivizim
          </Link>
        </div>
        <small>Je kyçur si {email}.</small>
      </section>
    );
  return (
    <section className="pt-card pt-home-status pt-activation" aria-labelledby="pt-status-title">
      <div className="pt-chip-row">
        <span className="pt-eyebrow">Aktivizimi i anëtarësisë</span>
        <Chip tone="neutral">Nuk u miratua</Chip>
      </div>
      <h2 id="pt-status-title">Anëtarësia nuk u lidh me këtë llogari.</h2>
      {reason && (
        <div className="pt-activation-reason">
          <h3>Arsyeja e administratës</h3>
          <p>{reason}</p>
        </div>
      )}
      <p>
        Nëse numri i anëtarit ishte i gabuar, provo përsëri me numrin e saktë. Përndryshe mund të aplikosh si
        anëtar i ri.
      </p>
      <div className="pt-actions">
        <Link className="button" href="/aktivizo">
          Provo me një numër tjetër anëtari
        </Link>
        <Link className="pt-btn" href="/apliko">
          Apliko si anëtar i ri
        </Link>
      </div>
      <small>Je kyçur si {email}.</small>
    </section>
  );
}

/**
 * The applicant's answer to the administration's request for information. It
 * joins the application's history and goes to the person reviewing it; it is
 * never a privacy request. The text is kept through every failure.
 */
function InformationAnswer({
  reference,
  owner,
  onAnswer,
  onAnswered,
  onReload,
}: {
  reference: string;
  /** The account the draft belongs to. */
  owner: string;
  onAnswer: AnswerInformation;
  onAnswered: (outcome: "sent" | "existing") => void;
  onReload: () => Promise<unknown>;
}) {
  const [details, setDetails] = useState(() => {
    const draft = readDraft(ANSWER_DRAFT, owner, isAnswerDraft);
    return draft?.reference === reference ? draft.details : "";
  });
  const [error, setError] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  // The application stopped waiting for an answer in the meantime.
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reloading, setReloading] = useState(false);
  const sending = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);

  function change(value: string) {
    setDetails(value);
    if (error) setError("");
    if (value.trim()) writeDraft(ANSWER_DRAFT, owner, { reference, details: value });
    else clearDraft(ANSWER_DRAFT, owner);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    const text = details.trim();
    setProblem(null);
    setStale(false);
    const found =
      text.length < ANSWER_MIN
        ? `Shkruaj përgjigjen me të paktën ${ANSWER_MIN} shenja.`
        : text.length > ANSWER_MAX
          ? `Përgjigjja mund të ketë më së shumti ${formatNumber(ANSWER_MAX)} shenja.`
          : "";
    setError(found);
    if (found) {
      field.current?.focus();
      return;
    }
    sending.current = true;
    setBusy(true);
    try {
      const { existing, waiting } = await onAnswer(text);
      if (waiting) {
        // The text came back as already given while the application still waits: it is not this request's answer.
        setError(
          "Këtë tekst e ke dërguar tashmë si përgjigje për një kërkesë të mëparshme. Shkruaj çfarë kërkon administrata tani.",
        );
        field.current?.focus();
        return;
      }
      clearDraft(ANSWER_DRAFT, owner);
      onAnswered(existing ? "existing" : "sent");
    } catch (caught) {
      const fallback = "Përgjigjja nuk u dërgua. Teksti yt mbetet këtu; provo përsëri.";
      if (caught instanceof PortalError && caught.field === "details") {
        setError(errorText(caught, fallback));
        field.current?.focus();
      } else if (caught instanceof PortalError && caught.status === 409) setStale(true);
      else setProblem(problemOf(caught, fallback));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function showCurrentState() {
    setReloading(true);
    try {
      await onReload();
    } catch {
      // The note stays with its button; the next press reads again.
    } finally {
      setReloading(false);
    }
  }

  return (
    <div className="pt-timeline-wrap">
      <h3 id="pt-answer-title">Përgjigju administratës</h3>
      <form className="pt-form" onSubmit={submit} noValidate aria-labelledby="pt-answer-title">
        <FormField
          label="Të dhënat e kërkuara"
          id="pt-answer-details"
          required
          error={error}
          hint={`${formatNumber(details.length)} nga ${formatNumber(ANSWER_MAX)} shenja. E lexon vetëm personi që shqyrton aplikimin. Përdor vetëm të dhëna testimi.`}
        >
          {(control) => (
            <textarea
              {...control}
              ref={field}
              rows={5}
              maxLength={ANSWER_MAX}
              value={details}
              onChange={(event) => change(event.target.value)}
            />
          )}
        </FormField>
        {stale && (
          <Note tone="error">
            Aplikimi yt nuk pret më të dhëna shtesë: gjendja e tij ndryshoi ndërkohë, prandaj përgjigjja nuk u
            dërgua. Teksti yt mbetet këtu.
            <div className="pt-actions pt-note-actions">
              <button
                className="pt-btn"
                type="button"
                aria-disabled={reloading}
                onClick={() => {
                  if (!reloading) void showCurrentState();
                }}
              >
                {reloading ? "Duke lexuar…" : "Shiko gjendjen e tanishme"}
              </button>
            </div>
          </Note>
        )}
        {problem && (
          <ProblemNote
            problem={problem}
            module="dashboard"
            kept="Përgjigjja jote mbetet e ruajtur në këtë skedë dhe të pret këtu pasi të kyçesh."
          />
        )}
        <div className="pt-form-actions">
          <button className="button" type="submit" aria-disabled={busy}>
            {busy ? "Duke dërguar…" : "Dërgo të dhënat e kërkuara"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** subject names the thing the action concerns, for the button's accessible name; icon shows its kind. */
type Task = {
  key: string;
  icon: ShellIconName;
  title: string;
  subject: string;
  meta: string;
  action: string;
  run: () => void;
};

/**
 * Things that wait for the person: a meeting today or tomorrow, open ballots, results not yet seen, unread
 * messages and places on a waiting list. The meetings are the reminders the portal gives; it sends none itself.
 */
function Attention({
  data,
  voting,
  votingError,
  onNavigate,
  onOpenEvent,
  onOpenPoll,
  onRetryVoting,
}: {
  data: PortalData;
  voting: VotingData | null;
  votingError: PortalError | null;
  onNavigate: Navigate;
  onOpenEvent: (eventId: string) => void;
  onOpenPoll?: (pollId: string) => void;
  onRetryVoting: () => Promise<unknown>;
}) {
  const [retrying, setRetrying] = useState(false);
  const card = useRef<HTMLElement>(null);
  const member = data.hasActiveMembership;
  const now = useNow();
  // Results this account has opened in this browser; unknown without an account.
  const seen = useSeenPolls(member ? data.account?.id : null);
  // Without the list the home cannot know whether a vote is open, so it says
  // that instead of reporting that nothing waits.
  const votingUnknown = member && !voting && Boolean(votingError);
  const unread = data.notifications.filter((item) => !item.read_at);
  // The vote that closes first comes first.
  const openPolls = member
    ? (voting?.polls ?? [])
        .filter((poll) => poll.status === "open" && !poll.has_voted && poll.closes_at > now)
        .sort((a, b) => a.closes_at - b.closes_at)
    : [];
  // Results the member has not opened since they were published; the latest to close comes first.
  const resultsReady =
    member && seen
      ? (voting?.polls ?? [])
          .filter((poll) => poll.results_available && !seen.includes(poll.id))
          .sort((a, b) => b.closes_at - a.closes_at)
      : [];
  const statusOf = (eventId: string) => data.rsvps.find((item) => item.event_id === eventId)?.status;
  // Meetings of today and tomorrow the person holds a place at, until they are over.
  const soon = data.events
    .filter(
      (event) =>
        statusOf(event.id) === "going" &&
        event.event_date + UNDER_WAY_MS > now &&
        ["sot", "nesër"].includes(relativeDay(event.event_date, now)),
    )
    .sort((a, b) => a.event_date - b.event_date);
  const waitlisted = data.events.filter((event) => statusOf(event.id) === "waitlist");

  async function retryVoting() {
    setRetrying(true);
    try {
      await onRetryVoting();
    } catch {
      // The row stays with its retry.
    } finally {
      setRetrying(false);
      // The pressed button was disabled while it worked, or is gone now: focus
      // stays in this card, on the retry again or on the first task.
      window.setTimeout(() => {
        const current = document.activeElement;
        if (current && current !== document.body && !card.current?.contains(current)) return;
        const target =
          card.current?.querySelector<HTMLElement>(".pt-tasks button") ??
          card.current?.querySelector<HTMLElement>("#pt-attention-title");
        target?.focus();
      }, 0);
    }
  }

  const tasks: Task[] = [
    ...soon.map((event) => ({
      key: `soon-${event.id}`,
      icon: "calendar" as const,
      title: `${relativeDay(event.event_date, now) === "sot" ? "Sot" : "Nesër"}: ${event.title}`,
      subject: `${event.title}, ${eventWhen(event)}`,
      meta: `Ora ${formatTime(event.event_date)} · ${placeOf(event)}`,
      action: "Shiko takimin",
      run: () => onOpenEvent(event.id),
    })),
    ...openPolls.slice(0, HOME_ROWS).map((poll) => ({
      key: `poll-${poll.id}`,
      icon: "ballot" as const,
      title: `Voto: ${poll.title}`,
      subject: poll.title,
      meta: `${closingText(poll.closes_at, now)}.`,
      action: "Voto",
      run: () => (onOpenPoll ? onOpenPoll(poll.id) : onNavigate("voting")),
    })),
    ...(openPolls.length > HOME_ROWS
      ? [
          {
            key: "polls-more",
            icon: "ballot" as const,
            title: "Ke edhe votime të tjera të hapura",
            subject: "votimet e tjera të hapura",
            meta: "Të gjitha i gjen te votimet dhe konsultimet.",
            action: "Shiko votimet",
            run: () => onNavigate("voting"),
          },
        ]
      : []),
    ...resultsReady.slice(0, 1).map((poll) => ({
      key: `results-${poll.id}`,
      icon: "chart" as const,
      title: `Rezultatet janë gati: ${poll.title}`,
      subject: poll.title,
      meta: `${closingText(poll.closes_at, now, true)}.`,
      action: "Shiko rezultatet",
      run: () => (onOpenPoll ? onOpenPoll(poll.id) : onNavigate("voting")),
    })),
    ...(unread.length
      ? [
          {
            key: "unread",
            icon: "bell" as const,
            title: `${unread.length} ${plural(unread.length, "njoftim i palexuar", "njoftime të palexuara")}`,
            subject: plural(unread.length, "njoftimi i palexuar", "njoftimet e palexuara"),
            meta: `Më i fundit: ${unread[0].title}`,
            action: "Lexo njoftimet",
            run: () => onNavigate("notifications"),
          },
        ]
      : []),
    ...waitlisted.map((event) => ({
      key: `wait-${event.id}`,
      icon: "clock" as const,
      title: `Je në listën e pritjes: ${event.title}`,
      subject: `${event.title}, ${eventWhen(event)}`,
      meta: "Nëse lirohet një vend, regjistrimi konfirmohet vetë dhe merr njoftim.",
      action: "Shiko takimin",
      run: () => onOpenEvent(event.id),
    })),
  ];

  // Without an application the next step is applying, said in the card above.
  if (!tasks.length && !votingUnknown && !data.account) return null;
  return (
    <section className="pt-card pt-attention" aria-labelledby="pt-attention-title" ref={card}>
      <div className="pt-head">
        <div>
          <h2 id="pt-attention-title" tabIndex={-1}>
            Kërkon vëmendjen tënde
          </h2>
        </div>
      </div>
      {tasks.length || votingUnknown ? (
        <ul className="pt-tasks">
          {votingUnknown && (
            <li className="pt-task-failed">
              <TaskIcon name="ballot" />
              <div>
                <strong>Votimet nuk u kontrolluan.</strong>
                <p>Nuk dimë ende nëse ke votime të hapura. Provo përsëri pas pak.</p>
              </div>
              <button
                className="pt-btn"
                type="button"
                disabled={retrying}
                aria-label={retrying ? undefined : "Provo përsëri të kontrollosh votimet"}
                onClick={() => void retryVoting()}
              >
                {retrying ? "Duke provuar…" : "Provo përsëri"}
              </button>
            </li>
          )}
          {tasks.map((task) => (
            <li key={task.key}>
              <TaskIcon name={task.icon} />
              <div>
                <strong>{task.title}</strong>
                <p>{task.meta}</p>
              </div>
              <button
                className="pt-btn"
                type="button"
                aria-label={`${task.action}: ${task.subject}`}
                onClick={task.run}
              >
                {task.action}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="pt-clear">
          <span aria-hidden="true">
            <ShellIcon name="check" size={18} />
          </span>
          <div>
            <strong>Asgjë nuk pret veprim nga ti.</strong>
            <p>
              {member
                ? "Nuk ke votime të hapura dhe i ke lexuar të gjitha njoftimet. Kur të ketë diçka të re, shfaqet këtu."
                : "I ke lexuar të gjitha njoftimet. Vendimi për aplikimin dhe çdo mesazh i ri shfaqen këtu."}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

/** The kind of a row on the home, drawn in a round tile in front of it. */
function TaskIcon({ name }: { name: ShellIconName }) {
  return (
    <span className={`pt-task-icon is-${name}`} aria-hidden="true">
      <ShellIcon name={name} size={20} />
    </span>
  );
}

/** Where an event takes place, or that the place is still to be told. */
const placeOf = (event: MemberEvent) => event.location?.trim() || "Vendi njoftohet më vonë";

type RowResult = { tone: "success" | "warning"; message: string } | { tone: "error"; problem: Problem };

/**
 * The member's next meeting first, then the next events without a registration, each registered in one tap.
 * A row registered here stays, with its state and the way to the event.
 */
function Upcoming({
  data,
  onNavigate,
  onOpenEvent,
  onOpenCalendar,
  onRsvp,
  seenAt,
}: {
  data: PortalData;
  onNavigate: Navigate;
  onOpenEvent: (eventId: string) => void;
  onOpenCalendar?: () => void;
  onRsvp?: Rsvp;
  seenAt: number | null;
}) {
  const now = useNow();
  const [pending, setPending] = useState("");
  const [results, setResults] = useState<Record<string, RowResult>>({});
  // Registered from this card during this visit: the row stays where it is.
  const [kept, setKept] = useState<string[]>([]);
  const [focusRow, setFocusRow] = useState<{ id: string; target: "open" | "register" } | null>(null);
  const sending = useRef(false);
  const rowNodes = useRef(new Map<string, HTMLLIElement>());
  // The pressed button gives way to the state and "Shiko takimin", or stays for a retry; focus follows.
  useEffect(() => {
    if (!focusRow) return;
    rowNodes.current
      .get(focusRow.id)
      ?.querySelector<HTMLElement>(`[data-focus="${focusRow.target}"]`)
      ?.focus();
  }, [focusRow]);

  const statusOf = (eventId: string) => data.rsvps.find((item) => item.event_id === eventId)?.status ?? "";
  const registered = (eventId: string) => Boolean(rsvpState(statusOf(eventId)));
  const live = data.events
    .filter((event) => event.event_date + UNDER_WAY_MS > now)
    .sort((a, b) => a.event_date - b.event_date);
  const next = live.find((event) => statusOf(event.id) === "going" && !kept.includes(event.id));
  const rows = live
    .filter(
      (event) =>
        event.id !== next?.id &&
        (kept.includes(event.id) || (!registered(event.id) && event.event_date > now)),
    )
    .slice(0, HOME_ROWS);

  async function register(event: MemberEvent) {
    if (!onRsvp || sending.current) return;
    sending.current = true;
    setPending(event.id);
    setKept((current) => (current.includes(event.id) ? current : [...current, event.id]));
    setResults((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== event.id)));
    try {
      const saved = await onRsvp(event.id, "going");
      setResults((current) => ({
        ...current,
        [event.id]:
          saved === "waitlist"
            ? { tone: "warning", message: WAITLISTED_MESSAGE }
            : { tone: "success", message: "U regjistrove. Takimin e gjen te «Regjistrimet e mia»." },
      }));
      setFocusRow({ id: event.id, target: "open" });
    } catch (caught) {
      setResults((current) => ({
        ...current,
        [event.id]: { tone: "error", problem: problemOf(caught, "Regjistrimi nuk u ruajt. Provo përsëri.") },
      }));
      setFocusRow({ id: event.id, target: "register" });
    } finally {
      sending.current = false;
      setPending("");
    }
  }

  return (
    <section className="pt-card pt-upcoming" aria-labelledby="pt-upcoming-title">
      <div className="pt-head">
        <div>
          <h2 id="pt-upcoming-title">Takimet e ardhshme</h2>
        </div>
        {data.events.length > 0 && (
          <button
            className="pt-btn"
            type="button"
            onClick={() => (onOpenCalendar ? onOpenCalendar() : onNavigate("events"))}
          >
            Hap kalendarin
          </button>
        )}
      </div>
      {next && <NextMeeting event={next} now={now} onOpenEvent={onOpenEvent} />}
      {rows.length ? (
        <ul className="pt-rows pt-agenda">
          {rows.map((event) => {
            const parts = dateParts(event.event_date);
            const state = rsvpState(statusOf(event.id));
            const result = results[event.id];
            const busy = pending === event.id;
            const action = placesLeft(event) === 0 ? "Hyr në listën e pritjes" : "Regjistrohu";
            const isNew =
              seenAt !== null && typeof event.published_at === "number" && event.published_at > seenAt;
            return (
              <li
                key={event.id}
                ref={(node) => {
                  if (node) rowNodes.current.set(event.id, node);
                  else rowNodes.current.delete(event.id);
                }}
              >
                <div className="pt-agenda-media">
                  <Art name={eventArt(event.title)} className="pt-thumb" sizes="64px" />
                  <time dateTime={new Date(event.event_date).toISOString()}>
                    <strong>{parts?.day ?? "—"}</strong>
                    <span>{parts?.monthShort}</span>
                  </time>
                </div>
                <div>
                  {isNew && <Chip tone="accent">E re</Chip>}
                  <strong>{event.title}</strong>
                  <p>
                    {parts ? `${parts.weekdayName}, ora ${formatTime(event.event_date)}` : ""}
                    {event.location?.trim() ? ` · ${event.location.trim()}` : ""}
                  </p>
                </div>
                <div className="pt-agenda-action">
                  {state ? (
                    <>
                      <Chip tone={state.tone}>{state.label}</Chip>
                      <button
                        className="pt-link"
                        type="button"
                        data-focus="open"
                        aria-label={`Shiko takimin: ${event.title}, ${eventWhen(event)}`}
                        onClick={() => onOpenEvent(event.id)}
                      >
                        Shiko takimin
                      </button>
                    </>
                  ) : onRsvp ? (
                    <button
                      className="pt-btn"
                      type="button"
                      data-focus="register"
                      disabled={Boolean(pending) && !busy}
                      aria-disabled={busy}
                      aria-label={`${action}: ${event.title}, ${eventWhen(event)}`}
                      onClick={() => void register(event)}
                    >
                      {busy ? "Duke regjistruar…" : action}
                    </button>
                  ) : (
                    <button
                      className="pt-link"
                      type="button"
                      aria-label={`Regjistrohu: ${event.title}, ${eventWhen(event)}`}
                      onClick={() => onOpenEvent(event.id)}
                    >
                      Regjistrohu
                    </button>
                  )}
                </div>
                {result && (
                  <div className="pt-agenda-note">
                    {result.tone === "error" ? (
                      <ProblemNote problem={result.problem} module="dashboard" />
                    ) : (
                      <Note tone={result.tone}>{result.message}</Note>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : next ? null : live.length ? (
        <p className="pt-upcoming-quiet">
          Takimet ku je regjistruar ose në listën e pritjes i gjen te kalendari.
        </p>
      ) : (
        <EmptyState
          art="takimi"
          title="Nuk ka takime të publikuara për ty."
          note="Një ngjarje e re e gjen këtu të shënuar «E re»."
        />
      )}
    </section>
  );
}

/** The next meeting the member holds a place at: when, where, and the way to it. */
function NextMeeting({
  event,
  now,
  onOpenEvent,
}: {
  event: MemberEvent;
  now: number;
  onOpenEvent: (eventId: string) => void;
}) {
  const parts = dateParts(event.event_date);
  const time = formatTime(event.event_date);
  const day = relativeDay(event.event_date, now);
  const when =
    event.event_date <= now
      ? "Po zhvillohet tani"
      : day === "sot"
        ? `Sot, ora ${time}`
        : day === "nesër"
          ? `Nesër, ora ${time}`
          : parts
            ? `${parts.weekdayName}, ${parts.day} ${parts.monthName}, ora ${time}`
            : `Ora ${time}`;
  return (
    <div className="pt-next">
      <div className="pt-next-cover">
        <Art name={eventArt(event.title)} eager sizes="(max-width: 760px) 100vw, 360px" />
        <div className="pt-next-tile">
          <time dateTime={new Date(event.event_date).toISOString()}>
            <strong>{parts?.day ?? "—"}</strong>
            <span>{parts?.monthShort}</span>
          </time>
          {(day === "sot" || day === "nesër") && (
            <Chip tone="warning">{day === "sot" ? "Sot" : "Nesër"}</Chip>
          )}
        </div>
      </div>
      <div className="pt-next-text">
        <p className="pt-eyebrow">Takimi yt i radhës</p>
        <p className="pt-next-when">{when}</p>
        <h3>{event.title}</h3>
        <p>{placeOf(event)}</p>
      </div>
      <div className="pt-actions pt-next-actions">
        <button
          className="button"
          type="button"
          aria-label={`Shiko takimin: ${event.title}`}
          onClick={() => onOpenEvent(event.id)}
        >
          Shiko takimin
        </button>
        {/* Once the meeting is under way, a reminder in the calendar no longer helps. */}
        {event.event_date > now && <CalendarLink event={event} />}
      </div>
    </div>
  );
}

/** One row of «Kërkesat e mia» on the home. at: when it last moved, so the newest comes first. */
type RequestRow = {
  key: string;
  at: number;
  icon: ShellIconName;
  title: string;
  meta?: string;
  /** The administration's latest words, in two lines at most. */
  quote?: string;
  /** The team's latest message, in one line. */
  excerpt?: string;
  chip?: { tone: Tone; label: string };
  action?: { label: string; name: string; run: () => void };
};

/**
 * What the person has sent and where it stands, for every account: the administration waiting for an answer,
 * requests to the team with their deadline and latest message, ideas with a new reply or still being handled,
 * and a request to link a membership. Newest first; what waits for the person comes before the rest.
 */
function MyRequests({
  data,
  onNavigate,
  onOpenRequest,
  onOpenRequests,
  onOpenIdea,
}: {
  data: PortalData;
  onNavigate: Navigate;
  onOpenRequest?: (reference: string) => void;
  onOpenRequests?: () => void;
  onOpenIdea?: (ideaId: string) => void;
}) {
  const now = useNow();
  const { account } = data;
  const waiting: RequestRow[] = [];
  if (account?.status === "additional_information_requested") {
    const asked = data.applicationHistory.find(
      (entry) => entry.to_status === "additional_information_requested",
    );
    const reason = asked?.public_reason?.trim();
    waiting.push({
      key: "information",
      icon: "document",
      at: asked?.created_at ?? account.updated_at,
      title: "Administrata pret përgjigjen tënde",
      quote: reason ? `«${reason}»` : undefined,
      meta: reason ? undefined : "Lexo shënimin e administratës te ecuria e aplikimit.",
      action: {
        label: "Përgjigju",
        name: "Përgjigju administratës",
        run: () => {
          // The answer form sits in the application card on this same page.
          const field = document.getElementById("pt-answer-details");
          field?.scrollIntoView({ block: "center" });
          field?.focus({ preventScroll: true });
        },
      },
    });
  }
  const rest: RequestRow[] = [];
  for (const request of data.privacyRequests.filter((item) => isUnfinishedPrivacyRequest(item.status))) {
    const type = privacyTypeLabel(request.request_type);
    const deadline = requestDeadline(request, now);
    const [latest] = teamMessages(data.privacyNotes, request.id);
    rest.push({
      key: `request-${request.id}`,
      icon: requestIcon(request.request_type),
      at: Math.max(latest?.created_at ?? 0, request.updated_at ?? 0, request.created_at),
      title: type,
      meta:
        deadline === "due" && request.due_at
          ? `Përgjigjja pritet deri më ${formatDate(request.due_at)}.`
          : deadline === "overdue" && request.due_at
            ? `Afati kaloi më ${formatDate(request.due_at)}.`
            : request.status === "restricted"
              ? `${privacyState(request.status).label}.`
              : `Dërguar më ${formatDate(request.created_at)}.`,
      excerpt: latest ? `Ekipi: ${latest.body.trim()}` : undefined,
      action: {
        label: "Shiko kërkesën",
        name: `${type}, ${request.reference_number}`,
        run: () => (onOpenRequest ? onOpenRequest(request.reference_number) : onNavigate("requests")),
      },
    });
  }
  let ideas = false;
  for (const idea of data.suggestions) {
    const reply = idea.response_text?.trim();
    if (reply && idea.responded_at && now - idea.responded_at <= REPLY_DAYS * 86_400_000) {
      ideas = true;
      rest.push({
        key: `idea-${idea.id}`,
        icon: "lightbulb",
        at: idea.responded_at,
        title: `Ideja jote mori përgjigje: ${idea.title}`,
        meta: `Përgjigjja erdhi më ${formatDate(idea.responded_at)}.`,
        action: {
          label: "Lexo përgjigjen",
          name: idea.title,
          run: () => (onOpenIdea ? onOpenIdea(idea.id) : onNavigate("ideas")),
        },
      });
    } else if (["submitted", "in_review", "assigned"].includes(idea.status)) {
      ideas = true;
      const state = suggestionState(idea.status);
      rest.push({
        key: `idea-${idea.id}`,
        icon: "lightbulb",
        at: idea.updated_at,
        title: idea.title,
        meta: `Ide e dërguar më ${formatDate(idea.created_at ?? idea.updated_at)}.`,
        chip: { tone: state.tone, label: state.label },
      });
    }
  }
  const activation: ActivationRequest | null = data.activation;
  if (activation?.status === "human_review")
    rest.push({
      key: "activation",
      icon: "idcard",
      at: activation.updated_at ?? activation.created_at,
      title: "Kërkesa për aktivizim të anëtarësisë",
      meta: `${activation.reference_number} · dërguar më ${formatDate(activation.created_at)}.`,
      chip: { tone: "warning", label: "Në verifikim" },
    });
  const rows = [...waiting, ...rest.sort((a, b) => b.at - a.at).slice(0, HOME_ROWS)];
  const member = data.hasActiveMembership;
  // An account with nothing sent has no card, except a member, who is told where a question goes.
  if (!rows.length && !member) return null;
  return (
    <section className="pt-card pt-my-requests" aria-labelledby="pt-progress-title">
      <div className="pt-head">
        <div>
          <h2 id="pt-progress-title">Kërkesat e mia</h2>
        </div>
      </div>
      {rows.length ? (
        <>
          <ul className="pt-rows pt-progress">
            {rows.map((row) => (
              <li key={row.key}>
                <TaskIcon name={row.icon} />
                <div>
                  <strong>{row.title}</strong>
                  {row.meta && <p>{row.meta}</p>}
                  {row.quote && <p className="pt-progress-quote">{row.quote}</p>}
                  {row.excerpt && <p className="pt-progress-excerpt">{row.excerpt}</p>}
                </div>
                {row.action ? (
                  <button
                    className="pt-link"
                    type="button"
                    aria-label={`${row.action.label}: ${row.action.name}`}
                    onClick={row.action.run}
                  >
                    {row.action.label}
                  </button>
                ) : row.chip ? (
                  <Chip tone={row.chip.tone}>{row.chip.label}</Chip>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="pt-actions pt-progress-actions">
            <button className="pt-btn" type="button" onClick={() => onNavigate("requests")}>
              Bëj një kërkesë
            </button>
            <button
              className="pt-link"
              type="button"
              onClick={() => (onOpenRequests ? onOpenRequests() : onNavigate("requests"))}
            >
              Të gjitha kërkesat
            </button>
            {ideas && (
              <button className="pt-link" type="button" onClick={() => onNavigate("ideas")}>
                Shiko idetë e tua
              </button>
            )}
          </div>
        </>
      ) : (
        <ul className="pt-rows pt-progress">
          <li>
            <TaskIcon name="chat" />
            <div>
              <strong>Ke një pyetje për të dhënat e tua?</strong>
              <p>Ekipi i privatësisë të përgjigjet brenda afatit dhe përgjigjen e gjen këtu.</p>
            </div>
            <button className="pt-btn" type="button" onClick={() => onNavigate("requests")}>
              Bëj një kërkesë
            </button>
          </li>
        </ul>
      )}
    </section>
  );
}

/** The Center and Point the account belongs to; they decide what the portal shows. */
export function MemberAffiliation({ account }: { account: MemberAccount | null }) {
  if (!account?.assigned_center_id) return null;
  const center = organizationUnit(account.assigned_center_id)?.name ?? account.municipality;
  const point = account.assigned_point_id ? organizationUnit(account.assigned_point_id)?.name : null;
  return (
    <section className="pt-card pt-affiliation" aria-labelledby="pt-affiliation-title">
      <Art name="qendra" className="pt-affiliation-art" sizes="(max-width: 1100px) 100vw, 340px" />
      <span className="pt-eyebrow">Qendra jote</span>
      <h2 id="pt-affiliation-title">{center}</h2>
      <p className="pt-affiliation-point">
        <ShellIcon name="pin" size={16} />
        {point ?? "Pika caktohet pasi një person ta verifikojë aplikimin."}
      </p>
    </section>
  );
}

function DigitalCard({ account, ref }: { account: MemberAccount; ref?: Ref<HTMLElement> }) {
  const center = account.assigned_center_id
    ? (organizationUnit(account.assigned_center_id)?.name ?? account.municipality)
    : account.municipality;
  return (
    <section className="pt-member-card" aria-label="Kartela digjitale e anëtarit" ref={ref} tabIndex={-1}>
      <div className="pt-member-card-top">
        <span>
          <ShellIcon name="idcard" size={18} />
          Kartelë anëtari
        </span>
        <b>Mjedis testimi</b>
      </div>
      <div className="pt-member-card-identity">
        <span aria-hidden="true">{initialsOf(`${account.first_name} ${account.last_name}`)}</span>
        <div>
          <strong>
            {account.first_name} {account.last_name}
          </strong>
          <small className="pt-reference">{account.reference_number}</small>
        </div>
      </div>
      <dl>
        <div>
          <dt>Statusi</dt>
          <dd>Aktive</dd>
        </div>
        <div>
          <dt>Qendra</dt>
          <dd>{center}</dd>
        </div>
      </dl>
      <p>Kartelë testimi. Nuk vlen si dëshmi zyrtare anëtarësimi.</p>
    </section>
  );
}

const SHORTCUTS: [string, string, ShellIconName][] = [
  ["ideas", "Dërgo një ide", "lightbulb"],
  ["volunteer", "Shpreh interes vullnetar", "heart"],
  ["contributions", "Kontributet", "wallet"],
  ["privacy", "Profili dhe privatësia", "user"],
];

function Shortcuts({ onNavigate }: { onNavigate: Navigate }) {
  return (
    <nav className="pt-card pt-shortcuts" aria-labelledby="pt-shortcuts-title">
      <h2 id="pt-shortcuts-title">Shko te</h2>
      <ul>
        {SHORTCUTS.map(([target, label, icon]) => (
          <li key={target}>
            <button type="button" onClick={() => onNavigate(target)}>
              <span className="pt-shortcut-icon" aria-hidden="true">
                <ShellIcon name={icon} size={22} />
              </span>
              <strong>{label}</strong>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * The top of a member's home in tiles: the votes that wait, the next meeting with a place held and the
 * notices not read yet. Each opens where it leads; the numbers are the member's own records.
 */
function Glance({
  data,
  voting,
  votingError,
  onNavigate,
  onOpenEvent,
  onOpenPoll,
}: {
  data: PortalData;
  voting: VotingData | null;
  votingError: PortalError | null;
  onNavigate: Navigate;
  onOpenEvent: (eventId: string) => void;
  onOpenPoll?: (pollId: string) => void;
}) {
  const now = useNow();
  const waiting = (voting?.polls ?? [])
    .filter((poll) => poll.status === "open" && !poll.has_voted && poll.closes_at > now)
    .sort((a, b) => a.closes_at - b.closes_at);
  // Without the list the home cannot count the votes; the tile says nothing instead of a wrong zero.
  const votesUnknown = !voting && Boolean(votingError);
  const statusOf = (eventId: string) => data.rsvps.find((item) => item.event_id === eventId)?.status;
  const next = data.events
    .filter((event) => statusOf(event.id) === "going" && event.event_date + UNDER_WAY_MS > now)
    .sort((a, b) => a.event_date - b.event_date)[0];
  const coming = data.events.filter((event) => event.event_date > now).length;
  const unread = data.notifications.filter((item) => !item.read_at).length;
  const parts = next ? dateParts(next.event_date) : null;
  return (
    <nav className="pt-glance" aria-label="Me një shikim">
      <button
        className={`pt-glance-tile${waiting.length ? " is-due" : ""}`}
        type="button"
        onClick={() => (waiting[0] && onOpenPoll ? onOpenPoll(waiting[0].id) : onNavigate("voting"))}
      >
        <span className="pt-glance-icon" aria-hidden="true">
          <ShellIcon name="ballot" size={22} />
        </span>
        {votesUnknown ? (
          <span className="pt-glance-label">Votimet</span>
        ) : (
          <>
            <strong>{formatNumber(waiting.length)}</strong>
            <span className="pt-glance-label">{plural(waiting.length, "votim pret", "votime presin")}</span>
          </>
        )}
      </button>
      {next && parts ? (
        <button
          className="pt-glance-tile is-event"
          type="button"
          aria-label={`${parts.day} ${parts.monthShort}, takimi yt i radhës: ${next.title}, ${eventWhen(next)}`}
          onClick={() => onOpenEvent(next.id)}
        >
          <span className="pt-glance-icon" aria-hidden="true">
            <ShellIcon name="calendar" size={22} />
          </span>
          <strong>
            {parts.day} <small>{parts.monthShort}</small>
          </strong>
          <span className="pt-glance-label">Takimi yt i radhës</span>
        </button>
      ) : (
        <button className="pt-glance-tile" type="button" onClick={() => onNavigate("events")}>
          <span className="pt-glance-icon" aria-hidden="true">
            <ShellIcon name="calendar" size={22} />
          </span>
          <strong>{formatNumber(coming)}</strong>
          <span className="pt-glance-label">ngjarje në vijim</span>
        </button>
      )}
      <button
        className={`pt-glance-tile${unread ? " is-due" : ""}`}
        type="button"
        onClick={() => onNavigate("notifications")}
      >
        <span className="pt-glance-icon" aria-hidden="true">
          <ShellIcon name="bell" size={22} />
        </span>
        <strong>{formatNumber(unread)}</strong>
        <span className="pt-glance-label">
          {plural(unread, "njoftim i palexuar", "njoftime të palexuara")}
        </span>
      </button>
    </nav>
  );
}

/** For an account without active membership: what works already and what waits. */
function WhatOpens({ onNavigate }: { onNavigate: Navigate }) {
  return (
    <section className="pt-card pt-opens" aria-labelledby="pt-opens-title">
      <h2 id="pt-opens-title">Çfarë mund të bësh tani</h2>
      <ul className="pt-opens-now">
        <li>
          <button className="pt-link" type="button" onClick={() => onNavigate("events")}>
            <ShellIcon name="calendar" size={18} />
            Regjistrohu në ngjarjet që nuk kërkojnë anëtarësi
          </button>
        </li>
        <li>
          <button className="pt-link" type="button" onClick={() => onNavigate("notifications")}>
            <ShellIcon name="bell" size={18} />
            Lexo njoftimet për aplikimin tënd
          </button>
        </li>
        <li>
          <button className="pt-link" type="button" onClick={() => onNavigate("requests")}>
            <ShellIcon name="clipboard" size={18} />
            Bëj një kërkesë te ekipi dhe ndiq përgjigjen
          </button>
        </li>
        <li>
          <button className="pt-link" type="button" onClick={() => onNavigate("privacy")}>
            <ShellIcon name="user" size={18} />
            Menaxho profilin dhe kanalet e kontaktit
          </button>
        </li>
      </ul>
      <h3>Hapet me anëtarësi aktive</h3>
      <ul className="pt-opens-later">
        <li>Votimet dhe konsultimet e Qendrës</li>
        <li>Idetë dhe propozimet për ekipin</li>
        <li>Mundësitë vullnetare</li>
        <li>Kartela digjitale e anëtarit</li>
      </ul>
      <small>Anëtarësimi nuk varet nga asnjë kontribut financiar.</small>
    </section>
  );
}

/** What the team has published for members of this Center. */
function Materials({ items }: { items: PublishedContent[] }) {
  const [all, setAll] = useState(false);
  const visible = all ? items : items.slice(0, HOME_ROWS);
  return (
    <section className="pt-card pt-materials" aria-labelledby="pt-materials-title">
      <div className="pt-head">
        <div>
          <h2 id="pt-materials-title">Materiale për anëtarët</h2>
        </div>
      </div>
      <ul className="pt-rows">
        {visible.map((item) => {
          const body = item.body?.trim() ?? "";
          return (
            <li key={item.id}>
              <h3>
                <ShellIcon name="document" size={18} />
                {item.title}
              </h3>
              {body.length > LONG_TEXT ? (
                <details>
                  <summary>Lexo materialin</summary>
                  <p>{body}</p>
                </details>
              ) : (
                body && <p>{body}</p>
              )}
              <small>Përditësuar më {formatDate(item.updated_at)}</small>
            </li>
          );
        })}
      </ul>
      {items.length > HOME_ROWS && (
        <button
          className="pt-btn"
          type="button"
          aria-expanded={all}
          onClick={() => setAll((value) => !value)}
        >
          {all ? "Shfaq më pak" : "Shfaq të gjitha materialet"}
        </button>
      )}
    </section>
  );
}
