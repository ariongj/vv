"use client";

import type { KeyboardEvent } from "react";
import { Art, eventArt } from "../components/Art";
import { PLACE_LATER } from "@/lib/event-calendar";
import { formatDate, formatNumber, formatTime } from "@/lib/format";
import { organizationUnit } from "@/lib/organization";
import { CalendarLink } from "./CalendarLink";
import {
  CancelledEvent,
  eventAudience,
  MemberEvent,
  placesLeft,
  plural,
  rsvpState,
  UNDER_WAY_MS,
} from "./portal-data";
import { Chip, Note, ProblemNote } from "./ui";

/**
 * What came of a change to a registration; calendar: the note offers to add the meeting to a calendar; announced:
 * the events already said it in a region of their own, so the note under the row is not read out a second time.
 */
export type Outcome = {
  tone: "success" | "warning" | "error";
  message: string;
  signedOut?: boolean;
  calendar?: boolean;
  announced?: boolean;
};

/** With this many places left or fewer, the row says so before the member registers. */
export const FEW_PLACES = 5;
/** What happens on the waiting list, said next to the button that leads there. */
export const WAITLIST_HINT = "Nëse lirohet një vend, regjistrimi konfirmohet vetë dhe merr njoftim.";
/** The outcome when a registration lands on the waiting list, also after the screen showed free places. */
export const WAITLISTED_MESSAGE =
  "Vendet janë plotësuar, prandaj je në listën e pritjes. Nëse lirohet një vend, regjistrimi konfirmohet vetë dhe merr njoftim në portal.";

/** The outcome of a registration that holds a place, with the way to the member's own calendar. */
export const CONFIRMED_OUTCOME: Outcome = {
  tone: "success",
  message: "Pjesëmarrja jote u konfirmua. Shtoje në kalendarin tënd që të mos e harrosh.",
  calendar: true,
};

/** Who organises an event, as the console names the unit. */
export const organizerOf = (event: Pick<MemberEvent, "target_unit_id">) =>
  organizationUnit(event.target_unit_id || "national")?.name ?? "";

const placeOf = (event: Pick<MemberEvent, "location">) => event.location?.trim() || PLACE_LATER;

/**
 * When an event takes place, "e martë, 22 dhjetor 2026, ora 18:00". It follows the title in the name of a row's
 * action, so two meetings with the same title are told apart by their day and time.
 */
export const eventWhen = (event: Pick<MemberEvent, "event_date">) =>
  `${formatDate(event.event_date, "weekday")}, ora ${formatTime(event.event_date)}`;

/**
 * The picture of an event beside its time, small in the list. muted: a meeting cancelled or over, shown in grey.
 * eager: the first picture of the view.
 */
function EventMedia({
  event,
  muted = false,
  eager = false,
}: {
  event: Pick<MemberEvent, "title" | "event_date">;
  muted?: boolean;
  eager?: boolean;
}) {
  return (
    <div className={muted ? "pt-event-media is-muted" : "pt-event-media"}>
      <Art name={eventArt(event.title)} className="pt-thumb" eager={eager} sizes="72px" />
      <time className="pt-event-time" dateTime={new Date(event.event_date).toISOString()}>
        {formatTime(event.event_date)}
      </time>
    </div>
  );
}

/**
 * How full a meeting is, as a slim bar and the places still free. Only where the server counts the places taken;
 * the count says nothing of who took them.
 */
function PlacesBar({ event }: { event: Pick<MemberEvent, "capacity" | "going_count"> }) {
  const left = placesLeft(event);
  if (left === null || !event.capacity) return null;
  const taken = Math.min(100, Math.round(((event.capacity - left) / event.capacity) * 100));
  return (
    <div className={left === 0 ? "pt-places is-full" : "pt-places"}>
      <span className="pt-places-bar" aria-hidden="true">
        <span style={{ width: `${taken}%` }} />
      </span>
      <small>
        {left === 0
          ? "Asnjë vend i lirë"
          : `${formatNumber(left)} ${plural(left, "vend i lirë", "vende të lira")} nga ${formatNumber(event.capacity)}`}
      </small>
    </div>
  );
}

/** The facts of an event, shown under "Detajet"; places only while they can still be taken. */
function EventFacts({ event, places = true }: { event: MemberEvent; places?: boolean }) {
  const organizer = organizerOf(event);
  const left = placesLeft(event);
  return (
    <dl>
      <div>
        <dt>Kur</dt>
        <dd>{eventWhen(event)}</dd>
      </div>
      <div>
        <dt>Ku</dt>
        <dd>{placeOf(event)}</dd>
      </div>
      {organizer && (
        <div>
          <dt>Organizon</dt>
          <dd>{organizer}</dd>
        </div>
      )}
      {places && (
        <div>
          <dt>Vende gjithsej</dt>
          <dd>{formatNumber(event.capacity)}</dd>
        </div>
      )}
      {places && left !== null && (
        <div>
          <dt>Vende të lira</dt>
          <dd>{formatNumber(left)}</dd>
        </div>
      )}
    </dl>
  );
}

