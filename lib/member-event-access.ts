// Whether an account may see and register for an event. The registration and the calendar file apply this one
// rule, so they never disagree about an event: it is published, public or for members, a members-only event
// needs active membership, and an event of a Centre or a Point needs the account's own unit, also while its
// application is still being reviewed.

/** An event as the registration and the calendar file read it. */
export type AccessibleEvent = {
  id: string;
  title: string;
  description: string;
  location: string;
  capacity: number;
  visibility: string;
  event_date: number;
  target_unit_id: string | null;
};

/** A refusal with the status and the sentence the registration answers with. */
export type EventRefusal = { status: 403 | 404 | 409; message: string };

type Unit = { center_id: string | null; point_id: string | null };

/** The Centre and Point of the account's active membership, through an approved application or a linked member. */
export function activeMembershipUnit(db: D1Database, userId: string) {
  return db
    .prepare(
      `SELECT center_id, point_id FROM (
      SELECT a.assigned_center_id AS center_id, a.assigned_point_id AS point_id FROM demo_application_profiles p
      JOIN demo_membership_applications a ON a.id = p.application_id
      WHERE p.auth_user_id = ? AND a.status = 'approved'
      UNION ALL
      SELECT m.local_center_id AS center_id, m.local_point_id AS point_id FROM demo_member_account_links l
      JOIN demo_members m ON m.id = l.member_id
      WHERE l.user_id = ? AND l.status = 'active' AND m.status = 'active'
    ) LIMIT 1`,
    )
    .bind(userId, userId)
    .first<Unit>();
}

/**
 * The event when this account may register for it, or the refusal. Registration closes when the event starts:
 * an event that started at or before `now` is refused with 409.
 */
export async function memberEventAccess(
  db: D1Database,
  userId: string,
  eventId: string,
  now: number,
): Promise<{ event: AccessibleEvent } | EventRefusal> {
  const event = await db
    .prepare(
      `SELECT id, title, description, location, capacity, visibility, event_date, target_unit_id FROM demo_admin_events
      WHERE id = ? AND status = 'published' AND visibility IN ('public', 'members')`,
    )
    .bind(eventId)
    .first<AccessibleEvent>();
  if (!event) return { status: 404, message: "Ngjarja nuk ekziston ose nuk është e publikuar për anëtarët." };
  if (event.event_date <= now) return { status: 409, message: "Regjistrimi për këtë ngjarje ka përfunduar." };
  const membership = await activeMembershipUnit(db, userId);
  if (event.visibility === "members" && !membership)
    return { status: 403, message: "Kjo ngjarje është vetëm për anëtarë aktivë." };
  // The same rule the portal uses to list events: a public event of a
  // Center is open to the people whose record belongs to that Center, also
  // while their application is still being reviewed.
  const unit =
    membership ??
    (await db
      .prepare(
        `SELECT a.assigned_center_id AS center_id, a.assigned_point_id AS point_id FROM demo_application_profiles p
        JOIN demo_membership_applications a ON a.id = p.application_id WHERE p.auth_user_id = ? LIMIT 1`,
      )
      .bind(userId)
      .first<Unit>());
  if (
    event.target_unit_id &&
    event.target_unit_id !== "national" &&
    event.target_unit_id !== unit?.center_id &&
    event.target_unit_id !== unit?.point_id
  )
    return { status: 403, message: "Kjo ngjarje nuk i përket Qendrës ose Pikës tënde." };
  return { event };
}

/**
 * A cancelled event this account was registered or waiting for: its own registration, and nothing else. The
 * calendar file then tells the member's calendar that the meeting was cancelled.
 */
export function ownCancelledEvent(db: D1Database, userId: string, eventId: string) {
  return db
    .prepare(
      `SELECT e.id, e.title, e.description, e.location, e.event_date FROM demo_rsvps r
      JOIN demo_admin_events e ON e.id = r.event_id
      WHERE r.user_id = ? AND r.event_id = ? AND r.status IN ('going', 'waitlist') AND e.status = 'cancelled' LIMIT 1`,
    )
    .bind(userId, eventId)
    .first<Pick<AccessibleEvent, "id" | "title" | "description" | "location" | "event_date">>();
}
