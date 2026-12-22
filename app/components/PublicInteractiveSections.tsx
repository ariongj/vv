"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { SafeLink as Link } from "./SafeLink";
import { DEMO_CENTERS } from "@/lib/organization";
import { dateParts, formatDateTime, formatNumber } from "@/lib/format";
import { readJson } from "./accountAccess";
import { noticeExcerpt, noticePath } from "../njoftime/NoticeList";
import { portalEventHref } from "../perfshihu/access";
import { Art, eventArt } from "./Art";
import { chooseMunicipality } from "./site/chooseMunicipality";
import type { AccountNextStep } from "./SiteChrome";

type PublishedEvent = {
  id: string;
  title: string;
  description: string;
  location: string;
  event_date: number;
  capacity: number;
};
type PublishedContent = { id: string; title: string; body: string; version: number };
export type PublishedItems = { events: PublishedEvent[]; content: PublishedContent[] };

const LOAD_FAILED = "Takimet nuk u ngarkuan.";

/** Lower case without diacritics, so "peja" finds Pejë and "gjakove" finds Gjakovë. */
function fold(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("sq").replace(/\s+/gu, " ").trim();
}

const centers = DEMO_CENTERS.map((center) => ({
  id: center.id,
  municipality: center.municipality,
  name: `Qendra ${center.municipality}`,
  points: center.points.map((point) => ({
    id: point.id,
    name: point.name,
    folded: fold(point.name.replace(/^Pika\s+/u, "")),
  })),
  // Matching also covers the place name without the bare "ë" ending people often type: Peja, Prishtina.
  place: fold(`${center.municipality} ${center.municipality.replace(/ë$/u, "a")}`),
}));
type Center = (typeof centers)[number];

/** The Pikë that made a Qendër match, when the search was for a neighbourhood and not for the municipality. */
function matchedPoint(center: Center, needle: string) {
  if (!needle || center.place.includes(needle)) return null;
  return center.points.find((point) => point.folded.includes(needle)) ?? null;
}

/** The structure section: what a Qendër and a Pikë are, and the test list of them with a search. */
/** "Pika Dardani" and "Qendra Pejë" are searched by the place they name. */
function needleOf(query: string) {
  return fold(query).replace(/^(?:pika|qendra)(?:\s+|$)/u, "");
}

function centersMatching(needle: string) {
  return needle
    ? centers.filter((center) => center.place.includes(needle) || matchedPoint(center, needle))
    : centers;
}