/**
 * One event in the agenda or under a day of the calendar: its time, its state
 * in chips, the title and place, the action, and the details on request.
 */
export function EventRow({
  event,
  status,
  now,
  isNew,
  busy,
  locked,
  confirming,
  outcome,
  detailsOpen,
  eager = false,
  rowRef,
  onRegister,
  onAskCancel,
  onKeep,
  onCancel,
  onEscape,
  onToggleDetails,
}: {
  event: MemberEvent;
  /** The member's own registration: going, waitlist, or nothing. */
  status: string;
  now: number;
  /** Published since the member last left the events. */
  isNew: boolean;
  /** This row's registration is being stored. */
  busy: boolean;
  /** Another row's registration is being stored. */
  locked: boolean;
  /** The cancellation waits for the member's confirmation. */
  confirming: boolean;
  outcome?: Outcome;
  detailsOpen: boolean;
  /** The first picture of the view: fetched at once. */
  eager?: boolean;
  rowRef: (node: HTMLLIElement | null) => void;
  onRegister: () => void;
  onAskCancel: () => void;
  onKeep: () => void;
  onCancel: () => void;
  /** Escape in the confirmation keeps the registration. */
  onEscape: (keyEvent: KeyboardEvent) => void;
  onToggleDetails: (open: boolean) => void;
}) {
  const going = status === "going";
  const waiting = status === "waitlist";
  // Registration closes at the start; for four hours after it the meeting is under way and stays listed.
  const closed = event.event_date <= now;
  const underWay = closed && now < event.event_date + UNDER_WAY_MS;
  const state = rsvpState(status);
  const left = placesLeft(event);
  const full = left === 0;
  const organizer = organizerOf(event);
  const place = placeOf(event);
  const description = event.description?.trim();
  // A registration cancelled earlier can be made again.
  const register = full
    ? "Hyr në listën e pritjes"
    : status === "cancelled"
      ? "Regjistrohu sërish"
      : "Regjistrohu";
  const hintId = `pt-event-hint-${event.id}`;
  // The title and the time name the event in each action's name; the visible word of the action begins it.
  const named = `${event.title}, ${eventWhen(event)}`;
  return (
    <li
      className={`pt-card pt-event${going ? " is-going" : ""}${detailsOpen ? " is-open" : ""}`}
      ref={rowRef}
    >
      {/* With its details open, the event opens under its picture, wide; closed, the picture sits by the time. */}
      {detailsOpen && (
        <Art
          name={eventArt(event.title)}
          className="pt-event-cover"
          eager={eager}
          sizes="(max-width: 760px) 100vw, 960px"
        />
      )}
      <EventMedia event={event} eager={eager && !detailsOpen} />
      <div className="pt-event-body">
        <div className="pt-chip-row">
          {state && <Chip tone={state.tone}>{state.label}</Chip>}
          <Chip>{eventAudience(event)}</Chip>
          {!going && !closed && left !== null && left <= FEW_PLACES && (
            <Chip tone={full ? "warning" : "neutral"}>
              {full ? "Vendet janë plotësuar" : "Kanë mbetur pak vende"}
            </Chip>
          )}
          {isNew && <Chip tone="accent">E re</Chip>}
          {underWay ? <Chip>Po zhvillohet</Chip> : closed && <Chip>Regjistrimet janë mbyllur</Chip>}
        </div>
        <h4>{event.title}</h4>
        <p className="pt-event-meta">
          {place}
          {organizer ? ` · Organizon ${organizer}` : ""}
        </p>
        {!closed && <PlacesBar event={event} />}
      </div>
      {/* Once the meeting has started there is nothing to change, so only an outcome is left to say. */}
      {(!closed || outcome) && (
        <div className="pt-event-action">
          {outcome &&
            (outcome.tone === "error" ? (
              <ProblemNote
                problem={{ message: outcome.message, signedOut: Boolean(outcome.signedOut) }}
                module="events"
              />
            ) : (
              <Note tone={outcome.tone} quiet={outcome.announced}>
                {outcome.message}
                {outcome.calendar && going && !closed && (
                  <div className="pt-actions pt-note-actions">
                    <CalendarLink event={event} />
                  </div>
                )}
              </Note>
            ))}
          {closed ? null : confirming ? (
            <div className="pt-confirm" role="group" aria-label="Konfirmo anulimin">
              <p>
                {waiting
                  ? "Të të heqim nga lista e pritjes? Nëse regjistrohesh sërish, hyn në fund të listës."
                  : "Ta anulojmë regjistrimin tënd? Vendi i kalon personit të radhës në listën e pritjes."}
              </p>
              <div className="pt-actions">
                <button
                  className="pt-btn"
                  type="button"
                  data-focus="keep"
                  disabled={busy}
                  onKeyDown={onEscape}
                  onClick={onKeep}
                >
                  {waiting ? "Qëndro në listë" : "Mbaje regjistrimin"}
                </button>
                <button
                  className="pt-btn pt-btn-danger"
                  type="button"
                  data-focus="action"
                  aria-disabled={busy}
                  onKeyDown={onEscape}
                  onClick={onCancel}
                >
                  {busy ? "Duke anuluar…" : waiting ? "Po, më hiq" : "Po, anuloje"}
                </button>
              </div>
            </div>
          ) : going || waiting ? (
            <button
              className="pt-btn"
              type="button"
              data-focus="action"
              disabled={locked}
              aria-label={`${waiting ? "Hiq nga lista e pritjes" : "Anulo regjistrimin"}: ${named}`}
              onClick={onAskCancel}
            >
              {waiting ? "Hiq nga lista e pritjes" : "Anulo regjistrimin"}
            </button>
          ) : (
            <>
              <button
                className="button"
                type="button"
                data-focus="action"
                disabled={locked}
                aria-disabled={busy}
                aria-label={`${register}: ${named}`}
                aria-describedby={full ? hintId : undefined}
                onClick={onRegister}
              >
                {busy ? "Duke regjistruar…" : register}
              </button>
              {full && (
                <p className="pt-event-hint" id={hintId}>
                  {WAITLIST_HINT}
                </p>
              )}
            </>
          )}
        </div>
      )}
      <details
        className="pt-event-details"
        open={detailsOpen}
        onToggle={(toggle) => onToggleDetails(toggle.currentTarget.open)}
      >
        <summary>
          Detajet<span className="sr-only">: {event.title}</span>
        </summary>
        {description && <p className="pt-event-text">{description}</p>}
        <EventFacts event={event} />
        {(going || waiting) && !closed && (
          <div className="pt-event-calendar">
            <CalendarLink event={event} />
          </div>
        )}
      </details>
    </li>
  );
}

