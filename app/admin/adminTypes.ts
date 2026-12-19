// The records the administration read of the data API returns, as the
// console's modules use them.

import type { ApiResult } from "./adminApi";

export type AdminRole = "coordinator" | "finance" | "privacy" | "auditor";

export type ApiApplication = {
  id: string;
  reference_number: string;
  status: string;
  assigned_center_id?: string;
  assigned_point_id?: string;
  submitted_at?: number;
  first_name?: string | null;
  last_name?: string | null;
  municipality?: string | null;
  phone?: string | null;
  personal_number_masked?: string | null;
  /** When the applicant answered a request for information and no one has decided since. */
  answered_at?: number | null;
};
/** One step of an application's decision history. */
export type ApplicationStep = {
  id: string;
  from_status?: string | null;
  to_status: string;
  /** The written reason, or the applicant's answer; withheld from the auditor for answers. */
  public_reason?: string | null;
  created_at: number;
  by_applicant?: number;
  /** The applicant's answer to a request for information. */
  is_answer?: number;
  by_me?: number;
  actor_name?: string | null;
};
export type ApiMember = {
  id: string;
  application_id?: string | null;
  application_reference?: string | null;
  membership_number: string;
  first_name: string;
  last_name: string;
  local_center_id?: string | null;
  local_point_id?: string | null;
  status: string;
  joined_at: number;
  updated_at: number;
};
export type AuditEntry = {
  id: string;
  actor_user_id?: string | null;
  /** The staff member's name, or the name on a member's profile. */
  actor_name?: string | null;
  /** The address of a staff account; members are never named by address here. */
  actor_email?: string | null;
  /**
   * Unknown: an account that acted before staff accounts were recorded, or one without a profile. Withheld: a
   * member's own step on a privacy request or an idea, kept without the account.
   */
  actor_kind?: "staff" | "member" | "system" | "unknown" | "withheld";
  /** The reference or title of the record the entry concerns, as people know it. */
  target_label?: string | null;
  action: string;
  target_type: string;
  target_id: string;
  safe_metadata_json: string;
  created_at: number;
};
export type Suggestion = {
  id: string;
  category: string;
  title: string;
  description?: string | null;
  status: string;
  private_submission: number;
  /** What the coordinator wrote to the member when the idea was answered or closed. */
  response_text?: string | null;
  responded_at?: number | null;
  created_at?: number;
  updated_at: number;
};
export type PrivacyRequest = {
  /** The member's own words; sent to the privacy role only. */
  details?: string | null;
  /** Who made the request; sent to the privacy role only. */
  requester_name?: string | null;
  requester_membership?: string | null;
  requester_email?: string | null;
  requester_application?: string | null;
  requester_application_status?: string | null;
  requester_phone?: string | null;
  requester_address?: string | null;
  /** The signed-in account made this request, so someone else on the team handles it. */
  is_own?: number | boolean | null;
  id: string;
  reference_number: string;
  request_type: string;
  status: string;
  owner_role: string;
  due_at: number;
  created_at: number;
  updated_at?: number;
};
/** One step in the history of a privacy request: a status change, an answer, a note, a correction or a copy. */
export type PrivacyNote = {
  id: string;
  request_id: string;
  kind: "status" | "answer" | "note" | "correction" | "export";
  from_status?: string | null;
  to_status?: string | null;
  body: string;
  created_at: number;
  by_me?: number;
};
export type AdminEvent = {
  id: string;
  title: string;
  description?: string;
  location?: string;
  event_date: number;
  visibility: string;
  capacity: number;
  target_unit_id: string;
  status: string;
  /** Sent back with an edit or a publication, so a draft changed by someone else in between is refused. */
  updated_at: number;
  /** People registered, and people on the waiting list. */
  going_count?: number;
  waitlist_count?: number;
};
export type ActivationRequest = {
  id: string;
  reference_number: string;
  member_number: string;
  claim_email?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  local_center_id?: string | null;
  user_id?: string | null;
  status: string;
  review_reason?: string | null;
  created_at: number;
  updated_at: number;
};
export type CampaignTest = {
  id: string;
  channel: string;
  language: string;
  title: string;
  body?: string;
  target_unit_id: string;
  recipient_count: number;
  status: string;
  created_at: number;
};
export type OrganizationUnitRow = {
  id: string;
  parent_id: string | null;
  unit_type: "national" | "center" | "point";
  name: string;
  municipality?: string | null;
  demo_only: number;
  status: string;
  sort_order: number;
  member_count: number;
  pending_count: number;
};
export type Contribution = {
  transaction_reference: string;
  amount_cents: number;
  payment_type: string;
  status: string;
  created_at: number;
};
export type CapacityConfiguration = {
  target_population: number;
  import_batch_size: number;
  peak_ballot_sessions: number;
  design_status: string;
  assumptions_json: string;
  updated_at: number;
};
export type PopulationCounters = {
  application_total: number;
  application_pending: number;
  demo_member_total: number;
  last_event_at: number;
  updated_at: number;
};
export type DataOperation = {
  id: string;
  operation_type: string;
  status: string;
  source_label: string;
  target_rows: number;
  batch_size: number;
  processed_rows: number;
  failed_rows: number;
  dry_run: number;
  requested_by_role: string;
  created_at: number;
  updated_at: number;
  completed_at?: number | null;
};
export type ListPage = {
  limit: number;
  nextCursor: string | null;
  hasMore: boolean;
  query: string;
  status: string;
  /** "oldest" or "newest" first, by the date the list is ordered by. */
  order?: string;
};
export type AdminAccess = { role: AdminRole; scope: "centers" | "national"; centerIds: string[] };
export type AdminData = {
  applications: ApiApplication[];
  /** The oldest applications that wait for a decision, for the dashboard. */
  pendingApplications?: ApiApplication[];
  applicationPage: ListPage;
  applicationCounts: Array<{ status: string; record_count: number }>;
  members: ApiMember[];
  memberPage: ListPage;
  suggestions: Suggestion[];
  privacyRequests: PrivacyRequest[];
  privacyNotes?: PrivacyNote[];
  adminEvents: AdminEvent[];
  campaignTests: CampaignTest[];
  organizationUnits: OrganizationUnitRow[];
  contributions: Contribution[];
  audits: AuditEntry[];
  capacity: CapacityConfiguration;
  population: PopulationCounters;
  dataOperations: DataOperation[];
  activationRequests: ActivationRequest[];
  financeSummary?: { record_count: number; amount_cents: number } | null;
  access?: AdminAccess | null;
};

/** What a list asks the console to read: filters, search text and the page cursor. */
export type AdminLoadOptions = {
  applicationStatus?: string;
  applicationOrder?: string;
  query?: string;
  cursor?: string | null;
  memberStatus?: string;
  memberOrder?: string;
  memberQuery?: string;
  memberCursor?: string | null;
};

/** Reloads the console data; resolves to whether the read succeeded. */
export type AdminReload = (options?: AdminLoadOptions) => Promise<boolean>;

/** Sends one action and resolves to the server's answer, so a dialog can show a refusal in place. */
export type AdminAction = <T = Record<string, unknown>>(
  key: string,
  body: Record<string, unknown>,
  success: string | ((data: T) => string),
  options?: { quietFailure?: boolean },
) => Promise<ApiResult<T>>;
