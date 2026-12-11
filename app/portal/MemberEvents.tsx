"use client";

import { useEffect, useRef, useState } from "react";
import { organizationUnit } from "@/lib/organization";

type MemberEvent = {
  id: string;
  title: string;
  description: string;
  location: string;
  event_date: number;
  visibility: string;
  capacity: number;
  target_unit_id?: string | null;
};
const months = [
  "janar",
  "shkurt",
  "mars",
  "prill",
  "maj",
  "qershor",
  "korrik",
  "gusht",
  "shtator",
  "tetor",
  "nëntor",
  "dhjetor",
];
const shortMonths = ["JAN", "SHK", "MAR", "PRI", "MAJ", "QER", "KOR", "GUS", "SHT", "TET", "NËN", "DHJ"];
const weekdays = ["E diel", "E hënë", "E martë", "E mërkurë", "E enjte", "E premte", "E shtunë"];
const eventTime = (date: Date) =>
  `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
export type RsvpResult = { ok: boolean; message: string; status?: string };

export function MemberEvents({
  items,
  eventStatus,
  onStatus,
}: {
  items: MemberEvent[];
  eventStatus: Record<string, string>;
  onStatus: (id: string, status: string) => Promise<RsvpResult>;
}) {
  const [filter, setFilter] = useState("all"),
    [query, setQuery] = useState("");
  const [pending, setPending] = useState("");
  const [feedback, setFeedback] = useState<Record<string, RsvpResult>>({});
  const submitting = useRef(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const locations = [...new Set(items.map((item) => item.location.trim()).filter(Boolean))];
  const events = items.filter(
    (event) =>
      (filter === "all" || event.location.trim() === filter) &&
      `${event.title} ${event.location}`.toLocaleLowerCase("sq").includes(query.toLocaleLowerCase("sq")),
  );
  const registered = Object.values(eventStatus).filter((status) => status === "going").length;
  async function reserve(id: string, status: string) {
    if (submitting.current) return;
    submitting.current = true;
    setPending(id);
    try {
      const result = await onStatus(id, status);
      setFeedback((current) => ({ ...current, [id]: result }));
    } finally {
      submitting.current = false;
      setPending("");
    }
  }
  return (
    <div className="events-workspace">
      <section className="module-brief">
        <div>
          <span className="section-kicker">TAKIMI I RADHËS</span>
          <h2>Afër komunitetit tënd.</h2>
          <p>Shiko detajet, zgjidh pjesëmarrjen dhe gjej konfirmimin këtu.</p>
        </div>
        <div className="brief-count">
          <strong>{registered}</strong>
          <span>regjistrime të konfirmuara</span>
        </div>
      </section>
      <div className="filter-bar event-filters">
        <div className="event-location-filters">
          <button
            type="button"
            aria-pressed={filter === "all"}
            className={filter === "all" ? "active" : ""}
            onClick={() => setFilter("all")}
          >
            Të gjitha
          </button>
          {locations.map((location) => (
            <button
              type="button"
              aria-pressed={filter === location}
              className={filter === location ? "active" : ""}
              onClick={() => setFilter(location)}
              key={location}
            >
              {location}
            </button>
          ))}
        </div>
        <label>
          <span className="sr-only">Kërko ngjarje</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Kërko ngjarje…"
          />
        </label>
      </div>
      <div className="audit-event-grid">
        {events.map((event) => {
          const date = new Date(event.event_date),
            status = eventStatus[event.id],
            notice = feedback[event.id];
          const going = status === "going",
            waiting = status === "waitlist",
            expired = event.event_date <= now;
          return (
            <article className={`audit-event ${going ? "is-registered" : ""}`} key={event.id}>
              <header>
                <time dateTime={date.toISOString()}>
                  <strong>{String(date.getDate()).padStart(2, "0")}</strong>
                  <span>{`${shortMonths[date.getMonth()]} ${date.getFullYear()}`}</span>
                </time>
                <span className="event-audience">
                  {event.visibility === "public" ? "E hapur" : "Për anëtarë"}
                </span>
              </header>
              <div className="audit-event-copy">
                <h2>{event.title}</h2>
                <p>
                  {event.location || "Vendndodhja ende nuk është përcaktuar"}{" "}
                  <span aria-hidden="true">·</span> {eventTime(date)}
                </p>
                <p className={`rsvp-state ${going || waiting ? "confirmed" : ""}`}>
                  {going
                    ? "✓ Pjesëmarrja jote është konfirmuar"
                    : waiting
                      ? "Je në listën e pritjes"
                      : status === "cancelled"
                        ? "Regjistrimi yt është anuluar"
                        : expired
                          ? "Regjistrimet janë mbyllur"
                          : "Regjistrimi është i hapur"}
                </p>
              </div>
              <details className="event-detail-panel">
                <summary>
                  Detajet e ngjarjes <span aria-hidden="true">+</span>
                </summary>
                <div>
                  <p>
                    {event.description?.trim() ||
                      "Organizatori nuk ka shtuar ende një përshkrim. Të dhënat e disponueshme janë më poshtë."}
                  </p>
                  <dl>
                    <div>
                      <dt>Kur</dt>
                      <dd>{`${weekdays[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()} · ${eventTime(date)}`}</dd>
                    </div>
                    <div>
                      <dt>Ku</dt>
                      <dd>{event.location || "Për t’u konfirmuar"}</dd>
                    </div>
                    <div>
                      <dt>Organizimi</dt>
                      <dd>
                        {organizationUnit(event.target_unit_id || "national")?.name || "Për t’u konfirmuar"}
                      </dd>
                    </div>
                    <div>
                      <dt>Kapaciteti</dt>
                      <dd>{event.capacity} pjesëmarrës</dd>
                    </div>
                  </dl>
                  <small>
                    Kur vendet plotësohen, kërkesa kalon në listën e pritjes. Anulimi liron vendin për
                    personin e radhës.
                  </small>
                </div>
              </details>
              {notice && (
                <p
                  className={`inline-outcome ${notice.ok ? "success" : "error"}`}
                  role={notice.ok ? "status" : "alert"}
                >
                  {notice.message}
                </p>
              )}
              <footer>
                <small>
                  {waiting
                    ? "Nuk ke nevojë të regjistrohesh përsëri."
                    : "Pjesëmarrja jote nuk shfaqet publikisht."}
                </small>
                <button
                  type="button"
                  className={going || waiting ? "event-cancel" : "button"}
                  disabled={Boolean(pending) || expired}
                  onClick={() => void reserve(event.id, going || waiting ? "cancelled" : "going")}
                >
                  {pending === event.id
                    ? "Duke ruajtur…"
                    : going || waiting
                      ? "Anulo regjistrimin"
                      : expired
                        ? "E përfunduar"
                        : "Regjistrohu →"}
                </button>
              </footer>
            </article>
          );
        })}
      </div>
      {!events.length && (
        <section className="empty-state">
          <strong>
            {items.length ? "Asnjë ngjarje nuk përputhet me kërkimin." : "Takimi i ardhshëm shfaqet këtu."}
          </strong>
          <p>
            {items.length
              ? "Provo një emër tjetër ose hiq filtrin."
              : "Sapo organizatori të publikojë një ngjarje për audiencën tënde, do të shohësh detajet dhe mundësinë e regjistrimit."}
          </p>
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setFilter("all");
                setQuery("");
              }}
            >
              Pastro filtrat
            </button>
          )}
        </section>
      )}
    </div>
  );
}
