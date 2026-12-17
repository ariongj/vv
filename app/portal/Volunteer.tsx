"use client";

import { useRef, useState } from "react";
import { VOLUNTEER_OPPORTUNITY_IDS } from "@/app/api/demo/rules";
import { Art } from "../components/Art";
import { ShellIcon, type ShellIconName } from "../components/ShellIcon";
import { Problem, problemOf, VolunteerInterest } from "./portal-data";
import { Chip, Note, ProblemNote } from "./ui";

type OpportunityId = (typeof VOLUNTEER_OPPORTUNITY_IDS)[number];
type Opportunity = {
  title: string;
  summary: string;
  place: string;
  duration: string;
  kind: string;
  icon: ShellIconName;
};
// The sample opportunities of the concept, one for each id the data API
// accepts, the same for every member and every Centre. The API stores only the
// interest: no console module lists it yet and no time is set, so the cards
// promise neither.
const details: Record<OpportunityId, Opportunity> = {
  "volunteer-welcome": {
    title: "Mirëpritje në forum lokal",
    summary: "Mirëprit pjesëmarrësit, ndihmo me regjistrimin dhe orientimin në sallë.",
    place: "Prishtinë",
    duration: "2 orë",
    kind: "Organizim",
    icon: "users",
  },
  "volunteer-access": {
    title: "Mbështetje për qasshmëri",
    summary: "Ndihmo që salla dhe materialet të jenë të qasshme për çdo pjesëmarrës.",
    place: "Prishtinë",
    duration: "3 orë",
    kind: "Logjistikë",
    icon: "heart",
  },
  "volunteer-digital": {
    title: "Përgatitje e materialeve publike",
    summary: "Përgatit dhe kontrollo materialet që ndahen me publikun para një takimi.",
    place: "Online",
    duration: "90 minuta",
    kind: "Digjitale",
    icon: "document",
  },
};
const opportunities = VOLUNTEER_OPPORTUNITY_IDS.map((id) => ({ id, ...details[id] }));
const places = ["Prishtinë", "Online"];

export function Volunteer({
  interests,
  onInterest,
  onWithdraw,
  onNavigate,
}: {
  interests: VolunteerInterest[];
  /** Stores the interest and shows it; rejects with a PortalError. */
  onInterest: (opportunityId: string) => Promise<void>;
  /** Withdraws the interest and shows it; rejects with a PortalError. */
  onWithdraw: (opportunityId: string) => Promise<void>;
  onNavigate: (module: string) => void;
}) {
  const [filter, setFilter] = useState("all");
  const [pending, setPending] = useState<{ id: string; withdraw: boolean } | null>(null);
  const [problems, setProblems] = useState<Record<string, Problem | null>>({});
  const [withdrawn, setWithdrawn] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const saving = useRef(false);
  const cards = useRef(new Map<string, HTMLElement>());
  // A withdrawn interest stays stored with its status, so only the current ones count.
  const registered = new Set(
    interests.filter((item) => item.status === "interested").map((item) => item.opportunity_id),
  );
  const visible = opportunities.filter((item) => filter === "all" || item.place === filter);
  // Named after the request in flight, also while the card already shows its outcome.
  const busyLabel = pending?.withdraw ? "Duke tërhequr…" : "Duke regjistruar…";

  async function change(id: string, title: string, withdraw: boolean) {
    if (saving.current) return;
    saving.current = true;
    setPending({ id, withdraw });
    setProblems((current) => ({ ...current, [id]: null }));
    setWithdrawn((current) => current.filter((item) => item !== id));
    setAnnouncement("");
    try {
      await (withdraw ? onWithdraw(id) : onInterest(id));
      setAnnouncement(
        withdraw ? `Interesi yt për «${title}» u tërhoq.` : `Interesi yt për «${title}» u regjistrua.`,
      );
      if (withdraw) setWithdrawn((current) => [...current, id]);
      // The button is replaced by the confirmation; focus stays on the card.
      cards.current.get(id)?.focus();
    } catch (caught) {
      setProblems((current) => ({
        ...current,
        [id]: problemOf(
          caught,
          withdraw
            ? "Interesi nuk u tërhoq dhe mbetet i regjistruar. Provo përsëri."
            : "Interesi nuk u regjistrua. Provo përsëri.",
        ),
      }));
    } finally {
      saving.current = false;
      setPending(null);
    }
  }

  return (
    <div className="pt-stack">
      <Art name="vullnetaret" className="pt-banner" eager sizes="(max-width: 760px) 100vw, 1100px" />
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
          const busy = pending?.id === item.id;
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
              <div className="pt-opportunity-top">
                <span className="pt-opportunity-icon" aria-hidden="true">
                  <ShellIcon name={item.icon} size={22} />
                </span>
                <div className="pt-chip-row">
                  <Chip>{item.kind}</Chip>
                  {done && <Chip tone="success">Interesi u regjistrua</Chip>}
                </div>
              </div>
              <h2>{item.title}</h2>
              <p>{item.summary}</p>
              <dl>
                <div>
                  <dt>
                    <ShellIcon name="pin" size={16} />
                    Vendi
                  </dt>
                  <dd>{item.place}</dd>
                </div>
                <div>
                  <dt>
                    <ShellIcon name="clock" size={16} />
                    Kohëzgjatja
                  </dt>
                  <dd>{item.duration}</dd>
                </div>
              </dl>
              {problem && <ProblemNote problem={problem} module="volunteer" />}
              {done ? (
                <div className="pt-opportunity-next">
                  <p>
                    Ruhet vetëm interesi yt; ekipi nuk merr ende listë interesash dhe orari nuk caktohet.
                    Lajmet e ekipit i gjen te{" "}
                    <button className="pt-link" type="button" onClick={() => onNavigate("notifications")}>
                      Njoftimet
                    </button>
                    .
                  </p>
                  <button
                    className="pt-btn"
                    type="button"
                    disabled={Boolean(pending) && !busy}
                    aria-disabled={busy}
                    aria-label={`Tërhiq interesin për: ${item.title}`}
                    onClick={() => void change(item.id, item.title, true)}
                  >
                    {busy ? busyLabel : "Tërhiq interesin"}
                  </button>
                </div>
              ) : (
                <>
                  {withdrawn.includes(item.id) && (
                    <Note tone="success" quiet>
                      Interesi yt u tërhoq. Nëse ndryshon mendje, mund ta shprehësh sërish.
                    </Note>
                  )}
                  <button
                    className="pt-btn"
                    type="button"
                    disabled={Boolean(pending) && !busy}
                    aria-disabled={busy}
                    aria-label={`Shpreh interes për: ${item.title}`}
                    onClick={() => void change(item.id, item.title, false)}
                  >
                    {busy ? busyLabel : "Shpreh interes"}
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      <Note quiet>
        <strong>Regjistrohet vetëm interesi yt për një mundësi shembull.</strong>
        <p>
          Portali nuk mban pikë, renditje ose vlerësime për anëtarët dhe angazhimi vullnetar nuk ndryshon të
          drejtat e anëtarësimit.
        </p>
      </Note>
    </div>
  );
}