/**
 * A meeting the member was registered or waiting for that the organiser
 * cancelled: the reason they gave, the way to mark it in the member's own
 * calendar, and the way to the meetings still on.
 */
export function CancelledEventRow({
  event,
  rowRef,
  onShowOthers,
}: {
  event: CancelledEvent;
  rowRef: (node: HTMLLIElement | null) => void;
  /** Opens the meetings still coming. */
  onShowOthers: () => void;
}) {
  const organizer = organizerOf(event);
  const reason = event.cancel_reason?.trim();
  return (
    <li className="pt-card pt-event is-cancelled" ref={rowRef}>
      <EventMedia event={event} muted />
      <div className="pt-event-body">
        <div className="pt-chip-row">
          <Chip tone="warning">U anulua</Chip>
          <Chip>{eventAudience(event)}</Chip>
        </div>
        <h4>{event.title}</h4>
        <p className="pt-event-meta">
          {placeOf(event)}
          {organizer ? ` · Organizon ${organizer}` : ""}
        </p>
        {reason && <p className="pt-event-reason">Arsyeja e organizatorit: {reason}</p>}
      </div>
      <div className="pt-event-action">
        <div className="pt-actions">
          <CalendarLink event={event} cancelled />
          <button className="pt-btn" type="button" data-focus="action" onClick={onShowOthers}>
            Shiko takimet e tjera
          </button>
        </div>
        <p className="pt-event-hint">
          Nëse e ke shtuar në kalendar, disa kalendarë e shënojnë si të anuluar; në të tjerët fshije me dorë.
        </p>
      </div>
    </li>
  );
}

/**
 * A meeting that has taken place and the member was registered for. Attendance
 * is not recorded, so the row claims nothing beyond the registration.
 */
export function PastEventRow({
  event,
  detailsOpen,
  rowRef,
  onToggleDetails,
}: {
  event: MemberEvent;
  detailsOpen: boolean;
  rowRef: (node: HTMLLIElement | null) => void;
  onToggleDetails: (open: boolean) => void;
}) {
  const description = event.description?.trim();
  return (
    <li className="pt-card pt-event is-past" ref={rowRef}>
      <EventMedia event={event} muted />
      <div className="pt-event-body">
        <div className="pt-chip-row">
          <Chip>Ishe regjistruar</Chip>
        </div>
        <h3>{event.title}</h3>
        <p className="pt-event-meta">
          {formatDate(event.event_date, "weekday")} · {placeOf(event)}
        </p>
      </div>
      <details
        className="pt-event-details"
        open={detailsOpen}
        onToggle={(toggle) => onToggleDetails(toggle.currentTarget.open)}
      >
        {/* A past meeting has nothing to change; an address or a notice that points to it lands on its details. */}
        <summary data-focus="action">
          Detajet<span className="sr-only">: {event.title}</span>
        </summary>
        {description && <p className="pt-event-text">{description}</p>}
        <EventFacts event={event} places={false} />
      </details>
    </li>
  );
}
