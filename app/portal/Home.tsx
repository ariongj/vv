"use client";

import { FormEvent, type Ref, useEffect, useRef, useState } from "react";
import { FormField } from "../components/FormField";
import { SafeLink as Link } from "../components/SafeLink";
import { dateParts, formatDate, formatDateTime, formatNumber, formatTime } from "@/lib/format";
import { organizationUnit } from "@/lib/organization";
import { clearDraft, readDraft, writeDraft } from "./drafts";
import {
  ActivationRequest,
  activationInView,
  activationState,
  applicationState,
  errorText,
  initialsOf,
  isOpenPrivacyRequest,
  isPendingStatus,
  MemberAccount,
  plural,
  PortalData,
  PortalError,
  Problem,
  problemOf,
  privacyTypeLabel,
  PublishedContent,
  rsvpState,
  suggestionState,
  VotingData,
} from "./portal-data";
import type { PrivacyRequestType } from "./PrivacyRequestComposer";
import { Chip, Note, ProblemNote } from "./ui";

type Navigate = (module: string) => void;
type OpenRequest = (type: PrivacyRequestType, details?: string) => void;
/**
 * Sends the answer to a request for information. existing: the same text had already answered the latest request;
 * waiting: the application still waits all the same, so the text was not taken as the answer to the request open now.
 */
export type AnswerInformation = (details: string) => Promise<{ existing: boolean; waiting: boolean }>;

