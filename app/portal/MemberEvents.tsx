"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { dateParts, formatDate, formatNumber, formatTime } from "@/lib/format";
import { organizationUnit } from "@/lib/organization";
import { MemberEvent, problemOf, Rsvp, rsvpState } from "./portal-data";
import { Chip, Note, ProblemNote } from "./ui";

type Outcome = { tone: "success" | "warning" | "error"; message: string; signedOut?: boolean };
type View = "upcoming" | "mine";

const fold = (text: string) => text.toLocaleLowerCase("sq");
/** A description longer than this opens on request, so the action stays near the title on a phone. */
const LONG_DESCRIPTION = 180;

export function MemberEvents({
  items,
  rsvps,
  onStatus,
  onNavigate,
  focus = null,
  onFocusShown,
}: {
  items: MemberEvent[];
  rsvps: Rsvp[];
  /** Stores the registration and answers with the stored state; rejects with a PortalError. */
  onStatus: (eventId: string, status: "going" | "cancelled") => Promise<string>;
  onNavigate: (module: string) => void;
  /** An event another screen pointed to: it is brought into view with its action focused. */
  focus?: { id: string } | null;
  /** The event pointed to was shown; a later visit to the module opens at the top again. */
  onFocusShown?: () => void;
}) {
  const [view, setView] = useState<View>("upcoming");
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState("");
  const [confirming, setConfirming] = useState("");
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [focusRequest, setFocusRequest] = useState<{ id: string; target: "action" | "keep" } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [expanded, setExpanded] = useState<string[]>([]);
  const sending = useRef(false);
  const cards = useRef(new Map<string, HTMLLIElement>());

  // Registration closes when the event starts, also while the page stays open.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  // The control that was pressed is replaced by another one; focus follows it
  // instead of falling back to the top of the page.
  useEffect(() => {
    if (!focusRequest) return;
    cards.current
      .get(focusRequest.id)
      ?.querySelector<HTMLElement>(`[data-focus="${focusRequest.target}"]`)
      ?.focus();
  }, [focusRequest]);

  // Coming from the home screen for one event: that event is brought into
  // view and its action takes focus, after the shell has focused the heading.
  useEffect(() => {
    if (!focus) return;
    const timer = window.setTimeout(() => {
      const card = cards.current.get(focus.id);
      if (card) {
        card.scrollIntoView({ block: "center" });
        card.querySelector<HTMLElement>('[data-focus="action"]')?.focus({ preventScroll: true });
      }
      onFocusShown?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [focus, onFocusShown]);

  const statusOf = (id: string) => rsvps.find((item) => item.event_id === id)?.status ?? "";
  const isMine = (id: string) => ["going", "waitlist"].includes(statusOf(id));
  const mine = items.filter((item) => isMine(item.id));
  const needle = fold(query.trim());
  const visible = (view === "mine" ? mine : items).filter(
    (item) => !needle || fold(`${item.title} ${item.location}`).includes(needle),
  );

  /** Escape in the cancel confirmation keeps the registration, as its first button does. */
  function keepOnEscape(keyEvent: KeyboardEvent, eventId: string) {
    if (keyEvent.key !== "Escape" || pending) return;
    keyEvent.preventDefault();
    setConfirming("");
    setFocusRequest({ id: eventId, target: "action" });
  }

  function show(next: View) {
    setView(next);
    setConfirming("");
  }

  async function change(event: MemberEvent, status: "going" | "cancelled") {
    if (sending.current) return;
    sending.current = true;
    const before = statusOf(event.id);
    setPending(event.id);
    setOutcomes((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== event.id)));
    try {
      const saved = await onStatus(event.id, status);
      const outcome: Outcome =
        saved === "waitlist"
          ? {
              tone: "warning",
              message:
                "Vendet janë plotësuar, prandaj je në listën e pritjes. Nëse lirohet një vend, regjistrimi konfirmohet vetë dhe merr njoftim në portal.",
            }
          : saved === "cancelled"
            ? {
                tone: "success",
                message:
                  before === "waitlist"
                    ? "U hoqe nga lista e pritjes."
                    : "Regjistrimi u anulua dhe vendi yt u lirua.",
              }
            : { tone: "success", message: "Pjesëmarrja jote u konfirmua. Të presim në takim." };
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

  if (!items.length)
    return (
      <div className="empty-state">
        <strong>Nuk ka asnjë ngjarje të ardhshme për ty.</strong>
        <p>
          Sapo Qendra jote ose niveli kombëtar të publikojë një takim, ai shfaqet këtu me datën, vendin dhe
          mundësinë për t’u regjistruar. Për çdo ngjarje të re merr edhe njoftim.
        </p>
        <button className="pt-btn" type="button" onClick={() => onNavigate("notifications")}>
          Shiko njoftimet
        </button>
      </div>
    );

  return (
    <div className="pt-stack">
      <div className="pt-toolbar pt-events-toolbar">
        <div className="pt-segments" role="group" aria-label="Filtro ngjarjet">
          <button type="button" aria-pressed={view === "upcoming"} onClick={() => show("upcoming")}>
            Të ardhshmet
          </button>
          <button type="button" aria-pressed={view === "mine"} onClick={() => show("mine")}>
            Regjistrimet e mia
            {mine.length > 0 && <span className="pt-count">{mine.length}</span>}
          </button>
        </div>
        <label className="pt-search">
          <span className="sr-only">Kërko ngjarje sipas titullit ose vendit</span>
          <input
            type="search"
            value={query}
            maxLength={80}
            autoComplete="off"
            placeholder="Kërko sipas titullit ose vendit"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      {visible.length ? (
        <ul className="pt-events">
          {visible.map((event) => {
            const parts = dateParts(event.event_date);
            const status = statusOf(event.id);
            const going = status === "going";
            const waiting = status === "waitlist";
            const closed = event.event_date <= now;
            const busy = pending === event.id;
            const outcome = outcomes[event.id];
            const state = rsvpState(status);
            const organizer = organizationUnit(event.target_unit_id || "national")?.name;
            return (
              <li
                className={`pt-card pt-event ${going ? "is-going" : ""}`}
                key={event.id}
                ref={(node) => {
                  if (node) cards.current.set(event.id, node);
                  else cards.current.delete(event.id);
                }}
              >
                <time className="pt-event-date" dateTime={new Date(event.event_date).toISOString()}>
                  <strong>{parts?.day ?? "—"}</strong>
                  <span>
                    {parts?.monthShort} {parts?.year}
                  </span>
                </time>
                <div className="pt-event-body">
                  <div className="pt-chip-row">
                    {state && <Chip tone={state.tone}>{state.label}</Chip>}
                    <Chip>
                      {event.visibility === "public" ? "E hapur për publikun" : "Vetëm për anëtarë"}
                    </Chip>
                    {closed && <Chip>Regjistrimet janë mbyllur</Chip>}
                  </div>
                  <h2>{event.title}</h2>
                  {event.description?.trim() &&
                    (event.description.trim().length > LONG_DESCRIPTION ? (
                      <div className="pt-event-more">
                        <p
                          className={`pt-event-text ${expanded.includes(event.id) ? "" : "is-clamped"}`}
                          id={`pt-event-text-${event.id}`}
                        >
                          {event.description.trim()}
                        </p>
                        <button
                          className="pt-link"
                          type="button"
                          aria-expanded={expanded.includes(event.id)}
                          aria-controls={`pt-event-text-${event.id}`}
                          onClick={() =>
                            setExpanded((current) =>
                              current.includes(event.id)
                                ? current.filter((id) => id !== event.id)
                                : [...current, event.id],
                            )
                          }
                        >
                          {expanded.includes(event.id) ? "Shfaq më pak" : "Lexo më shumë"}
                        </button>
                      </div>
                    ) : (
                      <p className="pt-event-text">{event.description.trim()}</p>
                    ))}
                  <dl>
                    <div>
                      <dt>Kur</dt>
                      <dd>
                        {formatDate(event.event_date, "weekday")}, ora {formatTime(event.event_date)}
                      </dd>
                    </div>
                    <div>
                      <dt>Ku</dt>
                      <dd>{event.location?.trim() || "Vendi njoftohet më vonë"}</dd>
                    </div>
                    {organizer && (
                      <div>
                        <dt>Organizon</dt>
                        <dd>{organizer}</dd>
                      </div>
                    )}
                    <div>
                      <dt>Vende gjithsej</dt>
                      <dd>{formatNumber(event.capacity)}</dd>
                    </div>
                  </dl>
                </div>
                <div className="pt-event-action">
                  {outcome &&
                    (outcome.tone === "error" ? (
                      <ProblemNote
                        problem={{ message: outcome.message, signedOut: Boolean(outcome.signedOut) }}
                        module="events"
                      />
                    ) : (
                      <Note tone={outcome.tone}>{outcome.message}</Note>
                    ))}
                  {confirming === event.id ? (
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
                          onKeyDown={(keyEvent) => keepOnEscape(keyEvent, event.id)}
                          onClick={() => {
                            setConfirming("");
                            setFocusRequest({ id: event.id, target: "action" });
                          }}
                        >
                          {waiting ? "Qëndro në listë" : "Mbaje regjistrimin"}
                        </button>
                        <button
                          className="pt-btn pt-btn-danger"
                          type="button"
                          data-focus="action"
                          aria-disabled={busy}
                          onKeyDown={(keyEvent) => keepOnEscape(keyEvent, event.id)}
                          onClick={() => void change(event, "cancelled")}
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
                      disabled={closed || (Boolean(pending) && !busy)}
                      aria-label={`${waiting ? "Hiq nga lista e pritjes" : "Anulo regjistrimin"}: ${event.title}`}
                      onClick={() => {
                        setOutcomes((current) =>
                          Object.fromEntries(Object.entries(current).filter(([key]) => key !== event.id)),
                        );
                        setConfirming(event.id);
                        setFocusRequest({ id: event.id, target: "keep" });
                      }}
                    >
                      {waiting ? "Hiq nga lista e pritjes" : "Anulo regjistrimin"}
                    </button>
                  ) : (
                    <button
                      className="button"
                      type="button"
                      data-focus="action"
                      disabled={closed || (Boolean(pending) && !busy)}
                      aria-disabled={busy}
                      aria-label={`Regjistrohu: ${event.title}`}
                      onClick={() => void change(event, "going")}
                    >
                      {busy ? "Duke regjistruar…" : closed ? "Regjistrimet janë mbyllur" : "Regjistrohu"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="empty-state" role="status">
          <strong>
            {needle
              ? "Asnjë ngjarje nuk përputhet me kërkimin."
              : "Nuk je regjistruar ende në asnjë ngjarje të ardhshme."}
          </strong>
          <p>
            {needle
              ? "Provo një fjalë tjetër nga titulli ose emri i vendit."
              : "Regjistrimet e tua dhe vendet në listën e pritjes mblidhen këtu."}
          </p>
          <button
            className="pt-btn"
            type="button"
            onClick={() => {
              setQuery("");
              setView("upcoming");
            }}
          >
            {needle ? "Pastro kërkimin" : "Shiko ngjarjet e ardhshme"}
          </button>
        </div>
      )}
      <Note quiet>
        <strong>Regjistrimi yt nuk shfaqet publikisht.</strong>
        <p>
          E sheh vetëm ekipi që organizon takimin. Kur vendet plotësohen, kërkesat e reja kalojnë në listën e
          pritjes dhe një anulim ia liron vendin personit të radhës.
        </p>
      </Note>
    </div>
  );
}
