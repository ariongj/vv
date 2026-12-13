"use client";

import { useRef, useState } from "react";
import { VOLUNTEER_OPPORTUNITY_IDS } from "@/app/api/demo/rules";
import { Problem, problemOf, VolunteerInterest } from "./portal-data";
import { Chip, Note, ProblemNote } from "./ui";

type OpportunityId = (typeof VOLUNTEER_OPPORTUNITY_IDS)[number];
type Opportunity = { title: string; summary: string; place: string; duration: string; kind: string };
// The opportunities of the concept, one for each id the data API accepts. The
// API stores only the interest; place and duration are part of the
// description, the time is agreed later.
const details: Record<OpportunityId, Opportunity> = {
  "volunteer-welcome": {
    title: "Mirëpritje në forum lokal",
    summary: "Mirëprit pjesëmarrësit, ndihmo me regjistrimin dhe orientimin në sallë.",
    place: "Prishtinë",
    duration: "2 orë",
    kind: "Organizim",
  },
  "volunteer-access": {
    title: "Mbështetje për qasshmëri",
    summary: "Ndihmo që salla dhe materialet të jenë të qasshme për çdo pjesëmarrës.",
    place: "Prishtinë",
    duration: "3 orë",
    kind: "Logjistikë",
  },
  "volunteer-digital": {
    title: "Përgatitje e materialeve publike",
    summary: "Përgatit dhe kontrollo materialet që ndahen me publikun para një takimi.",
    place: "Online",
    duration: "90 minuta",
    kind: "Digjitale",
  },
};
const opportunities = VOLUNTEER_OPPORTUNITY_IDS.map((id) => ({ id, ...details[id] }));
const places = ["Prishtinë", "Online"];

export function Volunteer({
  interests,
  onInterest,
  onNavigate,
}: {
  interests: VolunteerInterest[];
  /** Stores the interest and refreshes the list; rejects with a PortalError. */
  onInterest: (opportunityId: string) => Promise<void>;
  onNavigate: (module: string) => void;
}) {
  const [filter, setFilter] = useState("all");
  const [pending, setPending] = useState("");
  const [problems, setProblems] = useState<Record<string, Problem | null>>({});
  const [announcement, setAnnouncement] = useState("");
  const saving = useRef(false);
  const cards = useRef(new Map<string, HTMLElement>());
  const registered = new Set(interests.map((item) => item.opportunity_id));
  const visible = opportunities.filter((item) => filter === "all" || item.place === filter);

  async function express(id: string, title: string) {
    if (saving.current) return;
    saving.current = true;
    setPending(id);
    setProblems((current) => ({ ...current, [id]: null }));
    setAnnouncement("");
    try {
      await onInterest(id);
      setAnnouncement(`Interesi yt për «${title}» u regjistrua.`);
      // The button is replaced by the confirmation; focus stays on the card.
      cards.current.get(id)?.focus();
    } catch (caught) {
      setProblems((current) => ({
        ...current,
        [id]: problemOf(caught, "Interesi nuk u regjistrua. Provo përsëri."),
      }));
    } finally {
      saving.current = false;
      setPending("");
    }
  }

  return (
    <div className="pt-stack">
      <div className="pt-segments" role="group" aria-label="Filtro sipas vendit">
        <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
          Të gjitha
        </button>
        {places.map((place) => (
          <button type="button" key={place} aria-pressed={filter === place} onClick={() => setFilter(place)}>
            {place}
          </button>
        ))}
      </div>
      <p className="sr-only" role="status">
        {announcement}
      </p>
      <ul className="pt-opportunities">
        {visible.map((item) => {
          const done = registered.has(item.id);
          const problem = problems[item.id];
          return (
            <li
              className="pt-card pt-opportunity"
              key={item.id}
              tabIndex={-1}
              ref={(node) => {
                if (node) cards.current.set(item.id, node);
                else cards.current.delete(item.id);
              }}
            >
              <div className="pt-chip-row">
                <Chip>{item.kind}</Chip>
                {done && <Chip tone="success">Interesi u regjistrua</Chip>}
              </div>
              <h2>{item.title}</h2>
              <p>{item.summary}</p>
              <dl>
                <div>
                  <dt>Vendi</dt>
                  <dd>{item.place}</dd>
                </div>
                <div>
                  <dt>Kohëzgjatja</dt>
                  <dd>{item.duration}</dd>
                </div>
                <div>
                  <dt>Orari</dt>
                  <dd>Caktohet me koordinatorin</dd>
                </div>
              </dl>
              {problem && <ProblemNote problem={problem} module="volunteer" />}
              {done ? (
                <p className="pt-opportunity-next">
                  Koordinatori i Qendrës të kontakton për orarin përmes kanaleve që ke lejuar te{" "}
                  <button className="pt-link" type="button" onClick={() => onNavigate("privacy")}>
                    preferencat e komunikimit
                  </button>
                  . Nëse ndryshon mendje, thuaja koordinatorit kur të kontakton.
                </p>
              ) : (
                <button
                  className="pt-btn"
                  type="button"
                  disabled={Boolean(pending)}
                  aria-label={`Shpreh interes për: ${item.title}`}
                  onClick={() => void express(item.id, item.title)}
                >
                  {pending === item.id ? "Duke regjistruar…" : "Shpreh interes"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <Note quiet>
        <strong>Regjistrohet vetëm interesi yt për një aktivitet.</strong>
        <p>
          Portali nuk mban pikë, renditje ose vlerësime për anëtarët dhe angazhimi vullnetar nuk ndryshon të
          drejtat e anëtarësimit.
        </p>
      </Note>
    </div>
  );
}
