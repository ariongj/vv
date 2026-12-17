"use client";

import { useEffect, useRef, useState } from "react";
import { SafeLink as Link } from "../components/SafeLink";
import { ShellIcon, type ShellIconName } from "../components/ShellIcon";
import { formatDate } from "@/lib/format";
import { privacyDeadline } from "@/lib/privacy-deadline";
import {
  ActivationRequest,
  isOpenPrivacyRequest,
  MemberAccount,
  PrivacyNote,
  PrivacyRequest,
  privacyState,
  privacyTypeLabel,
} from "./portal-data";
import { PRIVACY_ANSWER_DAYS, PrivacyRequestType } from "./PrivacyRequestComposer";
import { Chip, EmptyState, Note, useNow } from "./ui";

/** The data API keeps at most this many open privacy requests per account. */
const OPEN_REQUEST_LIMIT = 5;

/**
 * Where focus goes when the module opens. action: back from the request form,
 * the button that opened it; requests: the list, with the request just sent
 * marked new; row: one request opened from another screen, brought into view;
 * list: the list of sent requests.
 */
export type RequestsFocus =
  | { kind: "action"; type: PrivacyRequestType }
  | { kind: "requests"; reference: string }
  | { kind: "row"; reference: string }
  | { kind: "list" }
  | null;

export const REQUEST_ACTIONS: { type: PrivacyRequestType; title: string; hint: string }[] = [
  {
    type: "export",
    title: "Kërko një kopje të të dhënave",
    hint: "Ekipi përgatit kopjen dhe të njofton kur është gati.",
  },
  {
    type: "correction",
    title: "Kërko korrigjim",
    hint: "Për një të dhënë të pasaktë ose që mungon.",
  },
  {
    type: "contact",
    title: "Bëj një pyetje për privatësinë",
    hint: "E lexon vetëm ekipi i autorizuar i privatësisë.",
  },
  {
    type: "withdrawal",
    title: "Tërhiqu nga anëtarësimi",
    hint: "Kërkesë që e shqyrton një person; asgjë nuk fshihet menjëherë.",
  },
];

/**
 * Whether the answer is awaited by its deadline or the deadline has passed, by the rule the console uses.
 * Nothing for a request no longer waiting: completed, or with restricted processing.
 */
export function requestDeadline(
  request: Pick<PrivacyRequest, "status" | "due_at">,
  now: number,
): "due" | "overdue" | null {
  if (!request.due_at) return null;
  const { kind } = privacyDeadline(request.status, request.due_at, now);
  return kind === "overdue" ? "overdue" : kind === "current" ? "due" : null;
}

/** The drawing for a kind of request, the same on the home and here. */
export function requestIcon(type: string): ShellIconName {
  return type === "export"
    ? "download"
    : type === "correction"
      ? "pencil"
      : type === "withdrawal"
        ? "logout"
        : "chat";
}

/** What the team wrote to the member about one request, newest first. */
export function teamMessages(notes: PrivacyNote[], requestId: string) {
  return notes
    .filter((note) => note.request_id === requestId && note.body.trim())
    .sort((a, b) => b.created_at - a.created_at);
}