export function CenterFinder({
  signedIn = false,
  next = null,
  initialQuery = "",
}: {
  signedIn?: boolean;
  /** The signed-in person's way forward; the centre cards offer it instead of a new account. */
  next?: AccountNextStep | null;
  /** The ?q= of a search sent without JavaScript; the server already lists its matches. */
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [openCenter, setOpenCenter] = useState(() => {
    const found = centersMatching(needleOf(initialQuery));
    return initialQuery && found.length === 1 ? found[0].id : "";
  });
  const listRef = useRef<HTMLDivElement>(null);
  const needle = needleOf(query);
  const matches = useMemo(() => centersMatching(needle), [needle]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // The list already shows the matches; the button takes the person to them.
    if (matches.length === 1) setOpenCenter(matches[0].id);
    const first = listRef.current?.querySelector<HTMLElement>("summary");
    if (first) first.focus();
    else listRef.current?.focus();
  }

  const status = !needle
    ? ""
    : matches.length === 0
      ? `Nuk u gjet asnjë Qendër për “${query.trim()}”.`
      : matches.length === 1
        ? "U gjet një Qendër."
        : `U gjetën ${matches.length} Qendra.`;

  return (
    <div className="center-finder">
      {/* Without JavaScript the search is a page load: the server lists the matches and the page opens here. */}
      <form
        className="center-search"
        id="kerko-qendren"
        role="search"
        action="/#kerko-qendren"
        onSubmit={search}
        noValidate
      >
        <label htmlFor="center-query">Kërko Qendrën sipas komunës ose lagjes</label>
        <div className="lp-search-field">
          <input
            id="center-query"
            name="q"
            type="search"
            autoComplete="off"
            enterKeyHint="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Pejë ose Dardani"
            aria-describedby="center-status"
          />
          <button type="submit">Kërko</button>
        </div>
        <p className="center-status" id="center-status" role="status">
          {status || "Listë provuese për testim, jo regjistri zyrtar i Lëvizjes."}
        </p>
      </form>
      <div className="lp-center-list" ref={listRef} tabIndex={-1} aria-label="Qendrat në listën provuese">
        {matches.length ? (
          matches.map((center) => {
            const open = openCenter === center.id;
            const point = matchedPoint(center, needle);
            return (
              // A native disclosure, so the card opens before the script runs and without it. The
              // centre's name is a heading inside the summary, so heading navigation lists every centre.
              <details
                key={center.id}
                open={open}
                onToggle={(event) => {
                  const nowOpen = event.currentTarget.open;
                  setOpenCenter((current) => (nowOpen ? center.id : current === center.id ? "" : current));
                }}
              >
                <summary>
                  <h3>{center.name}</h3>
                  {point ? <small>{point.name}</small> : <span />}
                  <i aria-hidden="true" />
                </summary>
                <div className="center-detail">
                  <ul aria-label={`Pikat e ${center.name}`}>
                    {center.points.map((point) => (
                      <li key={point.id}>{point.name}</li>
                    ))}
                  </ul>
                  <p>
                    Pikat janë ilustruese. Adresa dhe kontakti i Qendrës publikohen vetëm pasi të miratohet
                    regjistri zyrtar.
                  </p>
                  {signedIn ? (
                    next ? (
                      <Link className="lp-link" href={next.href}>
                        {next.label} <span aria-hidden="true">→</span>
                      </Link>
                    ) : null
                  ) : (
                    <a
                      className="lp-link"
                      href="#fillo"
                      onClick={() => chooseMunicipality(center.municipality)}
                    >
                      Fillo aplikimin për komunën {center.municipality} <span aria-hidden="true">↓</span>
                    </a>
                  )}
                </div>
              </details>
            );
          })
        ) : (
          <div className="empty-state">
            <strong>Nuk u gjet asnjë Qendër.</strong>
            <p>Lista provuese mbulon vetëm disa komuna. Provo një emër tjetër ose shiko të gjitha.</p>
            <a
              className="text-link"
              href="/#qendrat"
              onClick={(event) => {
                event.preventDefault();
                setQuery("");
              }}
            >
              Shfaq të gjitha Qendrat
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

/** Announcements and meetings the administration has published. */
export function PublicInteractiveSections({
  published = null,
  signedIn = false,
  staff = false,
  staffEvents = false,
}: {
  /**
   * What the server read with the page, so the lists stand in the page from the start and nothing below
   * them moves. Null when that read failed; the browser then asks once more and offers a retry.
   */
  published?: PublishedItems | null;
  signedIn?: boolean;
  /** An administrative account, which manages the meetings in the console instead of joining them in the portal. */
  staff?: boolean;
  /** One of its roles opens the console's Events module; otherwise the link leads to the console's front page. */
  staffEvents?: boolean;
}) {
  const [selectedEvent, setSelectedEvent] = useState("");
  const [events, setEvents] = useState<PublishedEvent[]>(published?.events ?? []);
  const [content, setContent] = useState<PublishedContent[]>(published?.content ?? []);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(published ? "ready" : "loading");
  const [attempt, setAttempt] = useState(0);
  const retryRef = useRef<HTMLButtonElement>(null);
  const readWithPage = published !== null;

  useEffect(() => {
    if (readWithPage) return;
    const controller = new AbortController();
    fetch("/api/demo?scope=public", { signal: controller.signal })
      .then(async (response) => {
        // A proxy or an outage can answer with text or HTML; only a JSON answer of ours is read.
        const data = await readJson<{ events?: PublishedEvent[]; content?: PublishedContent[] }>(response);
        if (!response.ok || !data) throw new Error(LOAD_FAILED);
        setEvents(Array.isArray(data.events) ? data.events : []);
        setContent(Array.isArray(data.content) ? data.content : []);
        setStatus("ready");
      })
      .catch(() => {
        // The technical reason stays out of the page; the person gets one sentence and a retry.
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, [attempt, readWithPage]);

  // After a failed retry the button is still there; keep the keyboard on it.
  useEffect(() => {
    if (status === "error" && attempt > 0) retryRef.current?.focus();
  }, [status, attempt]);

  // The portal is for members; an administrative account is sent to the console's module for
  // meetings when one of its roles opens it, and to the console's front page when none does.
  const eventsHref = staff
    ? staffEvents
      ? "/admin#events"
      : "/admin"
    : signedIn
      ? "/portal#events"
      : "/login?return_to=%2Fportal%23events";
  // The registration link of one meeting opens that meeting in the portal, through sign-in for a visitor.
  // A staff account never registers and gets none.
  const reader = staff ? "staff" : signedIn ? "account" : "visitor";

  return (
    <>
      <section className="lp-section lp-events" id="ngjarjet" aria-labelledby="events-title">
        <div className="lp-inner">
          <div className="lp-heading lp-heading-split">
            <h2 id="events-title">Takohemi.</h2>
            <p>
              {staff
                ? "Takimet i përgatit dhe i publikon administrata."
                : "Regjistrimi në takime bëhet nga portali."}{" "}
              <Link href={eventsHref} className="lp-link">
                {staff
                  ? staffEvents
                    ? "Hap ngjarjet në administratë"
                    : "Hap administratën"
                  : signedIn
                    ? "Hap ngjarjet në portal"
                    : "Hyr për t’u regjistruar"}{" "}
                <span aria-hidden="true">→</span>
              </Link>
            </p>
          </div>
        </div>
        <div className="lp-event-list" aria-busy={status === "loading"}>
          {status === "loading" ? (
            <div className="empty-state" role="status">
              <strong className="needs-script">Duke ngarkuar takimet e publikuara…</strong>
              <noscript>
                <strong>Lista e takimeve ka nevojë për JavaScript.</strong>
                <p>
                  {staff
                    ? staffEvents
                      ? "Pa të, takimet i gjen në administratë, te Ngjarjet."
                      : "Pa të, takimet nuk shfaqen këtu. Rolet e tua në administratë nuk e përfshijnë modulin Ngjarjet."
                    : "Pa të, takimet publike i gjen te faqja Ngjarjet; regjistrimi bëhet në portal."}
                </p>
                <Link className="text-link" href="/ngjarjet">
                  Shiko ngjarjet publike <span aria-hidden="true">→</span>
                </Link>
              </noscript>
            </div>
          ) : status === "error" ? (
            <div className="empty-state" role="alert">
              <strong>{LOAD_FAILED}</strong>
              <p>Lidhja me serverin nuk u realizua. Pjesa tjetër e faqes funksionon; provo përsëri.</p>
              <button
                ref={retryRef}
                type="button"
                className="button button-outline"
                onClick={() => {
                  setStatus("loading");
                  setAttempt((current) => current + 1);
                }}
              >
                Provo përsëri
              </button>
            </div>
          ) : events.length ? (
            events.map((event) => {
              const parts = dateParts(event.event_date);
              const open = selectedEvent === event.id;
              const register = portalEventHref(reader, event.id);
              return (
                <article key={event.id}>
                  <Art
                    name={eventArt(event.title)}
                    className="lp-event-art"
                    sizes="(max-width: 620px) calc(100vw - 40px), (max-width: 1100px) 45vw, 400px"
                  />
                  <div className="lp-event-date" aria-hidden="true">
                    <strong>{parts ? parts.day : "—"}</strong>
                    <span>{parts ? `${parts.monthShort} ${parts.year}` : ""}</span>
                  </div>
                  <div className="lp-event-body">
                    <h3>{event.title}</h3>
                    <p>
                      <time dateTime={new Date(event.event_date).toISOString()}>
                        {formatDateTime(event.event_date, "weekday")}
                      </time>{" "}
                      · {event.location}
                    </p>
                    <div id={`${event.id}-detail`} className="lp-event-detail" hidden={!open}>
                      <p>{event.description || "Organizatori nuk ka shtuar ende përshkrim."}</p>
                      <p>Vende gjithsej: {formatNumber(event.capacity)}.</p>
                      {register && (
                        <Link className="lp-link" href={register}>
                          {signedIn ? "Regjistrohu në portal" : "Hyr për t’u regjistruar"}
                          <span className="sr-only">: {event.title}</span> <span aria-hidden="true">→</span>
                        </Link>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="needs-script"
                    aria-expanded={open}
                    aria-controls={`${event.id}-detail`}
                    aria-label={`${open ? "Mbyll detajet" : "Detajet"}: ${event.title}`}
                    onClick={() => setSelectedEvent(open ? "" : event.id)}
                  >
                    {open ? "Mbyll" : "Detajet"}
                  </button>
                </article>
              );
            })
          ) : (
            <div className="empty-state">
              <strong>Nuk ka takime publike të ardhshme.</strong>
              <p>Kur administrata ta publikojë një takim, ai shfaqet këtu.</p>
            </div>
          )}
        </div>
      </section>

      {status === "ready" && content.length > 0 && (
        <section className="lp-section lp-announcements" aria-labelledby="announcements-title">
          <div className="lp-inner">
            <div className="lp-heading">
              <h2 id="announcements-title">Çfarë ka të re.</h2>
            </div>
            {/* The opening of each notice; its title leads to the whole text on the notice's own page. */}
            <div className="lp-announcement-list">
              {content.map((item) => (
                <article key={item.id}>
                  <h3>
                    <Link href={noticePath(item.id)}>{item.title}</Link>
                  </h3>
                  <p>{noticeExcerpt(item.body, 160)}</p>
                  <span className="vs-home-notice-arrow" aria-hidden="true">
                    →
                  </span>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
