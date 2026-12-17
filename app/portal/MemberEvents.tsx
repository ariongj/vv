"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { downloadText } from "@/lib/download-text";
import { eventsCalendar } from "@/lib/event-calendar";
import { dayHeading, dayKey, formatDate } from "@/lib/format";
import {
  addMonths,
  groupByDay,
  kosovoOffsetMinutes,
  monthGrid,
  monthKeyHeading,
  monthOf,
  monthParts,
  WEEKDAYS,
} from "./calendar-model";
import {
  CancelledEventRow,
  CONFIRMED_OUTCOME,
  EventRow,
  organizerOf,
  type Outcome,
  PastEventRow,
  WAITLISTED_MESSAGE,
} from "./EventRow";
import { ShellIcon } from "../components/ShellIcon";
import { CancelledEvent, MemberEvent, problemOf, Rsvp } from "./portal-data";
import { EmptyState, Note, useNow } from "./ui";

type View = "upcoming" | "calendar" | "mine";
/** The ways to look at the events: all coming ones by day, the month, and the member's own registrations. */
const VIEWS: [View, string][] = [
  ["upcoming", "Në vijim"],
  ["calendar", "Kalendari"],
  ["mine", "Regjistrimet e mia"],
];
/**
 * What a phone shows in place of a long name, so the views keep to one line from 360px wide. Only one of the two
 * names is shown at a time, so the button's name is always the text on screen, and the shorter one begins the full.
 */
const SHORT_VIEWS: Partial<Record<View, string>> = { mine: "Regjistrimet" };

const fold = (text: string) => text.toLocaleLowerCase("sq");
/** Said under the row when a place freed while the page was open went to the member. */
export const PROMOTED_MESSAGE = "U lirua një vend: regjistrimi yt u konfirmua.";

