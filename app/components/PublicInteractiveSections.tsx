"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { SafeLink as Link } from "./SafeLink";
import { publicContent } from "@/lib/content";

export function PublicInteractiveSections() {
  const [centerQuery, setCenterQuery] = useState("");
  const [selectedCenter, setSelectedCenter] = useState("");
  const [selectedEvent, setSelectedEvent] = useState("");
  const [publishedEvents, setPublishedEvents] = useState<
    Array<{
      id: string;
      title: string;
      description: string;
      location: string;
      event_date: number;
      capacity: number;
    }>
  >([]);
  const [publishedContent, setPublishedContent] = useState<
    Array<{ id: string; title: string; body: string; version: number }>
  >([]);
  const [publicStatus, setPublicStatus] = useState<"loading" | "ready" | "error">("loading");
  const [publicError, setPublicError] = useState("");
  const centers = useMemo(
    () =>
      publicContent.sq.centers.filter((center) =>
        `${center.city} ${center.name}`.toLocaleLowerCase("sq").includes(centerQuery.toLocaleLowerCase("sq")),
      ),
    [centerQuery],
  );

  const fetchPublicContent = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch("/api/demo?scope=public", { signal });
    const data = (await response.json()) as {
      events?: typeof publishedEvents;
      content?: typeof publishedContent;
      error?: string;
    };
    if (!response.ok) throw new Error(data.error || "Publikimet nuk u ngarkuan.");
    return { events: data.events ?? [], content: data.content ?? [] };
  }, []);

  const loadPublicContent = useCallback(async () => {
    setPublicStatus("loading");
    setPublicError("");
    try {
      const data = await fetchPublicContent();
      setPublishedEvents(data.events);
      setPublishedContent(data.content);
      setPublicStatus("ready");
    } catch (caught) {
      setPublicStatus("error");
      setPublicError(caught instanceof Error ? caught.message : "Publikimet nuk u ngarkuan.");
    }
  }, [fetchPublicContent]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchPublicContent(controller.signal)
      .then((data) => {
        setPublishedEvents(data.events);
        setPublishedContent(data.content);
        setPublicStatus("ready");
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
        setPublicStatus("error");
        setPublicError(caught instanceof Error ? caught.message : "Publikimet nuk u ngarkuan.");
      });
    return () => controller.abort();
  }, [fetchPublicContent]);

  return (
    <>
      <section className="centers-section" id="qendrat">
        <div className="centers-copy">
          <div className="section-kicker light">LIDHJA ME QENDRËN</div>
          <h2>Organizimi pranë teje.</h2>
          <p>
            Zgjidh Qendrën gjatë aplikimit dhe ndiq njoftimet që të përkasin. Lista më poshtë është për
            testim, jo regjistri zyrtar i Lëvizjes.
          </p>
          <a
            className="text-link"
            href="https://www.vetevendosje.org/centers"
            target="_blank"
            rel="noreferrer"
          >
            Shiko drejtorinë zyrtare të Qendrave ↗
          </a>
          <label className="search-field">
            <span className="sr-only">Kërko qendrën</span>
            <input
              value={centerQuery}
              onChange={(event) => setCenterQuery(event.target.value)}
              placeholder="Komuna ose qyteti"
            />
            <button type="button" onClick={() => setSelectedCenter(centers[0]?.city || "")}>
              Kërko
            </button>
          </label>
          {centerQuery && <small>{centers.length} qendra u gjetën në katalogun QA.</small>}
        </div>
        <div className="center-list">
          {centers.length ? (
            centers.map((center) => (
              <article key={center.city}>
                <div>
                  <h3>{center.name}</h3>
                  <p>
                    {center.address} · {center.distance}
                  </p>
                  {selectedCenter === center.city && (
                    <small>
                      Kontakti real publikohet vetëm pas miratimit. Mund të vazhdosh te aplikimi QA.
                    </small>
                  )}
                </div>
                <button
                  type="button"
                  aria-expanded={selectedCenter === center.city}
                  aria-label={`Shiko ${center.name}`}
                  onClick={() => setSelectedCenter((current) => (current === center.city ? "" : center.city))}
                >
                  →
                </button>
              </article>
            ))
          ) : (
            <div className="empty-state">
              <strong>Nuk u gjet qendër.</strong>
              <p>Provo një qytet tjetër nga katalogu QA.</p>
            </div>
          )}
        </div>
      </section>

      {publicStatus === "ready" && publishedContent.length > 0 && (
        <section className="section-shell published-public-content">
          <div className="section-heading">
            <div>
              <div className="section-kicker">NJOFTIME TË PUBLIKUARA</div>
              <h2>Njoftime nga ekipi administrues.</h2>
            </div>
          </div>
          <div className="capability-grid">
            {publishedContent.map((item) => (
              <article key={item.id}>
                <span>v{item.version}</span>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="section-shell events-section" id="ngjarjet">
        <div className="section-heading">
          <div>
            <div className="section-kicker">KALENDARI I TESTIMIT</div>
            <h2>Takimet e publikuara.</h2>
          </div>
          <Link href="/portal" className="text-link">
            Të gjitha ngjarjet →
          </Link>
        </div>
        <div className="public-events">
          {publicStatus === "loading" ? (
            <div className="empty-state" role="status">
              <strong>Duke ngarkuar ngjarjet e publikuara…</strong>
            </div>
          ) : publicStatus === "error" ? (
            <div className="empty-state" role="alert">
              <strong>{publicError}</strong>
              <p>Lidhja me publikimet nuk u realizua. Provo sërish pas pak.</p>
              <button type="button" onClick={() => void loadPublicContent()}>
                Provo përsëri →
              </button>
            </div>
          ) : publishedEvents.length ? (
            publishedEvents.map((event) => {
              const date = new Date(event.event_date);
              return (
                <article key={event.id}>
                  <div className="event-date">
                    <strong>{date.toLocaleDateString("sq-AL", { day: "2-digit" })}</strong>
                    <span>{date.toLocaleDateString("sq-AL", { month: "short" })}</span>
                  </div>
                  <div>
                    <span className="event-type">NGJARJE QA</span>
                    <h3>{event.title}</h3>
                    <p>
                      {event.location} ·{" "}
                      {date.toLocaleTimeString("sq-AL", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                    {selectedEvent === event.id && (
                      <small>
                        {event.description || "Organizatori nuk ka shtuar ende përshkrim."} Kapaciteti:{" "}
                        {event.capacity} pjesëmarrës.
                      </small>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-expanded={selectedEvent === event.id}
                    onClick={() => setSelectedEvent((current) => (current === event.id ? "" : event.id))}
                  >
                    {selectedEvent === event.id ? "Mbyll ↑" : "Detajet →"}
                  </button>
                </article>
              );
            })
          ) : (
            <div className="empty-state">
              <strong>Nuk ka ngjarje publike të ardhshme.</strong>
              <p>Kur administrata ta publikojë një ngjarje, ajo do të shfaqet këtu.</p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
