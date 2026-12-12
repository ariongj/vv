import { ensureDemoTables } from "@/lib/demo-db";

/**
 * The road into membership an account is already on. The data API refuses a
 * second road with the same checks; reading them here lets a page say so
 * before a form is filled in.
 */
export type AccountRoad = {
  application: {
    reference: string;
    status: string;
    /** The reason written with the decision that set the current status, when there is one. */
    reason: string | null;
    decidedAt: number | null;
  } | null;
  /** Member number of the membership this account is linked to. */
  linkedMember: string | null;
  /** Reference of an activation request that still waits for its decision. */
  pendingActivation: string | null;
};

export async function accountRoad(userId: string): Promise<AccountRoad> {
  const db = await ensureDemoTables();
  const [application, linked, pending] = await Promise.all([
    db
      .prepare(
        `SELECT a.reference_number, a.status, h.public_reason, h.created_at AS decided_at
      FROM demo_application_profiles p
      JOIN demo_membership_applications a ON a.id = p.application_id
      LEFT JOIN demo_application_status_history h ON h.id = (
        SELECT id FROM demo_application_status_history
        WHERE application_id = a.id AND to_status = a.status ORDER BY created_at DESC LIMIT 1)
      WHERE p.auth_user_id = ? LIMIT 1`,
      )
      .bind(userId)
      .first<{
        reference_number: string;
        status: string;
        public_reason: string | null;
        decided_at: number | null;
      }>(),
    db
      .prepare(
        `SELECT m.membership_number FROM demo_member_account_links l
      JOIN demo_members m ON m.id = l.member_id WHERE l.user_id = ? LIMIT 1`,
      )
      .bind(userId)
      .first<{ membership_number: string }>(),
    db
      .prepare(
        "SELECT reference_number FROM demo_activation_requests WHERE user_id = ? AND status = 'human_review' ORDER BY created_at DESC LIMIT 1",
      )
      .bind(userId)
      .first<{ reference_number: string }>(),
  ]);
  return {
    application: application
      ? {
          reference: application.reference_number,
          status: application.status,
          reason: application.public_reason?.trim() || null,
          decidedAt: application.decided_at ?? null,
        }
      : null,
    linkedMember: linked?.membership_number ?? null,
    pendingActivation: pending?.reference_number ?? null,
  };
}
