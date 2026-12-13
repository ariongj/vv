"use client";

import { useRef, useState } from "react";
import { formatDateTime } from "@/lib/format";
import { organizationUnit } from "@/lib/organization";
import { plural, PortalNotification, Problem } from "./portal-data";
import { Chip, ProblemNote } from "./ui";

export type MarkReadResult = { ok: true; updated: number } | ({ ok: false } & Problem);

/** Where a follow-up leads; card: the home with the member card brought into view. */
type FollowUp = { module: string; label: string; card?: boolean };

/**
 * Where a notification of this kind leads, when it leads anywhere. A decision
 * on the application leads to the home screen: the status and its history
 * while the application is open, the member card once it is approved. A reply
 * to an idea leads to the ideas, where it shows under the idea.
 */
const followUps = (member: boolean): Record<string, FollowUp> => ({
  Anëtarësim: member
    ? { module: "dashboard", label: "Shiko kartelën e anëtarit", card: true }
    : { module: "dashboard", label: "Shiko statusin e aplikimit" },
  Ngjarje: { module: "events", label: "Hap ngjarjet" },
  ...(member ? { Ide: { module: "ideas", label: "Shiko idetë e tua" } } : {}),
});

/** The notice that an application was received predates any decision, so it never promises the member card. */
const SUBMITTED_TITLE = "Aplikimi u dorëzua";

function followUpFor(item: PortalNotification, member: boolean) {
  const followUp = followUps(member)[item.notification_type];
  if (followUp && member && item.title === SUBMITTED_TITLE)
    return { module: followUp.module, label: "Shiko statusin e anëtarësimit" };
  return followUp;
}

export function Notifications({
  items,
  member,
  onMarkRead,
  onNavigate,
  onOpenCard,
}: {
  items: PortalNotification[];
  /** Active membership changes where a decision leads. */
  member: boolean;
  /** Marks one notification, or all of them when no id is given. */
  onMarkRead: (id?: string) => Promise<MarkReadResult>;
  onNavigate: (module: string) => void;
  /** Opens the home with the member card in view and focused. */
  onOpenCard: () => void;
}) {
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [pending, setPending] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [announcement, setAnnouncement] = useState("");
  // Read during this visit: they stay in the unread view until it is left,
  // so the row does not vanish under the finger or the keyboard focus.
  const [keep, setKeep] = useState<string[]>([]);
  const rows = useRef(new Map<string, HTMLLIElement>());
  const heading = useRef<HTMLHeadingElement>(null);

  const unread = items.filter((item) => !item.read_at).length;
  const visible =
    filter === "unread" ? items.filter((item) => !item.read_at || keep.includes(item.id)) : items;

  function show(next: "all" | "unread") {
    setFilter(next);
    setKeep([]);
    setAnnouncement("");
  }

  async function mark(id?: string) {
    if (pending) return;
    setPending(id ?? "all");
    setProblem(null);
    setAnnouncement("");
    const flipped = items.filter((item) => !item.read_at && (!id || item.id === id)).map((item) => item.id);
    setKeep((current) => [...current, ...flipped]);
    // The control that was pressed disappears with the unread state; focus
    // moves to the row (or the list heading) instead of being dropped.
    if (id) rows.current.get(id)?.focus();
    else heading.current?.focus();
    const result = await onMarkRead(id);
    setPending("");
    if (!result.ok) {
      setKeep((current) => current.filter((item) => !flipped.includes(item)));
      setProblem({ message: result.message, signedOut: result.signedOut });
      return;
    }
    setAnnouncement(
      id
        ? "Njoftimi u shënua si i lexuar."
        : result.updated
          ? `${result.updated} ${plural(result.updated, "njoftim u shënua si i lexuar", "njoftime u shënuan si të lexuara")}.`
          : "Të gjitha njoftimet ishin tashmë të lexuara.",
    );
  }

  return (
    <section className="pt-card pt-inbox" aria-labelledby="pt-inbox-title">
      <h2 className="sr-only" id="pt-inbox-title" ref={heading} tabIndex={-1}>
        Kutia e njoftimeve
      </h2>
      <div className="pt-toolbar">
        <div className="pt-segments" role="group" aria-label="Filtro njoftimet">
          <button type="button" aria-pressed={filter === "all"} onClick={() => show("all")}>
            Të gjitha
          </button>
          <button type="button" aria-pressed={filter === "unread"} onClick={() => show("unread")}>
            Të palexuara
            {unread > 0 && <span className="pt-count">{unread}</span>}
          </button>
        </div>
        {items.length > 0 && (
          <button
            className="pt-btn"
            type="button"
            disabled={unread === 0 || Boolean(pending)}
            onClick={() => void mark()}
          >
            {pending === "all" ? "Duke shënuar…" : "Shëno të gjitha si të lexuara"}
          </button>
        )}
      </div>
      <p className="sr-only" role="status">
        {announcement}
      </p>
      {problem && (
        <div className="pt-inbox-problem">
          <ProblemNote problem={problem} module="notifications" />
        </div>
      )}
      {visible.length ? (
        <ul className="pt-notice-list">
          {visible.map((item) => {
            const isUnread = !item.read_at;
            const unit =
              item.target_unit_id && item.target_unit_id !== "national"
                ? organizationUnit(item.target_unit_id)?.name
                : null;
            const followUp = followUpFor(item, member);
            return (
              <li
                className={`pt-notice ${isUnread ? "is-unread" : "is-read"}`}
                key={item.id}
                tabIndex={-1}
                ref={(node) => {
                  if (node) rows.current.set(item.id, node);
                  else rows.current.delete(item.id);
                }}
              >
                <span className="pt-notice-dot" aria-hidden="true" />
                <div>
                  <div className="pt-notice-meta">
                    <Chip tone={isUnread ? "accent" : "neutral"}>{isUnread ? "E palexuar" : "E lexuar"}</Chip>
                    <span>{item.notification_type}</span>
                    {unit && <span>{unit}</span>}
                    <time dateTime={new Date(item.created_at).toISOString()}>
                      {formatDateTime(item.created_at, "short")}
                    </time>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                  {(isUnread || followUp) && (
                    <div className="pt-actions">
                      {isUnread && (
                        <button
                          className="pt-btn"
                          type="button"
                          disabled={Boolean(pending)}
                          aria-label={`Shëno si të lexuar: ${item.title}`}
                          onClick={() => void mark(item.id)}
                        >
                          Shëno si të lexuar
                        </button>
                      )}
                      {followUp && (
                        <button
                          className="pt-link"
                          type="button"
                          onClick={() => (followUp.card ? onOpenCard() : onNavigate(followUp.module))}
                        >
                          {followUp.label}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : items.length ? (
        <div className="empty-state">
          <strong>I ke lexuar të gjitha njoftimet.</strong>
          <p>Njoftimet e reja shfaqen këtu sapo të mbërrijnë.</p>
          <button className="pt-btn" type="button" onClick={() => show("all")}>
            Shfaq të gjitha
          </button>
        </div>
      ) : (
        <div className="empty-state">
          <strong>Nuk ke ende asnjë njoftim.</strong>
          <p>
            Këtu mbërrijnë njoftimet e Qendrës tënde, ndryshimet e statusit të aplikimit dhe lajmet për
            ngjarjet ku je regjistruar.
          </p>
          <button className="pt-btn" type="button" onClick={() => onNavigate("events")}>
            Shiko ngjarjet e ardhshme
          </button>
        </div>
      )}
    </section>
  );
}