/** How many rows a list on the home screen shows before it points to its module. */
const HOME_ROWS = 3;
/** Material longer than this opens on request, so the home screen stays short. */
const LONG_TEXT = 220;
/** Opens /aktivizo on its form after a refusal, as its own "Provo me një numër tjetër" does. */
const ACTIVATE_AGAIN = "/aktivizo?numer=tjeter";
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
  onRequest,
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
  /** Opens a request to the team, for example a question about a decision. */
  onRequest: OpenRequest;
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
      <div className="pt-home-main">
        <Attention
          data={data}
          voting={voting}
          votingError={votingError}
          onNavigate={onNavigate}
          onOpenEvent={onOpenEvent}
          onRetryVoting={onRetryVoting}
        />
        <Upcoming data={data} onNavigate={onNavigate} onOpenEvent={onOpenEvent} />
        {member && <InProgress data={data} onNavigate={onNavigate} />}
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
  const { account, applicationHistory: history } = data;
  // An activation request waiting for its decision is this account's road into membership; a refused one
  // leaves the account free to try another number or to apply.
  const activation = activationInView(data);
  if (activation)
    return <ActivationStatus request={activation} email={email} onNavigate={onNavigate} onRequest={onRequest} />;
  if (!account)
    return (
      <section className="pt-card pt-home-status" aria-labelledby="pt-status-title">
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
  return (
    <section className="pt-card pt-home-status application-tracker" aria-labelledby="pt-status-title">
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

/**
 * An account that asked to link an existing membership: the request while a
 * person verifies it, or the refusal and the ways that stay open. While the
 * request waits, the data API refuses an application or a second request, so
 * neither is offered.
 */
function ActivationStatus({
  request,
  email,
  onNavigate,
  onRequest,
}: {
  request: ActivationRequest;
  email: string;
  onNavigate: Navigate;
  onRequest: OpenRequest;
}) {
  const waiting = request.status === "human_review";
  const state = activationState(request.status);
  const reason = request.review_reason?.trim();
  return (
    <section className="pt-card pt-home-status" aria-labelledby="pt-status-title">
      <div className="pt-chip-row">
        <span className="pt-eyebrow">Lidhja e anëtarësisë</span>
        <Chip tone={state.tone}>{state.label}</Chip>
      </div>
      <h2 id="pt-status-title">
        {waiting
          ? "Kërkesa jote për lidhjen e anëtarësisë është në verifikim."
          : "Kërkesa jote për lidhjen e anëtarësisë nuk u miratua."}
      </h2>
      {waiting ? (
        <p>
          Numri dhe emaili u përputhën me regjistrin e testimit. Lidhjen e miraton një person i autorizuar, jo
          një sistem automatik. Sapo të merret vendimi, merr njoftim këtu dhe portali hapet vetë.
        </p>
      ) : (
        <>
          <p>{reason || "Anëtarësia nuk u lidh me këtë llogari."}</p>
          <p>Mund të provosh me një numër tjetër anëtari ose të aplikosh për anëtarësim.</p>
        </>
      )}
      <dl className="pt-facts">
        <div>
          <dt>Numri i anëtarit</dt>
          <dd className="pt-reference">{request.member_number}</dd>
        </div>
        <div>
          <dt>Dërguar më</dt>
          <dd>{formatDate(request.created_at)}</dd>
        </div>
        {!waiting && request.updated_at ? (
          <div>
            <dt>Vendimi më</dt>
            <dd>{formatDate(request.updated_at)}</dd>
          </div>
        ) : null}
        <div>
          <dt>Referenca e kërkesës</dt>
          <dd className="pt-reference">{request.reference_number}</dd>
        </div>
      </dl>
      <div className="pt-actions">
        {waiting ? (
          <>
            <Link className="pt-btn" href="/aktivizo">
              Hap kërkesën
            </Link>
            <button className="pt-link" type="button" onClick={() => onNavigate("notifications")}>
              Shiko njoftimet
            </button>
          </>
        ) : (
          <>
            <Link className="button" href={ACTIVATE_AGAIN}>
              Provo me një numër tjetër
            </Link>
            <Link className="pt-btn" href="/apliko">
              Fillo aplikimin
            </Link>
            <button className="pt-link" type="button" onClick={() => onRequest("contact")}>
              Bëj një pyetje
            </button>
          </>
        )}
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

/** subject names the thing the action concerns, for the button's accessible name. */
type Task = { key: string; title: string; subject: string; meta: string; action: string; run: () => void };

/** Things that wait for the person: open ballots and unread messages. */
function Attention({
  data,
  voting,
  votingError,
  onNavigate,
  onOpenEvent,
  onRetryVoting,
}: {
  data: PortalData;
  voting: VotingData | null;
  votingError: PortalError | null;
  onNavigate: Navigate;
  onOpenEvent: (eventId: string) => void;
  onRetryVoting: () => Promise<unknown>;
}) {
  const [retrying, setRetrying] = useState(false);
  const card = useRef<HTMLElement>(null);
  const member = data.hasActiveMembership;
  // Without the list the home cannot know whether a vote is open, so it says
  // that instead of reporting that nothing waits.
  const votingUnknown = member && !voting && Boolean(votingError);
  const unread = data.notifications.filter((item) => !item.read_at);
  // The vote that closes first comes first.
  const openPolls = member
    ? (voting?.polls ?? [])
        .filter((poll) => poll.status === "open" && !poll.has_voted)
        .sort((a, b) => a.closes_at - b.closes_at)
    : [];
  const promoted = data.events.filter(
    (event) => data.rsvps.find((item) => item.event_id === event.id)?.status === "waitlist",
  );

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
    ...openPolls.slice(0, HOME_ROWS).map((poll) => ({
      key: `poll-${poll.id}`,
      title: `Voto: ${poll.title}`,
      subject: poll.title,
      meta: `Votimi mbyllet më ${formatDateTime(poll.closes_at, "short")}.`,
      action: "Voto",
      run: () => onNavigate("voting"),
    })),
    ...(openPolls.length > HOME_ROWS
      ? [
          {
            key: "polls-more",
            title: "Ke edhe votime të tjera të hapura",
            subject: "votimet e tjera të hapura",
            meta: "Të gjitha i gjen te votimet dhe konsultimet.",
            action: "Shiko votimet",
            run: () => onNavigate("voting"),
          },
        ]
      : []),
    ...(unread.length
      ? [
          {
            key: "unread",
            title: `${unread.length} ${plural(unread.length, "njoftim i palexuar", "njoftime të palexuara")}`,
            subject: plural(unread.length, "njoftimi i palexuar", "njoftimet e palexuara"),
            meta: `Më i fundit: ${unread[0].title}`,
            action: "Lexo njoftimet",
            run: () => onNavigate("notifications"),
          },
        ]
      : []),
    ...promoted.slice(0, 1).map((event) => ({
      key: `wait-${event.id}`,
      title: `Je në listën e pritjes: ${event.title}`,
      subject: event.title,
      meta: "Nëse lirohet një vend, regjistrimi konfirmohet vetë dhe merr njoftim.",
      action: "Shiko ngjarjen",
      run: () => onOpenEvent(event.id),
    })),
  ];

  // Without an application the next step, applying or the activation request, is said in the card above.
  if (!tasks.length && !votingUnknown && !data.account) return null;
  return (
    <section className="pt-card pt-attention" aria-labelledby="pt-attention-title" ref={card}>
      <div className="pt-head">
        <div>
          <h2 id="pt-attention-title" tabIndex={-1}>
            Kërkon vëmendjen tënde
          </h2>
          <p>
            {member
              ? "Votimet e hapura dhe mesazhet që nuk i ke lexuar ende."
              : "Mesazhet që nuk i ke lexuar ende dhe vendet në listën e pritjes."}
          </p>
        </div>
      </div>
      {tasks.length || votingUnknown ? (
        <ul className="pt-tasks">
          {votingUnknown && (
            <li className="pt-task-failed">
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
          <span aria-hidden="true">✓</span>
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

/** The next events for this account, each with the person's own registration. */
function Upcoming({
  data,
  onNavigate,
  onOpenEvent,
}: {
  data: PortalData;
  onNavigate: Navigate;
  onOpenEvent: (eventId: string) => void;
}) {
  const events = data.events.slice(0, HOME_ROWS);
  return (
    <section className="pt-card" aria-labelledby="pt-upcoming-title">
      <div className="pt-head">
        <div>
          <h2 id="pt-upcoming-title">Takimet e ardhshme</h2>
          <p>Ngjarjet e publikuara për ty, nga më e afërta.</p>
        </div>
        {data.events.length > 0 && (
          <button className="pt-btn" type="button" onClick={() => onNavigate("events")}>
            Të gjitha ngjarjet
          </button>
        )}
      </div>
      {events.length ? (
        <ul className="pt-rows pt-agenda">
          {events.map((event) => {
            const parts = dateParts(event.event_date);
            const state = rsvpState(data.rsvps.find((item) => item.event_id === event.id)?.status);
            return (
              <li key={event.id}>
                <time dateTime={new Date(event.event_date).toISOString()}>
                  <strong>{parts?.day ?? "—"}</strong>
                  <span>{parts?.monthShort}</span>
                </time>
                <div>
                  <strong>{event.title}</strong>
                  <p>
                    {parts ? `${parts.weekdayName}, ora ${formatTime(event.event_date)}` : ""}
                    {event.location?.trim() ? ` · ${event.location.trim()}` : ""}
                  </p>
                </div>
                {state ? (
                  <Chip tone={state.tone}>{state.label}</Chip>
                ) : (
                  <button
                    className="pt-link"
                    type="button"
                    aria-label={`Regjistrohu: ${event.title}`}
                    onClick={() => onOpenEvent(event.id)}
                  >
                    Regjistrohu
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="empty-state">
          <strong>Nuk ka takime të publikuara për ty.</strong>
          <p>Sapo Qendra jote ose niveli kombëtar të publikojë një ngjarje, e gjen këtu dhe merr njoftim.</p>
        </div>
      )}
    </section>
  );
}

/** What the person has sent and the team is still handling. */
function InProgress({ data, onNavigate }: { data: PortalData; onNavigate: Navigate }) {
  const requests = data.privacyRequests.filter((item) => isOpenPrivacyRequest(item.status));
  const ideas = data.suggestions.filter((item) => !["completed", "closed"].includes(item.status));
  if (!requests.length && !ideas.length) return null;
  return (
    <section className="pt-card" aria-labelledby="pt-progress-title">
      <div className="pt-head">
        <div>
          <h2 id="pt-progress-title">Në trajtim nga ekipi</h2>
          <p>Ajo që ke dërguar dhe ku ndodhet tani.</p>
        </div>
      </div>
      <ul className="pt-rows pt-progress">
        {requests.slice(0, HOME_ROWS).map((request) => (
          <li key={request.id}>
            <div>
              <strong>{privacyTypeLabel(request.request_type)}</strong>
              <p>
                {request.due_at
                  ? `Përgjigjja pritet deri më ${formatDate(request.due_at)}.`
                  : `Dërguar më ${formatDate(request.created_at)}.`}
              </p>
            </div>
            <button
              className="pt-link"
              type="button"
              aria-label={`Shiko kërkesën: ${privacyTypeLabel(request.request_type)}`}
              onClick={() => onNavigate("privacy")}
            >
              Shiko kërkesën
            </button>
          </li>
        ))}
        {ideas.slice(0, HOME_ROWS).map((idea) => {
          const state = suggestionState(idea.status);
          return (
            <li key={idea.id}>
              <div>
                <strong>{idea.title}</strong>
                <p>Ide e dërguar më {formatDate(idea.created_at ?? idea.updated_at)}.</p>
              </div>
              <Chip tone={state.tone}>{state.label}</Chip>
            </li>
          );
        })}
      </ul>
      {ideas.length > 0 && (
        <button className="pt-link" type="button" onClick={() => onNavigate("ideas")}>
          Shiko idetë e tua
        </button>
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
      <span className="pt-eyebrow">Qendra jote</span>
      <h2 id="pt-affiliation-title">{center}</h2>
      <p className="pt-affiliation-point">
        {point ?? "Pika caktohet pasi një person ta verifikojë aplikimin."}
      </p>
      <p>Sheh ngjarjet, njoftimet dhe votimet e nivelit kombëtar, të Qendrës dhe të Pikës tënde.</p>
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
        <span>Kartelë anëtari</span>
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

function Shortcuts({ onNavigate }: { onNavigate: Navigate }) {
  const links = [
    ["ideas", "Dërgo një ide", "Propozo një përmirësim për Qendrën ose lagjen."],
    ["volunteer", "Shpreh interes vullnetar", "Shiko ku mund të ndihmosh."],
    ["contributions", "Kontributet", "Historia dhe dokumentet e tua."],
    ["privacy", "Profili dhe privatësia", "Të dhënat, preferencat dhe kërkesat e tua."],
  ];
  return (
    <nav className="pt-card pt-shortcuts" aria-labelledby="pt-shortcuts-title">
      <h2 id="pt-shortcuts-title">Shko te</h2>
      <ul>
        {links.map(([target, label, hint]) => (
          <li key={target}>
            <button type="button" onClick={() => onNavigate(target)}>
              <strong>{label}</strong>
              <span>{hint}</span>
            </button>
          </li>
        ))}
      </ul>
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
            Regjistrohu në ngjarjet që nuk kërkojnë anëtarësi
          </button>
        </li>
        <li>
          <button className="pt-link" type="button" onClick={() => onNavigate("notifications")}>
            Lexo njoftimet për anëtarësimin tënd
          </button>
        </li>
        <li>
          <button className="pt-link" type="button" onClick={() => onNavigate("privacy")}>
            Menaxho preferencat dhe kërkesat e privatësisë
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
          <p>Udhëzues dhe njoftime të publikuara nga ekipi për Qendrën tënde.</p>
        </div>
      </div>
      <ul className="pt-rows">
        {visible.map((item) => {
          const body = item.body?.trim() ?? "";
          return (
            <li key={item.id}>
              <h3>{item.title}</h3>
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
