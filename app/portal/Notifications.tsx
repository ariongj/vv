"use client";

import { useRef, useState } from "react";
import { SafeLink as Link } from "../components/SafeLink";
import { ShellIcon, type ShellIconName } from "../components/ShellIcon";
import { formatDateTime } from "@/lib/format";
import { organizationUnit } from "@/lib/organization";
import { plural, PortalNotification, Problem } from "./portal-data";
import { Chip, EmptyState, ProblemNote } from "./ui";

export type MarkReadResult = { ok: true; updated: number } | ({ ok: false } & Problem);

/** The one item a notice is about: an event, a poll, an idea or a privacy request. */
export type NoticeTarget = { type: string; id: string };

/**
 * Where a follow-up leads; card: the home with the member card brought into
 * view; target: the item itself, opened in its module; href: a page outside
 * the portal.
 */
type FollowUp = { module: string; label: string; card?: boolean; target?: NoticeTarget; href?: string };

/** The privacy requests and their answers are listed in this module. */
const REQUESTS_MODULE = "requests";
/** The notice sent when a request to link an existing membership is refused. */
const NOT_LINKED = "nuk u lidh";

/**
 * Where a notification of this kind leads, when it names no item or the item
 * cannot be opened. A decision on the application leads to the home screen:
 * the status and its history while the application is open, the member card
 * once it is approved. A reply to an idea leads to the ideas, where it shows
 * under the idea.
 */
const followUps = (member: boolean): Record<string, FollowUp> => ({
  Anëtarësim: member
    ? { module: "dashboard", label: "Shiko kartelën e anëtarit", card: true }
    : { module: "dashboard", label: "Shiko statusin e aplikimit" },
  Ngjarje: { module: "events", label: "Hap ngjarjet" },
  ...(member ? { Ide: { module: "ideas", label: "Shiko idetë e tua" } } : {}),
  ...(member ? { Votim: { module: "voting", label: "Hap votimin" } } : {}),
  Privatësi: { module: REQUESTS_MODULE, label: "Shiko kërkesat e tua" },
});

/** The drawing for each kind of notice; a kind without one of its own is a bell. */
const NOTICE_ICONS: Record<string, ShellIconName> = {
  Anëtarësim: "idcard",
  Ngjarje: "calendar",
  Ide: "lightbulb",
  Votim: "ballot",
  Privatësi: "shield",
  Qendra: "megaphone",
};

/** The notice that an application was received predates any decision, so it never promises the member card. */
const SUBMITTED_TITLE = "Aplikimi u dorëzua";
/** The start of the notice sent when an event the member registered for is cancelled. */
const CANCELLED_TITLE = "Ngjarja u anulua";

/**
 * The follow-up of a notice that names its item. Polls and ideas belong to
 * active members, so without membership those notices lead nowhere, as before.
 */
function targetFollowUp(item: PortalNotification, member: boolean): FollowUp | undefined {
  if (!item.target_type || !item.target_id) return undefined;
  const target = { type: item.target_type, id: item.target_id };
  if (target.type === "event")
    return {
      module: "events",
      label: item.title.startsWith(CANCELLED_TITLE) ? "Shiko anulimin" : "Shiko ngjarjen",
      target,
    };
  if (target.type === "poll" && member) return { module: "voting", label: "Hap votimin", target };
  if (target.type === "idea" && member) return { module: "ideas", label: "Lexo përgjigjen", target };
  if (target.type === "privacy_request") return { module: REQUESTS_MODULE, label: "Shiko kërkesën", target };
  return undefined;
}

/**
 * Where a notice leads: its own item when the portal can open it, otherwise the module of its kind. A refused
 * request to link a membership leads to the activation page, where another number can be tried.
 */
function followUpFor(
  item: PortalNotification,
  member: boolean,
  openItems: boolean,
  activationRefused: boolean,
): FollowUp | undefined {
  const toItem = openItems ? targetFollowUp(item, member) : undefined;
  if (toItem) return toItem;
  if (activationRefused && item.notification_type === "Anëtarësim" && item.title.includes(NOT_LINKED))
    return { module: "dashboard", label: "Shiko kërkesën për aktivizim", href: "/aktivizo" };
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
  onOpenTarget,
  activationRefused = false,
}: {
  items: PortalNotification[];
  /** Active membership changes where a decision leads. */
  member: boolean;
  /** The account's latest request to link a membership was refused: its notice leads back to the request. */
  activationRefused?: boolean;
  /** Marks one notification, or all of them when no id is given. */
  onMarkRead: (id?: string) => Promise<MarkReadResult>;
  onNavigate: (module: string) => void;
  /** Opens the home with the member card in view and focused. */
  onOpenCard: () => void;
  /** Opens the one item a notice is about. Without it, a notice leads to the module of its kind. */
  onOpenTarget?: (target: NoticeTarget) => void;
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

  /**
   * Follows a notice to what it is about. Opening it is reading it: an unread
   * notice is marked read on the way, and the badge drops at once.
   */
  function follow(item: PortalNotification, followUp: FollowUp) {
    if (!item.read_at) void onMarkRead(item.id);
    if (followUp.target && onOpenTarget) return onOpenTarget(followUp.target);
    return followUp.card ? onOpenCard() : onNavigate(followUp.module);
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
            const followUp = followUpFor(item, member, Boolean(onOpenTarget), activationRefused);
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
                <span className="pt-notice-icon" aria-hidden="true">
                  <ShellIcon name={NOTICE_ICONS[item.notification_type] ?? "bell"} size={20} />
                  <span className="pt-notice-dot" />
                </span>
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
                      {followUp?.href ? (
                        <Link
                          className="pt-link"
                          href={followUp.href}
                          aria-label={`${followUp.label}: ${item.title}`}
                          onClick={() => {
                            if (!item.read_at) void onMarkRead(item.id);
                          }}
                        >
                          {followUp.label}
                        </Link>
                      ) : followUp ? (
                        <button
                          className="pt-link"
                          type="button"
                          aria-label={`${followUp.label}: ${item.title}`}
                          onClick={() => follow(item, followUp)}
                        >
                          {followUp.label}
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : items.length ? (
        <EmptyState
          art="njoftimet"
          title="I ke lexuar të gjitha njoftimet."
          action={
            <button className="pt-btn" type="button" onClick={() => show("all")}>
              Shfaq të gjitha
            </button>
          }
        />
      ) : (
        <EmptyState
          art="njoftimet"
          title="Nuk ke ende asnjë njoftim."
          action={
            <button className="pt-btn" type="button" onClick={() => onNavigate("events")}>
              Shiko ngjarjet e ardhshme
            </button>
          }
        />
      )}
    </section>
  );
}