/** One place to make a request to the team and to follow each one to its answer. */
export function Requests({
  account,
  requests,
  notes,
  activation = null,
  focus,
  onFocused,
  onRequest,
}: {
  account: MemberAccount | null;
  requests: PrivacyRequest[];
  /** The account's request to link an existing membership; listed while a person checks it. */
  activation?: ActivationRequest | null;
  notes: PrivacyNote[];
  focus: RequestsFocus;
  /** Called once the focus asked for has been given, so it is given only once. */
  onFocused?: () => void;
  /** Opens the request form. */
  onRequest: (type: PrivacyRequestType) => void;
}) {
  const now = useNow();
  const actions = useRef(new Map<PrivacyRequestType, HTMLButtonElement>());
  const actionsHeading = useRef<HTMLHeadingElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const rows = useRef(new Map<string, HTMLLIElement>());
  // The request just sent, or the one opened from another screen, stays marked while the module is open,
  // after the pointer itself is spent.
  const [shownFocus, setShownFocus] = useState(focus);
  const [marked, setMarked] = useState(() => markOf(focus));
  if (focus !== shownFocus) {
    setShownFocus(focus);
    const next = markOf(focus);
    if (next) setMarked(next);
  }
  const openCount = requests.filter((item) => isOpenPrivacyRequest(item.status)).length;
  // The home lists a request to link a membership among the member's requests; it is here too, read only.
  const checking = activation?.status === "human_review" ? activation : null;
  const atLimit = openCount >= OPEN_REQUEST_LIMIT;

  // After the shell has focused the module heading, focus goes where the person was or was sent: the button that
  // opened the form, the list that now holds the new request, or the one request a notice or the home named.
  useEffect(() => {
    if (!focus) return;
    const timer = window.setTimeout(() => {
      onFocused?.();
      if (focus.kind === "action") {
        const button = actions.current.get(focus.type);
        if (button && !button.disabled) button.focus();
        else actionsHeading.current?.focus();
      } else if (focus.kind === "row" && rows.current.has(focus.reference)) {
        const row = rows.current.get(focus.reference);
        row?.scrollIntoView({ block: "center" });
        row?.focus({ preventScroll: true });
      } else listHeading.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [focus, onFocused]);

  return (
    <div className="pt-requests-module">
      <section className="pt-card pt-requests-make" aria-labelledby="pt-requests-make-title">
        <div className="pt-head">
          <div>
            <h2 id="pt-requests-make-title" ref={actionsHeading} tabIndex={-1}>
              Bëj një kërkesë
            </h2>
            <p className="pt-promise">
              <ShellIcon name="clock" size={18} />
              Një person i ekipit të privatësisë përgjigjet brenda {PRIVACY_ANSWER_DAYS} ditësh.
            </p>
          </div>
        </div>
        {atLimit && (
          <Note tone="warning" quiet>
            Ke {OPEN_REQUEST_LIMIT} kërkesa në shqyrtim, sa lejohen njëkohësisht. Një kërkesë e re hapet sapo
            ekipi t’i përgjigjet njërës prej tyre.
          </Note>
        )}
        <ul className="pt-request-actions">
          {/* Correcting or withdrawing needs an application to act on. */}
          {REQUEST_ACTIONS.filter(
            (action) => account || (action.type !== "correction" && action.type !== "withdrawal"),
          ).map((action) => (
            <li key={action.type}>
              <button
                type="button"
                disabled={atLimit}
                ref={(node) => {
                  if (node) actions.current.set(action.type, node);
                  else actions.current.delete(action.type);
                }}
                onClick={() => onRequest(action.type)}
              >
                <span className="pt-request-icon" aria-hidden="true">
                  <ShellIcon name={requestIcon(action.type)} size={22} />
                </span>
                <strong>{action.title}</strong>
                <span>{action.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="pt-card pt-requests-sent" aria-labelledby="pt-requests-title">
        <div className="pt-head">
          <div>
            <h2 id="pt-requests-title" ref={listHeading} tabIndex={-1}>
              Kërkesat e dërguara
            </h2>
          </div>
        </div>
        {requests.length || checking ? (
          <ul className="pt-rows pt-requests">
            {checking && <ActivationRow activation={checking} />}
            {requests.map((request) => (
              <RequestRow
                key={request.id}
                request={request}
                messages={teamMessages(notes, request.id)}
                now={now}
                mark={marked?.reference === request.reference_number ? marked.how : null}
                rowRef={(node) => {
                  if (node) rows.current.set(request.reference_number, node);
                  else rows.current.delete(request.reference_number);
                }}
              />
            ))}
          </ul>
        ) : (
          <EmptyState
            art="aplikimi"
            title="Nuk ke dërguar ende asnjë kërkesë."
            note="Kur dërgon një kërkesë, këtu shfaqen referenca, statusi, afati dhe përgjigjja e ekipit."
          />
        )}
      </section>
    </div>
  );
}

/** The request to link an existing membership while a person checks it: its reference, its state and its page. */
function ActivationRow({ activation }: { activation: ActivationRequest }) {
  return (
    <li className="pt-request-activation">
      <span className="pt-request-icon" aria-hidden="true">
        <ShellIcon name="idcard" size={20} />
      </span>
      <div className="pt-chip-row">
        <strong>Kërkesa për aktivizim të anëtarësisë</strong>
        <Chip tone="warning">Në verifikim</Chip>
      </div>
      <dl>
        <div>
          <dt>Referenca</dt>
          <dd className="pt-reference">{activation.reference_number}</dd>
        </div>
        <div>
          <dt>Dërguar më</dt>
          <dd>{formatDate(activation.created_at)}</dd>
        </div>
      </dl>
      <p>
        Një person i administratës krahason të dhënat me regjistrin. Vendimin e sheh në përmbledhje dhe te
        njoftimet.
      </p>
      <Link className="pt-link" href="/aktivizo">
        Shiko kërkesën për aktivizim
      </Link>
    </li>
  );
}

/** new: the request was just sent; opened: another screen pointed to it. */
function markOf(focus: RequestsFocus): { reference: string; how: "new" | "opened" } | null {
  if (focus?.kind === "requests") return { reference: focus.reference, how: "new" };
  if (focus?.kind === "row") return { reference: focus.reference, how: "opened" };
  return null;
}

/** One sent request: its state, its deadline, the team's latest message and what came before it. */
function RequestRow({
  request,
  messages,
  now,
  mark,
  rowRef,
}: {
  request: PrivacyRequest;
  messages: PrivacyNote[];
  now: number;
  mark: "new" | "opened" | null;
  rowRef: (node: HTMLLIElement | null) => void;
}) {
  const state = privacyState(request.status);
  const deadline = requestDeadline(request, now);
  const details = request.details?.trim();
  const [latest, ...earlier] = messages;
  return (
    <li
      className={mark === "new" ? "is-new" : mark === "opened" ? "is-focused" : undefined}
      tabIndex={-1}
      ref={rowRef}
    >
      <span className="pt-request-icon" aria-hidden="true">
        <ShellIcon name={requestIcon(request.request_type)} size={20} />
      </span>
      <div className="pt-chip-row">
        <strong>{privacyTypeLabel(request.request_type)}</strong>
        <Chip tone={state.tone}>{state.label}</Chip>
        {deadline === "overdue" && <Chip tone="warning">Afati kaloi</Chip>}
        {mark === "new" && <Chip tone="success">E re</Chip>}
      </div>
      <dl>
        <div>
          <dt>Referenca</dt>
          <dd className="pt-reference">{request.reference_number}</dd>
        </div>
        <div>
          <dt>Dërguar më</dt>
          <dd>{formatDate(request.created_at)}</dd>
        </div>
        {deadline === "due" && request.due_at ? (
          <div>
            <dt>Përgjigjja pritet deri më</dt>
            <dd>{formatDate(request.due_at)}</dd>
          </div>
        ) : deadline === "overdue" && request.due_at ? (
          <div>
            <dt>Afati ishte më</dt>
            <dd>{formatDate(request.due_at)}</dd>
          </div>
        ) : request.updated_at && request.updated_at !== request.created_at ? (
          <div>
            <dt>Ndryshimi i fundit</dt>
            <dd>{formatDate(request.updated_at)}</dd>
          </div>
        ) : null}
      </dl>
      {deadline === "overdue" && (
        <p className="pt-request-late">
          {latest ? "" : "Ekipi ende nuk është përgjigjur. "}Afati ka kaluar; kërkesa mbetet e hapur te ekipi
          i privatësisë.
        </p>
      )}
      {latest && (
        // The team's answer is what the member came back for, so it starts open.
        <details className="pt-request-answer" open>
          <summary>Përgjigjja e ekipit, më {formatDate(latest.created_at)}</summary>
          <p>{latest.body.trim()}</p>
        </details>
      )}
      {earlier.length > 0 && (
        <details className="pt-request-history">
          <summary>Historia e kërkesës</summary>
          <ul>
            {earlier.map((note) => (
              <li key={`${note.created_at}-${note.kind}-${note.body.length}`}>
                <time dateTime={new Date(note.created_at).toISOString()}>{formatDate(note.created_at)}</time>
                <p>{note.body.trim()}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
      {details && (
        <details>
          <summary>Shiko përshkrimin</summary>
          <p>{details}</p>
        </details>
      )}
    </li>
  );
}