export function MemberEvents({
  items,
  rsvps,
  onStatus,
  onNavigate,
  focus = null,
  onFocused,
  seenAt = null,
  initialView = "upcoming",
  viewRequest = null,
  onViewShown,
  cancelledEvents = [],
  pastEvents = [],
}: {
  items: MemberEvent[];
  rsvps: Rsvp[];
  /** Stores the registration and answers with the stored state; rejects with a PortalError. */
  onStatus: (eventId: string, status: "going" | "cancelled") => Promise<string>;
  onNavigate: (module: string) => void;
  /** An event another screen pointed to: it is brought into view with its action focused. */
  focus?: { id: string } | null;
  /** The pointed event was shown; the request is spent, so a later visit opens at the top. */
  onFocused?: () => void;
  /** When the member last left the events; events published after it are marked "E re". Null marks none. */
  seenAt?: number | null;
  /** The view the events open on; an event pointed to always opens the list that holds it. */
  initialView?: View;
  /** A view an address asked for (#kalendari), shown when the events open or while they are open. */
  viewRequest?: { view: View } | null;
  /** The asked view was shown; the request is spent, so a later visit opens on the coming events. */
  onViewShown?: () => void;
  /** The member's registrations for meetings cancelled in the last week; they stay under "Regjistrimet e mia". */
  cancelledEvents?: CancelledEvent[];
  /** Meetings of the last sixty days the member was registered for, newest first. */
  pastEvents?: MemberEvent[];
}) {
  // A cancelled or past meeting is only under the member's own registrations; any other opens the full list.
  const viewOf = (id: string): View =>
    !items.some((item) => item.id === id) &&
    [...cancelledEvents, ...pastEvents].some((item) => item.id === id)
      ? "mine"
      : "upcoming";
  // An event pointed to that the portal no longer lists: it took place long ago or was cancelled earlier.
  const known = (id: string) => [...items, ...cancelledEvents, ...pastEvents].some((item) => item.id === id);
  const [view, setView] = useState<View>(focus ? viewOf(focus.id) : (viewRequest?.view ?? initialView));
  const [viewAsked, setViewAsked] = useState(viewRequest);
  const [missing, setMissing] = useState(Boolean(focus && !known(focus.id)));
  // A place freed while the page is open, said in a region that stays on the page, so it is read out also when the
  // row is not in the view shown.
  const [promotedNotice, setPromotedNotice] = useState("");
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState("");
  const [confirming, setConfirming] = useState("");
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [focusRequest, setFocusRequest] = useState<{ id: string; target: "action" | "keep" } | null>(null);
  // Events whose details are open; an event pointed to from another screen opens with them.
  const [openDetails, setOpenDetails] = useState<string[]>(() => (focus ? [focus.id] : []));
  const [arrived, setArrived] = useState(focus);
  // The month the calendar shows; empty for the month of today.
  const [month, setMonth] = useState("");
  const [selectedDay, setSelectedDay] = useState("");
  // Said once the month changes, so a screen reader hears where the grid moved.
  const [announced, setAnnounced] = useState("");
  const [dayFocus, setDayFocus] = useState<{ key: string } | null>(null);
  const [otherZone, setOtherZone] = useState(false);
  // Rows whose registration changed during this view: they stay in "Regjistrimet e mia" with their outcome.
  const [kept, setKept] = useState<string[]>([]);
  // The registrations as last shown, to notice a place on the waiting list that turned into a place at the meeting.
  const [shownRsvps, setShownRsvps] = useState(rsvps);
  const [segmentFocus, setSegmentFocus] = useState<{ view: View } | null>(null);
  const [allOutcome, setAllOutcome] = useState<"ready" | "failed" | null>(null);
  const [savingAll, setSavingAll] = useState(false);
  const now = useNow();
  const sending = useRef(false);
  const cards = useRef(new Map<string, HTMLLIElement>());
  const grid = useRef<HTMLTableElement>(null);
  const segments = useRef<HTMLDivElement>(null);
  const searchField = useRef<HTMLInputElement>(null);

  // Another event pointed to while the events are open: it is shown in the
  // list that holds it, unfiltered, with its details open, before the timer below runs.
  if (focus !== arrived) {
    setArrived(focus);
    if (focus) {
      setView(viewOf(focus.id));
      setMissing(!known(focus.id));
      setKept([]);
      setQuery("");
      setOpenDetails((current) => (current.includes(focus.id) ? current : [...current, focus.id]));
    }
  }

  // A view asked for by the address while the events are open; an event pointed to keeps the list that holds it.
  if (viewRequest !== viewAsked) {
    setViewAsked(viewRequest);
    if (viewRequest && !focus) {
      setView(viewRequest.view);
      setMissing(false);
      setConfirming("");
      setKept([]);
    }
  }

  // A place freed while the page is open: the read that brought it says so under the row, and focus stays where it
  // is. The member's own changes never turn a place on the waiting list into one at the meeting.
  if (rsvps !== shownRsvps) {
    const before = new Map(shownRsvps.map((item) => [item.event_id, item.status]));
    const promoted = rsvps
      .filter((item) => item.status === "going" && before.get(item.event_id) === "waitlist")
      .map((item) => item.event_id);
    setShownRsvps(rsvps);
    if (promoted.length) {
      setOutcomes((current) => ({
        ...current,
        ...Object.fromEntries(
          promoted.map((id): [string, Outcome] => [
            id,
            { tone: "success", message: PROMOTED_MESSAGE, announced: true },
          ]),
        ),
      }));
      setPromotedNotice(
        promoted
          .map((id) => {
            const title = items.find((item) => item.id === id)?.title;
            return title ? `U lirua një vend te «${title}»: regjistrimi yt u konfirmua.` : PROMOTED_MESSAGE;
          })
          .join(" "),
      );
    }
  }

  // The control that was pressed is replaced by another one; focus follows it
  // instead of falling back to the top of the page.
  useEffect(() => {
    if (!focusRequest) return;
    cards.current
      .get(focusRequest.id)
      ?.querySelector<HTMLElement>(`[data-focus="${focusRequest.target}"]`)
      ?.focus();
  }, [focusRequest]);
  // A button that switched the view gave way: focus goes to the view now shown.
  useEffect(() => {
    if (!segmentFocus) return;
    segments.current?.querySelector<HTMLElement>('button[aria-pressed="true"]')?.focus();
  }, [segmentFocus]);
  // A control under the grid gave way: focus goes to a day of the month shown.
  useEffect(() => {
    if (!dayFocus) return;
    const days = grid.current?.querySelectorAll<HTMLElement>("button[data-day]") ?? [];
    const target = [...days].find((day) => day.dataset.day === dayFocus.key) ?? days[0];
    target?.focus();
  }, [dayFocus]);

  useEffect(() => {
    if (viewRequest) onViewShown?.();
  }, [viewRequest, onViewShown]);

  // Coming from the home screen for one event: that event is brought into
  // view and its action takes focus, after the shell has focused the heading.
  useEffect(() => {
    if (!focus) return;
    const timer = window.setTimeout(() => {
      const card = cards.current.get(focus.id);
      onFocused?.();
      if (!card) return;
      card.scrollIntoView({ block: "center" });
      card.querySelector<HTMLElement>('[data-focus="action"]')?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [focus, onFocused]);

  // Times are written in Kosovo time; a browser set to another zone is told so. Read on the client only.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const moments = [Date.now(), ...items.map((item) => item.event_date)];
      setOtherZone(moments.some((at) => -new Date(at).getTimezoneOffset() !== kosovoOffsetMinutes(at)));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [items]);

  const statusOf = (id: string) => rsvps.find((item) => item.event_id === id)?.status ?? "";
  const isMine = (id: string) => ["going", "waitlist"].includes(statusOf(id));
  const mine = items.filter((item) => isMine(item.id));
  const needle = fold(query.trim());
  const matches = (item: MemberEvent) =>
    !needle || fold(`${item.title} ${item.location} ${organizerOf(item)}`).includes(needle);
  // A cancelled meeting stays among the member's own registrations, at its date, for a week.
  const cancelled = new Map(
    cancelledEvents
      .filter((item) => !items.some((event) => event.id === item.id))
      .map((item) => [item.id, item]),
  );
  const visible = (
    view === "mine"
      ? [...items.filter((item) => isMine(item.id) || kept.includes(item.id)), ...cancelled.values()]
      : items
  ).filter(matches);
  const past =
    view === "mine" ? [...pastEvents].sort((a, b) => b.event_date - a.event_date).filter(matches) : [];
  // The meetings ahead with a place held, for one calendar file with all of them.
  const ahead = mine.filter((item) => statusOf(item.id) === "going" && item.event_date > now);
  const isNew = (item: MemberEvent) =>
    seenAt !== null && typeof item.published_at === "number" && item.published_at > seenAt;
  // The picture fetched at once: the event pointed to, or the first one the list shows.
  const leadId =
    arrived?.id ??
    (view === "calendar" ? "" : [...visible].sort((a, b) => a.event_date - b.event_date)[0]?.id) ??
    "";

  /** Escape in the cancel confirmation keeps the registration, as its first button does. */
  function keepOnEscape(keyEvent: KeyboardEvent, eventId: string) {
    if (keyEvent.key !== "Escape" || pending) return;
    keyEvent.preventDefault();
    setConfirming("");
    setFocusRequest({ id: eventId, target: "action" });
  }

  function show(next: View) {
    setView(next);
    setMissing(false);
    setConfirming("");
    setKept([]);
    setAllOutcome(null);
  }

  /** Opens another view from a button inside the list, which then gives way; focus goes to the view's button. */
  function showFromList(next: View) {
    show(next);
    setQuery("");
    setSegmentFocus({ view: next });
  }

  /** One calendar file with every meeting ahead the member holds a place at. */
  async function saveAll() {
    if (savingAll) return;
    setSavingAll(true);
    setAllOutcome(null);
    try {
      const file = eventsCalendar(ahead, { origin: window.location.origin, now: Date.now() });
      const result = await downloadText("takimet-e-mia.ics", file);
      setAllOutcome(result === "cancelled" ? null : "ready");
    } catch {
      setAllOutcome("failed");
    } finally {
      setSavingAll(false);
    }
  }

  function showMonth(key: string) {
    setMonth(key);
    setSelectedDay("");
    setAnnounced(monthKeyHeading(key));
  }

  async function change(event: MemberEvent, status: "going" | "cancelled") {
    if (sending.current) return;
    sending.current = true;
    const before = statusOf(event.id);
    setPending(event.id);
    // The row stays in "Regjistrimet e mia" with its outcome, also once it no longer holds a place.
    setKept((current) => (current.includes(event.id) ? current : [...current, event.id]));
    setOutcomes((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== event.id)));
    try {
      const saved = await onStatus(event.id, status);
      const outcome: Outcome =
        saved === "waitlist"
          ? { tone: "warning", message: WAITLISTED_MESSAGE }
          : saved === "cancelled"
            ? {
                tone: "success",
                message:
                  before === "waitlist"
                    ? "U hoqe nga lista e pritjes."
                    : "Regjistrimi u anulua dhe vendi yt u lirua.",
              }
            : CONFIRMED_OUTCOME;
      setOutcomes((current) => ({ ...current, [event.id]: outcome }));
      setConfirming("");
    } catch (caught) {
      setOutcomes((current) => ({
        ...current,
        [event.id]: {
          tone: "error",
          ...problemOf(
            caught,
            status === "going"
              ? "Regjistrimi nuk u ruajt. Provo përsëri."
              : "Anulimi nuk u ruajt. Regjistrimi yt mbetet siç ishte; provo përsëri.",
          ),
        },
      }));
    } finally {
      sending.current = false;
      setPending("");
      setFocusRequest({ id: event.id, target: "action" });
    }
  }

  /** Keeps every row reachable by its event, so focus can come to it from another screen or an address. */
  const refOf = (id: string) => (node: HTMLLIElement | null) => {
    if (node) cards.current.set(id, node);
    else cards.current.delete(id);
  };
  const toggleDetails = (id: string) => (open: boolean) =>
    setOpenDetails((current) =>
      open === current.includes(id)
        ? current
        : open
          ? [...current, id]
          : current.filter((item) => item !== id),
    );

  const row = (event: MemberEvent) => {
    const gone = cancelled.get(event.id);
    if (gone)
      return (
        <CancelledEventRow
          key={event.id}
          event={gone}
          rowRef={refOf(event.id)}
          onShowOthers={() => showFromList("upcoming")}
        />
      );
    return (
      <EventRow
        key={event.id}
        event={event}
        status={statusOf(event.id)}
        now={now}
        isNew={isNew(event)}
        busy={pending === event.id}
        locked={Boolean(pending) && pending !== event.id}
        confirming={confirming === event.id}
        outcome={outcomes[event.id]}
        detailsOpen={openDetails.includes(event.id)}
        eager={event.id === leadId}
        rowRef={refOf(event.id)}
        onRegister={() => void change(event, "going")}
        onAskCancel={() => {
          setOutcomes((current) =>
            Object.fromEntries(Object.entries(current).filter(([key]) => key !== event.id)),
          );
          setConfirming(event.id);
          setFocusRequest({ id: event.id, target: "keep" });
        }}
        onKeep={() => {
          setConfirming("");
          setFocusRequest({ id: event.id, target: "action" });
        }}
        onCancel={() => void change(event, "cancelled")}
        onEscape={(keyEvent) => keepOnEscape(keyEvent, event.id)}
        onToggleDetails={toggleDetails(event.id)}
      />
    );
  };

  /** Days under a heading each, with their events in the order they start. */
  const days = (groups: { dayKey: string; heading: string; items: MemberEvent[] }[]) =>
    groups.map((day) => (
      <div className="pt-event-day" key={day.dayKey}>
        <h3>{day.heading}</h3>
        <ul className="pt-events">{day.items.map(row)}</ul>
      </div>
    ));

  // An address or a notice for an event the portal no longer lists says so, instead of opening the list silently.
  const missingNote = missing && (
    <Note tone="warning">
      <strong>Kjo ngjarje nuk është më në listën tënde.</strong>
      <p>Mund të ketë kaluar ose të jetë anuluar më herët.</p>
    </Note>
  );

  if (!items.length && !cancelledEvents.length && !pastEvents.length)
    return (
      <div className="pt-stack">
        {missingNote}
        <EmptyState
          art="takimi"
          title="Nuk ka asnjë ngjarje të ardhshme për ty."
          action={
            <button className="pt-btn" type="button" onClick={() => onNavigate("dashboard")}>
              Kthehu te përmbledhja
            </button>
          }
        />
      </div>
    );

  /** The month view: a grid of the days with a marker for each kind of event, and the events below it. */
  function calendar() {
    const currentMonth = monthOf(now);
    const lastMonth = monthOf(Math.max(...items.map((item) => item.event_date)));
    // Only the member's own past events are loaded, so the calendar starts at this month.
    const shown = month && month > currentMonth ? month : currentMonth;
    const { year, month: monthNumber } = monthParts(shown);
    const previous = addMonths(shown, -1);
    const following = addMonths(shown, 1);
    const canGoBack = shown > currentMonth;
    const canGoOn = shown < lastMonth;
    const heading = monthKeyHeading(shown);
    const inMonth = items.filter((item) => monthOf(item.event_date) === shown);
    const byDay = new Map<string, MemberEvent[]>();
    for (const item of inMonth) {
      const key = dayKey(item.event_date);
      byDay.set(key, [...(byDay.get(key) ?? []), item]);
    }
    const today = dayKey(now);
    const nextMonth =
      items
        .map((item) => monthOf(item.event_date))
        .filter((key) => key > shown)
        .sort()[0] ?? "";
    const chosen = selectedDay && byDay.has(selectedDay) ? selectedDay : "";
    return (
      <div className="pt-calendar">
        <div className="pt-calendar-head">
          <h2 id="pt-calendar-title">{heading}</h2>
          <div className="pt-actions">
            <button
              className="pt-btn pt-icon-btn"
              type="button"
              aria-label={`Muaji i kaluar: ${monthKeyHeading(previous)}`}
              aria-disabled={!canGoBack}
              onClick={() => {
                if (canGoBack) showMonth(previous);
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
                <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
            </button>
            <button
              className="pt-btn pt-icon-btn"
              type="button"
              aria-label={`Muaji tjetër: ${monthKeyHeading(following)}`}
              aria-disabled={!canGoOn}
              onClick={() => {
                if (canGoOn) showMonth(following);
              }}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
                <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
            </button>
          </div>
          <p className="sr-only" role="status">
            {announced}
          </p>
        </div>
        <div className="pt-calendar-body">
          <table className="pt-month" ref={grid}>
            <caption className="sr-only">{heading}</caption>
            <thead>
              <tr>
                {WEEKDAYS.map(([short, full]) => (
                  <th scope="col" key={short}>
                    <abbr title={full}>{short}</abbr>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthGrid(year, monthNumber).map((week) => (
                <tr key={week.find(Boolean)?.key}>
                  {week.map((cell, position) => {
                    if (!cell) return <td key={`blank-${position}`} />;
                    const events = byDay.get(cell.key) ?? [];
                    const current = cell.key === today ? "date" : undefined;
                    if (!events.length)
                      return (
                        <td key={cell.key}>
                          <span className="pt-month-day" aria-current={current}>
                            {cell.day}
                          </span>
                        </td>
                      );
                    const states = events.map((item) => statusOf(item.id));
                    const marks = [
                      states.some((state) => state === "going") && "going",
                      states.some((state) => state === "waitlist") && "waitlist",
                      states.some((state) => state !== "going" && state !== "waitlist") && "open",
                    ].filter((mark): mark is string => Boolean(mark));
                    const label = `${formatDate(cell.key, "weekday")}: ${events
                      .map((item) => {
                        const state = statusOf(item.id);
                        return `${item.title}${state === "going" ? ", je regjistruar" : state === "waitlist" ? ", je në listën e pritjes" : ""}`;
                      })
                      .join("; ")}`;
                    return (
                      <td key={cell.key}>
                        <button
                          className="pt-month-day"
                          type="button"
                          data-day={cell.key}
                          aria-pressed={chosen === cell.key}
                          aria-current={current}
                          aria-label={label}
                          onClick={() => setSelectedDay(chosen === cell.key ? "" : cell.key)}
                        >
                          {cell.day}
                          <span className="pt-month-marks" aria-hidden="true">
                            {marks.map((mark) => (
                              <span className={`pt-month-mark is-${mark}`} key={mark} />
                            ))}
                          </span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pt-calendar-list">
            {chosen ? (
              <div className="pt-event-day">
                <div className="pt-calendar-day-head">
                  <h3>{dayHeading(chosen, now)}</h3>
                  <button
                    className="pt-link"
                    type="button"
                    onClick={() => {
                      setSelectedDay("");
                      setDayFocus({ key: chosen });
                    }}
                  >
                    Shfaq gjithë muajin
                  </button>
                </div>
                <ul className="pt-events">{(byDay.get(chosen) ?? []).map(row)}</ul>
              </div>
            ) : inMonth.length ? (
              days(groupByDay(inMonth, now).flatMap((group) => group.days))
            ) : (
              <EmptyState
                art="takimi"
                title="Asnjë takim në këtë muaj."
                action={
                  nextMonth && (
                    <button
                      className="pt-btn"
                      type="button"
                      onClick={() => {
                        showMonth(nextMonth);
                        setDayFocus({ key: "" });
                      }}
                    >
                      Shko te muaji me takimin e radhës
                    </button>
                  )
                }
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-stack">
      <p className="sr-only" role="status">
        {promotedNotice}
      </p>
      {missingNote}
      <div className="pt-toolbar pt-events-toolbar">
        <div className="pt-segments" role="group" aria-label="Shfaq ngjarjet" ref={segments}>
          {VIEWS.map(([key, label]) => (
            <button type="button" key={key} aria-pressed={view === key} onClick={() => show(key)}>
              {SHORT_VIEWS[key] ? (
                <>
                  <span className="pt-segment-full">{label}</span>
                  <span className="pt-segment-short">{SHORT_VIEWS[key]}</span>
                </>
              ) : (
                label
              )}
              {key === "mine" && mine.length > 0 && <span className="pt-count">{mine.length}</span>}
            </button>
          ))}
        </div>
        {view !== "calendar" && (
          <label className="pt-search">
            <span className="sr-only">Kërko ngjarje sipas titullit, vendit ose organizatorit</span>
            <input
              type="search"
              value={query}
              ref={searchField}
              maxLength={80}
              autoComplete="off"
              placeholder="Kërko sipas titullit, vendit ose organizatorit"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        )}
      </div>
      {otherZone && <p className="pt-zone-note">Oraret janë sipas orës së Kosovës.</p>}
      {view === "mine" && ahead.length > 1 && (
        <div className="pt-events-all">
          <button className="pt-btn" type="button" aria-disabled={savingAll} onClick={() => void saveAll()}>
            Shto të gjitha në kalendar
          </button>
          {allOutcome === "ready" && <Note tone="success">Skedari i kalendarit u përgatit.</Note>}
          {allOutcome === "failed" && (
            <Note tone="error">Skedari i kalendarit nuk u përgatit. Provo përsëri.</Note>
          )}
        </div>
      )}
      {view === "calendar" ? (
        calendar()
      ) : visible.length ? (
        <div className="pt-agenda-list">
          {groupByDay(visible, now).map((group) => (
            <div className="pt-event-month" key={group.monthKey}>
              <h2>{group.heading}</h2>
              {days(group.days)}
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          live
          art={needle ? "ideja" : view === "mine" ? "mbremja" : "takimi"}
          title={
            needle
              ? "Asnjë ngjarje nuk përputhet me kërkimin."
              : view === "mine"
                ? "Nuk je regjistruar ende në asnjë ngjarje të ardhshme."
                : "Nuk ka asnjë ngjarje të ardhshme për ty."
          }
          note={needle ? "Provo një fjalë tjetër nga titulli, vendi ose organizatori." : undefined}
          action={
            needle || view === "mine" ? (
              <button
                className="pt-btn"
                type="button"
                onClick={() => {
                  if (needle) {
                    // Only the search is cleared, in the view it was typed in. The button gives way to the events
                    // found again; focus waits in the emptied search field.
                    setQuery("");
                    searchField.current?.focus();
                  } else showFromList("upcoming");
                }}
              >
                {needle ? "Pastro kërkimin" : "Shiko ngjarjet e ardhshme"}
              </button>
            ) : (
              <button className="pt-btn" type="button" onClick={() => onNavigate("dashboard")}>
                Kthehu te përmbledhja
              </button>
            )
          }
        />
      )}
      {past.length > 0 && (
        <div className="pt-event-month pt-event-past">
          <h2>Të kaluarat</h2>
          <ul className="pt-events">
            {past.map((event) => (
              <PastEventRow
                key={event.id}
                event={event}
                detailsOpen={openDetails.includes(event.id)}
                rowRef={refOf(event.id)}
                onToggleDetails={toggleDetails(event.id)}
              />
            ))}
          </ul>
        </div>
      )}
      <Note quiet>
        <strong className="pt-note-title">
          <ShellIcon name="lock" size={18} />
          Regjistrimi yt nuk shfaqet publikisht.
        </strong>
        <p>
          Ekipi që e organizon takimin sheh vetëm sa veta janë regjistruar dhe sa presin; regjistrimi shënohet
          në regjistrin e auditimit. Kur vendet plotësohen, kërkesat e reja kalojnë në listën e pritjes dhe
          një anulim ia liron vendin personit të radhës.
        </p>
      </Note>
    </div>
  );
}
