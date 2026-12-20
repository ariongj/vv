import { localizedContent } from "@/lib/content-language";
import { NextResponse } from "next/server";
import { birthDateError } from "@/lib/birth-date";
import { formatDateTime, formatNumber } from "@/lib/format";
import { audit, ensureDemoTables, reference, safeId, uniqueReference } from "@/lib/demo-db";
import { activeMembershipUnit, memberEventAccess } from "@/lib/member-event-access";
import { readLimitedText } from "@/lib/request-body";
import { publicEvents, publicNotices } from "@/lib/public-site";
import { waitPhrase } from "@/lib/wait-phrase";
import { allowedMethods, methodNotAllowed } from "@/lib/api-errors";
import {
  AdminRole,
  anotherStaffMemberHolds,
  getAdminAccess,
  getChatGPTUser,
  isAdminUser,
} from "@/app/chatgpt-auth";
import { centerForMunicipality, DEMO_ORGANIZATION_UNITS, organizationUnit } from "@/lib/organization";
import {
  ADDRESS_MAX_LENGTH,
  ANNUAL_CONTRIBUTION_CEILING_EUR,
  annualCeilingMessage,
  APPLICATION_REFERENCE_PREFIX,
  applicationReferenceCode,
  CONTACT_CHANNELS,
  caseVariants,
  PREFERRED_LANGUAGES,
  channelPhoneError,
  contributionCents,
  formatEuro,
  IDEA_CATEGORIES,
  isRecordId,
  LEGACY_APPLICATION_REFERENCE_PREFIX,
  memberNumberError,
  MONTHLY_LIMIT_MESSAGE,
  MONTHLY_PLEDGE_MAXIMUM_EUR,
  normalizeMemberNumber,
  oneOf,
  personNameError,
  phoneError,
  pledgeAmount,
  pledgeError,
  POPULATION_BATCH_SIZES,
  READ_NOTIFICATION_RETENTION_DAYS,
  registryEmailError,
  RESIDENCE_COUNTRIES,
  secretBallotElectorateError,
  SOURCE_LABEL_MAX_LENGTH,
  testIdentifierError,
  VOLUNTEER_OPPORTUNITY_IDS,
  withholdSmallSecretTallies,
  yearlyCents,
} from "./rules";
import { foldedNameSql, listOrder, looksLikeReference, nameSearchWords } from "./admin-search";
import {
  accountingCsv,
  dailyCsv,
  financePeriod,
  kosovoDay,
  monthlyCsv,
  type ContributionLine,
} from "./finance-period";
import {
  CORRECTABLE_FIELDS,
  PRIVACY_STATUS_WORDS,
  PRIVACY_TRANSITIONS,
  privacyMessageError,
  privacyNoteError,
  privacyStatusNotice,
} from "./privacy-rules";

type DemoAction = { action: string; adminRole?: AdminRole; actorRole?: AdminRole; [key: string]: unknown };

const responseHeaders = { "Cache-Control": "no-store", "X-Demo-Mode": "true" };
/**
 * No end time is stored, so a member's events stay listed until this long after their start: someone running late
 * can still look up the place. Registration closes at the start all the same.
 */
const EVENT_UNDER_WAY_MS = 4 * 3_600_000;
// The largest legitimate request is a CMS version; nothing needs more than this.
const MAX_BODY_BYTES = 64 * 1024;

/**
 * Every refusal has the same shape: a sentence in Albanian that can be shown
 * as it is, plus optional machine-readable hints (`field` names the input the
 * message belongs to, `code` names the situation).
 */
function fail(status: number, error: string, extra: { field?: string; code?: string } = {}) {
  return NextResponse.json({ error, ...extra }, { status, headers: responseHeaders });
}

/** Text input: a string is trimmed, a missing value is empty, anything else is refused by the caller. */
function textInput(value: unknown): string | null {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value.trim() : null;
}

async function readBody(request: Request): Promise<{ body: DemoAction } | { refusal: NextResponse }> {
  const mediaType = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (mediaType !== "application/json")
    return {
      refusal: fail(415, "Kërkesa duhet të dërgohet si JSON (Content-Type: application/json).", {
        code: "unsupported_media_type",
      }),
    };
  // Counted as it arrives, so an oversized upload is dropped instead of buffered.
  const read = await readLimitedText(request, MAX_BODY_BYTES);
  if ("tooLarge" in read)
    return {
      refusal: fail(413, "Kërkesa është shumë e madhe. Shkurto tekstin dhe provo përsëri.", {
        code: "payload_too_large",
      }),
    };
  let body: unknown;
  try {
    body = JSON.parse(read.text);
  } catch {
    return { refusal: fail(400, "Kërkesa nuk përmban JSON të vlefshëm.", { code: "invalid_json" }) };
  }
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    typeof (body as DemoAction).action !== "string"
  )
    return {
      refusal: fail(400, "Kërkesa duhet të përmbajë një veprim të vlefshëm.", { code: "invalid_action" }),
    };
  return { body: body as DemoAction };
}

/**
 * Last line of defence: whatever goes wrong inside a handler, the caller gets
 * a JSON body with an Albanian sentence and a fitting status. The technical
 * detail (exception text, SQL) goes to the server log only, under a short
 * incident code the person can quote.
 */
async function guarded(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    // Framework control flow (redirects, dynamic-rendering signals) is not a failure.
    if (error && typeof error === "object" && "digest" in error) throw error;
    const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    if (/UNIQUE constraint failed|SQLITE_CONSTRAINT/i.test(detail))
      return fail(
        409,
        "Ky rekord u krijua ose u ndryshua ndërkohë nga një kërkesë tjetër. Rifresko të dhënat dhe provo përsëri.",
        { code: "conflict" },
      );
    if (
      /SQLITE_BUSY|database is locked|migration is still running|D1_ERROR.*(overloaded|reset)/i.test(detail)
    )
      return NextResponse.json(
        { error: "Shërbimi është i zënë për një çast. Provo përsëri pas pak.", code: "busy" },
        { status: 503, headers: { ...responseHeaders, "Retry-After": "2" } },
      );
    const incident = crypto.randomUUID().slice(0, 8).toUpperCase();
    console.error(`[api/demo] incident ${incident}`, error);
    return NextResponse.json(
      {
        error: `Kërkesa nuk u krye për shkak të një gabimi në server. Provo përsëri; nëse përsëritet, njofto ekipin me kodin ${incident}.`,
        code: "server_error",
        incident,
      },
      { status: 500, headers: responseHeaders },
    );
  }
}

const refuseMethod = methodNotAllowed(["GET", "POST"]);

export const PUT = refuseMethod;
export const PATCH = refuseMethod;
export const DELETE = refuseMethod;
export const OPTIONS = allowedMethods(["GET", "POST"]);
const adminPermissions: Record<string, AdminRole[]> = {
  review_application: ["coordinator"],
  review_activation: ["coordinator"],
  create_poll: ["coordinator"],
  release_poll_results: ["auditor"],
  create_content_draft: ["coordinator"],
  create_content_version: ["coordinator"],
  publish_content: ["coordinator"],
  unpublish_content: ["coordinator"],
  create_event: ["coordinator"],
  edit_event: ["coordinator"],
  publish_event: ["coordinator"],
  cancel_event: ["coordinator"],
  close_poll: ["coordinator"],
  test_campaign: ["coordinator"],
  assign_suggestion: ["coordinator"],
  respond_suggestion: ["coordinator"],
  create_population_plan: ["coordinator"],
  update_privacy_request: ["privacy"],
  answer_privacy_request: ["privacy"],
  correct_privacy_profile: ["privacy"],
  export_privacy_subject: ["privacy"],
  generate_export: ["finance"],
};

/** Own keys only: names such as "constructor" exist on every object. */
function isAdminAction(action: string) {
  return Object.hasOwn(adminPermissions, action);
}

/** What a member does for themselves; the administrator principal of the Node runtime does none of it. */
const MEMBER_ACTIONS = new Set([
  "submit_application",
  "activate_membership",
  "submit_suggestion",
  "rsvp",
  "volunteer_interest",
  "simulate_contribution",
  "update_preferences",
  "enable_mfa",
  "mark_notifications_read",
  "create_privacy_request",
  "answer_information_request",
  "vote",
]);

function denied(action: string, role: AdminRole | undefined, assignedRoles: AdminRole[]) {
  if (!isAdminAction(action)) return null;
  const allowed = adminPermissions[action];
  if (role && assignedRoles.includes(role) && allowed.includes(role)) return null;
  return NextResponse.json(
    { error: "Ky rol nuk është i autorizuar për këtë veprim." },
    { status: 403, headers: responseHeaders },
  );
}

function requestedAdminRole(value: unknown): AdminRole | undefined {
  return ["coordinator", "finance", "privacy", "auditor"].includes(String(value))
    ? (value as AdminRole)
    : undefined;
}

function adminReadDenied(role: AdminRole | undefined, assignedRoles: AdminRole[], allowed: AdminRole[]) {
  if (role && assignedRoles.includes(role) && allowed.includes(role)) return null;
  return NextResponse.json(
    { error: "Roli i kërkuar nuk është i caktuar për këtë llogari." },
    { status: 403, headers: responseHeaders },
  );
}

/**
 * The Centers a role may read and act on; an empty list means the whole country. The Centers of an assignment
 * limit every role in it, so an auditor or finance officer assigned to Prishtina sees Prishtina, like the
 * coordinator beside them. "*", or an assignment without Centers (allowed only without the coordinator role), is
 * national.
 */
function centerScope(centerIds: string[]) {
  return centerIds.includes("*") ? [] : centerIds;
}

/**
 * Contributions belong to the Center of the person who made them: the Center their application was assigned to,
 * or the Center of the registry member their account is linked to. An empty scope is the whole country.
 */
function contributionScopeSql(scopedCenters: string[], column = "user_id") {
  if (!scopedCenters.length) return { sql: "", bindings: [] as string[] };
  const placeholders = scopedCenters.map(() => "?").join(",");
  return {
    sql: `${column} IN (SELECT p.auth_user_id FROM demo_application_profiles p
      JOIN demo_membership_applications a ON a.id = p.application_id WHERE a.assigned_center_id IN (${placeholders})
      UNION SELECT l.user_id FROM demo_member_account_links l
      JOIN demo_members m ON m.id = l.member_id WHERE m.local_center_id IN (${placeholders}))`,
    bindings: [...scopedCenters, ...scopedCenters],
  };
}

function unitAllowedForScope(unitId: string, scopedCenters: string[]) {
  const unit = organizationUnit(unitId);
  if (!unit) return false;
  if (!scopedCenters.length) return true;
  return unit.type === "center"
    ? scopedCenters.includes(unit.id)
    : unit.type === "point"
      ? Boolean(unit.parentId && scopedCenters.includes(unit.parentId))
      : false;
}

/**
 * An audit entry as the console reads it: who acted (a staff account by name and address, a member account by
 * the name on its profile) and the reference or title of the record it concerns, so the log can be read and
 * searched by what people know instead of internal identifiers.
 */
const AUDIT_TARGET_LABEL = `CASE l.target_type
    WHEN 'membership_application' THEN (SELECT reference_number FROM demo_membership_applications WHERE id = l.target_id)
    WHEN 'privacy_request' THEN (SELECT reference_number FROM demo_privacy_requests WHERE id = l.target_id)
    WHEN 'activation_request' THEN (SELECT reference_number FROM demo_activation_requests WHERE id = l.target_id)
    WHEN 'event' THEN (SELECT title FROM demo_admin_events WHERE id = l.target_id)
    WHEN 'poll' THEN (SELECT title FROM demo_polls WHERE id = l.target_id)
    WHEN 'content_item' THEN (SELECT title FROM demo_content_items WHERE id = l.target_id)
    WHEN 'contribution' THEN (SELECT transaction_reference FROM demo_contributions WHERE id = l.target_id)
    WHEN 'suggestion' THEN (SELECT title FROM demo_suggestions WHERE id = l.target_id)
    WHEN 'campaign' THEN (SELECT title FROM demo_campaign_tests WHERE id = l.target_id)
  END`;
/**
 * A member's own step on a privacy request or an idea. Who asked about their data reaches only the privacy role,
 * and who wrote an idea reaches nobody in the console, so the log keeps these steps without the account: no name,
 * no identifier to follow, and following an account never lists them.
 */
const AUDIT_ACTOR_WITHHELD = `(l.actor_user_id IS NOT NULL AND s.user_id IS NULL AND l.target_type IN ('privacy_request', 'suggestion'))`;
const AUDIT_SELECT = `SELECT l.id, CASE WHEN ${AUDIT_ACTOR_WITHHELD} THEN NULL ELSE l.actor_user_id END AS actor_user_id,
  l.action, l.target_type, l.target_id, l.safe_metadata_json, l.created_at,
  ${AUDIT_TARGET_LABEL} AS target_label,
  CASE WHEN ${AUDIT_ACTOR_WITHHELD} THEN NULL
    ELSE COALESCE(s.display_name, NULLIF(TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')), ''), acc.display_name) END AS actor_name,
  s.email AS actor_email,
  CASE WHEN l.actor_user_id IS NULL THEN 'system' WHEN s.user_id IS NOT NULL THEN 'staff'
    WHEN ${AUDIT_ACTOR_WITHHELD} THEN 'withheld'
    WHEN p.auth_user_id IS NOT NULL OR acc.id IS NOT NULL THEN 'member' ELSE 'unknown' END AS actor_kind
  FROM demo_audit_logs l
  LEFT JOIN demo_staff_directory s ON s.user_id = l.actor_user_id
  LEFT JOIN demo_application_profiles p ON p.auth_user_id = l.actor_user_id
  LEFT JOIN demo_auth_accounts acc ON acc.id = l.actor_user_id`;

/** The Center of an organisation unit: the unit itself for a Center, its parent for a Point, nothing nationally. */
const unitCenterSql = (unitColumn: string) =>
  `(SELECT CASE u.unit_type WHEN 'center' THEN u.id WHEN 'point' THEN u.parent_id END FROM demo_organization_units u WHERE u.id = ${unitColumn})`;

/** The Center the record of an audit entry belongs to, when it belongs to one. */
const AUDIT_TARGET_CENTER = `CASE l.target_type
    WHEN 'membership_application' THEN (SELECT assigned_center_id FROM demo_membership_applications WHERE id = l.target_id)
    WHEN 'activation_request' THEN (SELECT m.local_center_id FROM demo_activation_requests ar
      JOIN demo_members m ON m.membership_number = ar.member_number WHERE ar.id = l.target_id)
    WHEN 'event' THEN (SELECT ${unitCenterSql("e.target_unit_id")} FROM demo_admin_events e WHERE e.id = l.target_id)
    WHEN 'content_item' THEN (SELECT ${unitCenterSql("c.target_unit_id")} FROM demo_content_items c WHERE c.id = l.target_id)
    WHEN 'campaign' THEN (SELECT ${unitCenterSql("t.target_unit_id")} FROM demo_campaign_tests t WHERE t.id = l.target_id)
    WHEN 'poll' THEN (SELECT json_extract(audience_rule_json, '$.centerId') FROM demo_polls WHERE id = l.target_id)
    WHEN 'suggestion' THEN (SELECT local_center_id FROM demo_suggestions WHERE id = l.target_id)
  END`;

/** The member account a privacy request or a contribution in the audit belongs to. */
const AUDIT_TARGET_PERSON = `(CASE l.target_type
    WHEN 'privacy_request' THEN (SELECT user_id FROM demo_privacy_requests WHERE id = l.target_id)
    WHEN 'contribution' THEN (SELECT user_id FROM demo_contributions WHERE id = l.target_id)
    WHEN 'member_preferences' THEN l.actor_user_id
    WHEN 'notification' THEN l.actor_user_id
    WHEN 'opportunity' THEN l.actor_user_id
  END)`;

/**
 * The audit entries a role limited to Centers may read: its own, those about records of its Centers, those about
 * the members of its Centers, and the exports made for its Centers. National records and other Centers stay out.
 */
function auditScopeSql(scopedCenters: string[], viewerId: string) {
  if (!scopedCenters.length) return { sql: "", bindings: [] as string[] };
  const placeholders = scopedCenters.map(() => "?").join(",");
  const person = contributionScopeSql(scopedCenters, AUDIT_TARGET_PERSON);
  return {
    sql: `(l.actor_user_id = ? OR ${AUDIT_TARGET_CENTER} IN (${placeholders}) OR ${person.sql}
      OR (l.target_type = 'export' AND EXISTS (SELECT 1 FROM json_each(l.safe_metadata_json, '$.scope') WHERE value IN (${placeholders}))))`,
    bindings: [viewerId, ...scopedCenters, ...person.bindings, ...scopedCenters],
  };
}

/**
 * Every account that may vote, with its Center: an approved application, or a member of the register linked to a
 * portal account. A poll freezes this set when it opens (see create_poll).
 */
const ELIGIBLE_VOTERS_BY_CENTER = `SELECT p.auth_user_id AS user_id, a.assigned_center_id AS center_id FROM demo_application_profiles p
      JOIN demo_membership_applications a ON a.id = p.application_id
      WHERE a.status = 'approved'
      UNION
      SELECT l.user_id AS user_id, m.local_center_id AS center_id FROM demo_member_account_links l
      JOIN demo_members m ON m.id = l.member_id
      WHERE l.status = 'active' AND m.status = 'active'`;

/** The newest version members read of a content item, or null when nothing of it is published. */
const LIVE_VERSION =
  ", (SELECT MAX(v.version) FROM demo_content_versions v WHERE v.content_id = demo_content_items.id AND v.status = 'published') AS live_version";

/**
 * The `updated_at` of the event draft the console showed, so a change made by someone else in between is not
 * overwritten or published unseen. Null when the caller sent none; undefined when what was sent is not a time.
 */
function eventVersionInput(value: unknown): number | null | undefined {
  if (value === undefined || value === null) return null;
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

/** Why a draft found a moment earlier could not be changed: it was published, or someone else changed it. */
function eventChanged(after: { status: string } | null) {
  if (after?.status === "published")
    return fail(409, "Kjo ngjarje u publikua ndërkohë. Ndryshimet bëhen në një draft të ri.", {
      code: "event_published",
    });
  return fail(
    409,
    "Drafti u ndryshua ndërkohë nga dikush tjetër. Rifresko listën dhe kontrollo draftin para se të vazhdosh.",
    { code: "event_changed" },
  );
}

/**
 * The fields of an event as the console sends them, checked the same way for a new draft and for an edited one.
 * Missing optional fields take the defaults of a new draft.
 */
function eventInput(body: DemoAction, now: number, scopedCenters: string[]) {
  const title = textInput(body.title);
  if (title === null || !title)
    return { problem: fail(422, "Titulli i ngjarjes është i nevojshëm.", { field: "title" }) };
  if (title.length > 160)
    return { problem: fail(422, "Titulli mund të ketë më së shumti 160 shenja.", { field: "title" }) };
  const capacity = body.capacity === undefined || body.capacity === null ? 100 : body.capacity;
  if (typeof capacity !== "number" || !Number.isInteger(capacity) || capacity < 1 || capacity > 10000)
    return {
      problem: fail(422, "Kapaciteti duhet të jetë një numër i plotë ndërmjet 1 dhe 10.000.", {
        field: "capacity",
      }),
    };
  const visibility = String(body.visibility ?? "");
  if (!["public", "members"].includes(visibility))
    return {
      problem: fail(
        422,
        "Dukshmëria duhet të jetë public ose members. Ngjarjet private kërkojnë modul ftese që nuk është aktiv në QA.",
        { field: "visibility" },
      ),
    };
  const eventDate =
    body.eventDate === undefined || body.eventDate === null ? now + 7 * 86400000 : body.eventDate;
  if (typeof eventDate !== "number" || !Number.isFinite(eventDate) || eventDate <= now)
    return { problem: fail(422, "Zgjidh një datë të ardhshme për ngjarjen.", { field: "eventDate" }) };
  if (eventDate > now + 2 * 366 * 86400000)
    return {
      problem: fail(422, "Data e ngjarjes mund të jetë më së shumti dy vjet nga sot.", {
        field: "eventDate",
      }),
    };
  const description =
      body.description === undefined || body.description === null
        ? "Ngjarje QA e publikuar nga administrata."
        : textInput(body.description),
    location = body.location === undefined || body.location === null ? "Prishtinë" : textInput(body.location);
  if (description === null || description.length > 500)
    return {
      problem: fail(422, "Përshkrimi mund të ketë më së shumti 500 shenja.", { field: "description" }),
    };
  if (location === null || !location || location.length > 120)
    return {
      problem: fail(422, "Shkruaj vendin e ngjarjes me më së shumti 120 shenja.", { field: "location" }),
    };
  const targetUnitId = String(body.targetUnitId ?? "national");
  if (!unitAllowedForScope(targetUnitId, scopedCenters))
    return {
      problem: fail(403, "Njësia organizative nuk ekziston ose është jashtë fushës së këtij roli.", {
        field: "targetUnitId",
      }),
    };
  return {
    event: {
      title,
      capacity,
      visibility,
      eventDate: Math.round(eventDate),
      description,
      location,
      targetUnitId,
    },
  };
}

/**
 * What an account has used of the yearly contribution ceiling between `from` and `to`, as two SQL expressions:
 * its contributions, a monthly one counted twelve times, and the pledge of its application when the application
 * was submitted in that time and is still standing, a monthly pledge also twelve times. The wizard and the portal
 * therefore share one ceiling.
 */
function ceilingUsage(userId: string, from: number, to: number) {
  return {
    sql: `(COALESCE((SELECT SUM(CASE WHEN payment_type = 'recurring' THEN amount_cents * 12 ELSE amount_cents END)
        FROM demo_contributions WHERE user_id = ? AND created_at >= ? AND created_at < ?), 0))`,
    pledgeSql: `(COALESCE((SELECT CAST(json_extract(a.safe_demo_payload, '$.voluntaryContribution') AS INTEGER)
          * CASE WHEN json_extract(a.safe_demo_payload, '$.cadence') = 'monthly' THEN 1200 ELSE 100 END
        FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id = p.application_id
        WHERE p.auth_user_id = ? AND a.submitted_at >= ? AND a.submitted_at < ?
          AND a.status NOT IN ('declined', 'withdrawn')), 0))`,
    bindings: [userId, from, to],
  };
}

/** The Center a poll belongs to, or null for a national poll. */
function pollCenter(audienceRuleJson: string | null | undefined): string | null {
  try {
    const rule = JSON.parse(audienceRuleJson || "{}") as { centerId?: unknown };
    return typeof rule.centerId === "string" ? rule.centerId : null;
  } catch {
    return null;
  }
}

function unitsForScope(scopedCenters: string[]) {
  return DEMO_ORGANIZATION_UNITS.filter((unit) => unitAllowedForScope(unit.id, scopedCenters));
}

const preferenceChannels = ["email", "sms", "phone", "push"] as const;

function cleanChannels(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  const keys = Object.keys(source);
  if (
    keys.length !== preferenceChannels.length ||
    keys.some((key) => !preferenceChannels.includes(key as (typeof preferenceChannels)[number]))
  )
    return null;
  if (preferenceChannels.some((key) => !Object.hasOwn(source, key) || typeof source[key] !== "boolean"))
    return null;
  return Object.fromEntries(preferenceChannels.map((key) => [key, source[key] as boolean]));
}

/** Stored preferences, with every channel present; a damaged row reads as "nothing chosen". */
function storedChannels(json: string | null | undefined) {
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(json || "{}");
  } catch {
    parsed = null;
  }
  const source = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  return Object.fromEntries(preferenceChannels.map((key) => [key, source[key] === true]));
}

function boundedInteger(value: string | null, fallback: number, maximum: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, maximum) : fallback;
}

function paginationCursor(value: string | null) {
  if (!value) return null;
  const separator = value.indexOf(":");
  const timestamp = Number(value.slice(0, separator));
  const id = value.slice(separator + 1);
  return separator > 0 && Number.isFinite(timestamp) && id ? { timestamp, id } : null;
}

async function sha256Hex(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const APPLICATION_STATUS_LABELS: Record<string, string> = {
  submitted: "i dorëzuar",
  local_review: "në shqyrtim lokal",
  under_local_review: "në shqyrtim lokal",
  additional_information_requested: "në pritje të të dhënave shtesë",
  approved: "i miratuar",
  declined: "i refuzuar",
  withdrawn: "i tërhequr",
  suspended: "i pezulluar",
  archived: "i arkivuar",
};

/** People read sentences, not status codes. */
function applicationStatusLabel(status: string) {
  return APPLICATION_STATUS_LABELS[status] ?? "në gjendje të panjohur";
}

const REQUIRED_CONSENTS = {
  demo_terms: "Pranoj kushtet e mjedisit QA dhe e kuptoj se nuk krijohet anëtarësi zyrtare.",
  fictional_data_declaration: "Deklaroj se të dhënat e futura janë fiktive dhe përdoren vetëm për QA.",
  political_data_demo: "Jap pëlqim të qartë për simulimin e përpunimit të të dhënave politike.",
  demo_code_of_conduct: "Pranoj kodin e sjelljes dhe shqyrtimin njerëzor në mjedisin QA.",
} as const;

export function GET(request: Request) {
  return guarded(() => readData(request));
}

export function POST(request: Request) {
  return guarded(() => performAction(request));
}

async function readData(request: Request) {
  const url = new URL(request.url);
  const scope = url.searchParams.get("scope") ?? "member";
  const db = await ensureDemoTables();

  if (scope === "public") {
    // The same readers the public pages use, so the API and the pages show the same items.
    const [notices, events] = await Promise.all([
      publicNotices(url.searchParams.get("language")),
      publicEvents(),
    ]);
    return NextResponse.json(
      { demo: true, content: notices.items, contentLanguage: notices.language, events },
      { headers: responseHeaders },
    );
  }

  const user = await getChatGPTUser();
  if (!user)
    return NextResponse.json({ error: "Kyçu për të vazhduar." }, { status: 401, headers: responseHeaders });
  const userId = user.userId;
  const adminAccess = getAdminAccess(user);

  // Which account this browser is signed in as, so a page filled in for one
  // account notices when another tab signed in as someone else.
  if (scope === "session")
    return NextResponse.json({ demo: true, userId, email: user.email }, { headers: responseHeaders });

  if (["admin", "cms"].includes(scope) && !isAdminUser(user)) {
    return NextResponse.json(
      { error: "Kjo llogari nuk ka qasje administrative." },
      { status: 403, headers: responseHeaders },
    );
  }

  if (scope === "audit") {
    const role = requestedAdminRole(url.searchParams.get("adminRole"));
    const deniedRead = adminReadDenied(role, adminAccess.roles, [
      "coordinator",
      "finance",
      "privacy",
      "auditor",
    ]);
    if (deniedRead) return deniedRead;
    const where: string[] = [],
      bindings: (string | number)[] = [];
    if (role !== "auditor") {
      where.push("l.actor_user_id = ?");
      bindings.push(userId);
    }
    // An auditor whose assignment lists Centers reads what concerns those Centers, like every other role there.
    const auditCenters = role === "auditor" ? centerScope(adminAccess.centerIds) : [];
    const centerRule = auditScopeSql(auditCenters, userId);
    if (centerRule.sql) {
      where.push(centerRule.sql);
      bindings.push(...centerRule.bindings);
    }
    // The auditor can follow one account: "me" for the signed-in account, or the account of an entry.
    const actor = (url.searchParams.get("actor") || "").trim().slice(0, 120);
    if (role === "auditor" && actor) {
      where.push(`l.actor_user_id = ? AND NOT ${AUDIT_ACTOR_WITHHELD}`);
      bindings.push(actor === "me" ? userId : actor);
    }
    // Searched literally, also in the stored details and in the reference or title of the record.
    const query = (url.searchParams.get("query") || "").trim().slice(0, 80);
    if (query) {
      where.push(
        `(instr(lower(l.action), lower(?)) > 0 OR instr(lower(l.target_type), lower(?)) > 0 OR instr(lower(l.target_id), lower(?)) > 0
          OR instr(lower(l.safe_metadata_json), lower(?)) > 0 OR instr(lower(COALESCE(${AUDIT_TARGET_LABEL}, '')), lower(?)) > 0)`,
      );
      bindings.push(query, query, query, query, query);
    }
    const cursor = paginationCursor(url.searchParams.get("cursor"));
    if (cursor) {
      where.push("(l.created_at < ? OR (l.created_at = ? AND l.id < ?))");
      bindings.push(cursor.timestamp, cursor.timestamp, cursor.id);
    }
    const [rows, staff] = await db.batch<Record<string, unknown>>([
      db
        .prepare(
          `${AUDIT_SELECT} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY l.created_at DESC, l.id DESC LIMIT 51`,
        )
        .bind(...bindings),
      // Who can be followed: the staff accounts that acted in the console, in the Centers when the role has them.
      role === "auditor" && centerRule.sql
        ? db
            .prepare(
              `SELECT user_id, email, display_name FROM demo_staff_directory
            WHERE user_id IN (SELECT l.actor_user_id FROM demo_audit_logs l WHERE ${centerRule.sql})
            ORDER BY display_name, email LIMIT 100`,
            )
            .bind(...centerRule.bindings)
        : role === "auditor"
          ? db.prepare(
              "SELECT user_id, email, display_name FROM demo_staff_directory ORDER BY display_name, email LIMIT 100",
            )
          : db
              .prepare("SELECT user_id, email, display_name FROM demo_staff_directory WHERE user_id = ?")
              .bind(userId),
    ]);
    const entries = rows.results.slice(0, 50) as Array<{ id: string; created_at: number }>,
      last = entries.at(-1);
    return NextResponse.json(
      {
        entries,
        nextCursor: rows.results.length > 50 && last ? `${last.created_at}:${last.id}` : null,
        scope: role !== "auditor" ? "own" : centerRule.sql ? "centers" : "all",
        staff: staff.results,
        viewerId: userId,
        checkedAt: Date.now(),
      },
      { headers: responseHeaders },
    );
  }

  if (scope === "activation") {
    const activations = await db
      .prepare(
        "SELECT id, reference_number, member_number, status, review_reason, created_at, updated_at FROM demo_activation_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 20",
      )
      .bind(userId)
      .all();
    return NextResponse.json({ demo: true, activations: activations.results }, { headers: responseHeaders });
  }

  if (scope === "voting") {
    const adminView = url.searchParams.get("view") === "admin";
    if (adminView) {
      const role = requestedAdminRole(url.searchParams.get("adminRole"));
      const readError = adminReadDenied(role, adminAccess.roles, ["coordinator", "auditor"]);
      if (readError) return readError;
      if (!role)
        return NextResponse.json(
          { error: "Zgjidh një rol administrativ të caktuar nga serveri." },
          { status: 403, headers: responseHeaders },
        );
      const votingCenters = centerScope(adminAccess.centerIds);
      const pollScopeSql = votingCenters.length
        ? ` AND json_extract(p.audience_rule_json, '$.centerId') IN (${votingCenters.map(() => "?").join(",")})`
        : "";
      const resultRule =
        role === "auditor"
          ? "p.closes_at <= ?"
          : "((p.result_visibility = 'after_close' AND p.closes_at <= ?) OR (p.result_visibility = 'after_audit' AND p.results_released_at IS NOT NULL))";
      const [polls, pollOptions, pollVotes] = await db.batch<Record<string, unknown>>([
        db
          .prepare(
            `SELECT p.id, p.title, p.description, p.audience_rule_json, p.ballot_type, p.result_visibility,
          CASE WHEN p.status = 'open' AND p.closes_at <= ? THEN 'closed' ELSE p.status END AS status,
          p.opens_at, p.closes_at, p.results_released_at, p.created_at,
          CASE WHEN p.creator_user_id = ? THEN 1 ELSE 0 END AS created_by_current_user
          FROM demo_polls p WHERE 1 = 1${pollScopeSql} ORDER BY p.created_at DESC LIMIT 100`,
          )
          .bind(Date.now(), userId, ...votingCenters),
        db
          .prepare(
            `SELECT o.id, o.poll_id, o.label, o.position FROM demo_poll_options o
          JOIN demo_polls p ON p.id = o.poll_id WHERE 1 = 1${pollScopeSql} ORDER BY o.poll_id, o.position`,
          )
          .bind(...votingCenters),
        db
          .prepare(
            `SELECT v.poll_id, v.option_id, COUNT(*) AS vote_count
          FROM demo_poll_votes v JOIN demo_polls p ON p.id = v.poll_id
          WHERE ${resultRule}${pollScopeSql}
          GROUP BY v.poll_id, v.option_id`,
          )
          .bind(Date.now(), ...votingCenters),
      ]);
      const tallies = withholdSmallSecretTallies(polls.results, pollVotes.results);
      // Who could vote if a poll opened now: the same accounts create_poll freezes as voters. Members in the
      // register without a portal account are not among them, which is why this differs from the unit totals.
      const voterRows = await db
        .prepare(
          `SELECT center_id, COUNT(DISTINCT user_id) AS voter_count FROM (${ELIGIBLE_VOTERS_BY_CENTER})
          WHERE center_id IS NOT NULL${votingCenters.length ? ` AND center_id IN (${votingCenters.map(() => "?").join(",")})` : ""}
          GROUP BY center_id`,
        )
        .bind(...votingCenters)
        .all<{ center_id: string; voter_count: number }>();
      const national = votingCenters.length
        ? undefined
        : await db
            .prepare(`SELECT COUNT(DISTINCT user_id) AS voter_count FROM (${ELIGIBLE_VOTERS_BY_CENTER})`)
            .first<{ voter_count: number }>();
      // Whether the builder may offer results held for an audit: only when an
      // auditor other than this person could release them.
      const afterAudit = (votingCenters.length ? votingCenters : [null]).some((centerId) =>
        anotherStaffMemberHolds(user, "auditor", centerId),
      );
      return NextResponse.json(
        {
          demo: true,
          polls: tallies.polls,
          pollOptions: pollOptions.results,
          pollVotes: tallies.votes,
          voters: {
            national: national ? Number(national.voter_count) : null,
            centers: Object.fromEntries(
              voterRows.results.map((row) => [row.center_id, Number(row.voter_count)]),
            ),
          },
          resultRules: { afterClose: true, afterAudit },
        },
        { headers: responseHeaders },
      );
    }

    const [polls, pollOptions, pollVotes] = await db.batch<Record<string, unknown>>([
      db
        .prepare(
          `SELECT p.id, p.title, p.description, p.audience_rule_json, p.ballot_type, p.result_visibility,
        CASE WHEN p.status = 'open' AND p.closes_at <= ? THEN 'closed' ELSE p.status END AS status,
        p.opens_at, p.closes_at, CASE WHEN e.consumed_at IS NULL THEN 0 ELSE 1 END AS has_voted,
        r.receipt_code AS receipt,
        CASE WHEN (p.result_visibility = 'after_close' AND p.closes_at <= ?)
          OR (p.result_visibility = 'after_audit' AND p.results_released_at IS NOT NULL) THEN 1 ELSE 0 END AS results_available
        FROM demo_polls p
        JOIN demo_poll_eligibility e ON e.poll_id = p.id AND e.user_id = ?
        LEFT JOIN demo_poll_receipts r ON r.poll_id = p.id AND r.user_id = ?
        ORDER BY p.created_at DESC`,
        )
        .bind(Date.now(), Date.now(), userId, userId),
      db
        .prepare(
          `SELECT o.id, o.poll_id, o.label, o.position FROM demo_poll_options o
        JOIN demo_poll_eligibility e ON e.poll_id = o.poll_id AND e.user_id = ?
        ORDER BY o.poll_id, o.position`,
        )
        .bind(userId),
      db
        .prepare(
          `SELECT v.poll_id, v.option_id, COUNT(*) AS vote_count
        FROM demo_poll_votes v JOIN demo_polls p ON p.id = v.poll_id
        JOIN demo_poll_eligibility e ON e.poll_id = p.id AND e.user_id = ?
        WHERE (p.result_visibility = 'after_close' AND p.closes_at <= ?)
           OR (p.result_visibility = 'after_audit' AND p.results_released_at IS NOT NULL)
        GROUP BY v.poll_id, v.option_id`,
        )
        .bind(userId, Date.now()),
    ]);
    const tallies = withholdSmallSecretTallies(polls.results, pollVotes.results);
    return NextResponse.json(
      { demo: true, polls: tallies.polls, pollOptions: pollOptions.results, pollVotes: tallies.votes },
      { headers: responseHeaders },
    );
  }

  if (scope === "cms") {
    const role = requestedAdminRole(url.searchParams.get("adminRole"));
    const readError = adminReadDenied(role, adminAccess.roles, ["coordinator", "auditor"]);
    if (readError) return readError;
    const scopedCenters = role ? centerScope(adminAccess.centerIds) : [];
    const allowedUnits = unitsForScope(scopedCenters);
    const scopeIds = scopedCenters.length ? allowedUnits.map((unit) => unit.id) : [];
    if (scopedCenters.length && !scopeIds.length)
      return NextResponse.json(
        { error: "Qendra administrative nuk është e konfiguruar." },
        { status: 403, headers: responseHeaders },
      );
    // The versions of one item, newest first: what was published, what was withdrawn and what waits as a draft.
    const contentId = url.searchParams.get("contentId");
    if (contentId !== null) {
      if (!isRecordId(contentId)) return fail(422, "Zgjidh përmbajtjen.", { field: "contentId" });
      const item = await db
        .prepare("SELECT target_unit_id FROM demo_content_items WHERE id = ?")
        .bind(contentId)
        .first<{ target_unit_id: string }>();
      if (!item || (scopeIds.length && !scopeIds.includes(item.target_unit_id)))
        return fail(404, "Përmbajtja nuk u gjet brenda fushës së autorizuar.", { code: "not_found" });
      const versions = await db
        .prepare(
          "SELECT id, version, title, body, status, created_at FROM demo_content_versions WHERE content_id = ? ORDER BY version DESC LIMIT 20",
        )
        .bind(contentId)
        .all();
      return NextResponse.json({ demo: true, versions: versions.results }, { headers: responseHeaders });
    }
    const contentItems = scopeIds.length
      ? await db
          .prepare(
            `SELECT id, title, language, surface, body, target_unit_id, status, version, updated_at${LIVE_VERSION}
          FROM demo_content_items WHERE target_unit_id IN (${scopeIds.map(() => "?").join(",")})
          ORDER BY updated_at DESC, title LIMIT 100`,
          )
          .bind(...scopeIds)
          .all()
      : await db
          .prepare(
            `SELECT id, title, language, surface, body, target_unit_id, status, version, updated_at${LIVE_VERSION} FROM demo_content_items ORDER BY updated_at DESC, title LIMIT 100`,
          )
          .all();
    return NextResponse.json(
      {
        demo: true,
        contentItems: contentItems.results,
        organizationUnits: allowedUnits,
        access: { centerIds: scopedCenters },
      },
      { headers: responseHeaders },
    );
  }

  // The contribution register a page at a time, for the whole register or one month in Kosovo time, with the
  // totals of the same period.
  if (scope === "finance") {
    const role = requestedAdminRole(url.searchParams.get("adminRole"));
    const deniedRead = adminReadDenied(role, adminAccess.roles, ["finance", "auditor"]);
    if (deniedRead) return deniedRead;
    const period = financePeriod(url.searchParams.get("period"));
    if (period === "invalid")
      return fail(422, "Zgjidh një muaj nga lista ose të gjitha periudhat.", { field: "period" });
    const cursor = paginationCursor(url.searchParams.get("cursor"));
    const limit = boundedInteger(url.searchParams.get("limit"), 50, 100);
    const where: string[] = [];
    const bindings: Array<string | number> = [];
    if (period) {
      where.push("created_at >= ? AND created_at < ?");
      bindings.push(period.from, period.to);
    }
    // A role limited to Centers reads the contributions of those Centers only, as in its totals and exports.
    const financeScope = contributionScopeSql(centerScope(adminAccess.centerIds));
    if (financeScope.sql) {
      where.push(financeScope.sql);
      bindings.push(...financeScope.bindings);
    }
    const totals = await db
      .prepare(
        `SELECT COUNT(*) AS record_count, COALESCE(SUM(amount_cents), 0) AS amount_cents FROM demo_contributions${
          where.length ? ` WHERE ${where.join(" AND ")}` : ""
        }`,
      )
      .bind(...bindings)
      .first<{ record_count: number; amount_cents: number }>();
    if (cursor) {
      where.push("(created_at < ? OR (created_at = ? AND id < ?))");
      bindings.push(cursor.timestamp, cursor.timestamp, cursor.id);
    }
    const found = await db
      .prepare(
        `SELECT id, transaction_reference, amount_cents, payment_type, status, created_at FROM demo_contributions${
          where.length ? ` WHERE ${where.join(" AND ")}` : ""
        } ORDER BY created_at DESC, id DESC LIMIT ?`,
      )
      .bind(...bindings, limit + 1)
      .all<{ id: string; created_at: number }>();
    const page = found.results.slice(0, limit);
    const last = page.at(-1);
    const nextCursor = found.results.length > limit && last ? `${last.created_at}:${last.id}` : null;
    return NextResponse.json(
      {
        demo: true,
        contributions: page,
        period: period ? period.month : "all",
        periodSummary: totals,
        nextCursor,
        hasMore: Boolean(nextCursor),
        limit,
      },
      { headers: responseHeaders },
    );
  }

  // The decision history of one application: every written reason and every answer from the applicant. The
  // coordinator reads the answers; the auditor reviews the process and gets the same steps without their text.
  if (scope === "application_history") {
    if (!isAdminUser(user))
      return NextResponse.json(
        { error: "Kjo llogari nuk ka qasje administrative." },
        { status: 403, headers: responseHeaders },
      );
    const role = requestedAdminRole(url.searchParams.get("adminRole"));
    const deniedRead = adminReadDenied(role, adminAccess.roles, ["coordinator", "auditor"]);
    if (deniedRead || !role) return deniedRead ?? fail(403, "Zgjidh një rol administrativ.");
    const applicationId = url.searchParams.get("applicationId");
    if (!isRecordId(applicationId)) return fail(422, "Zgjidh aplikimin.", { field: "applicationId" });
    const scopedCenters = centerScope(adminAccess.centerIds);
    const application = await db
      .prepare(
        `SELECT a.id, p.auth_user_id FROM demo_membership_applications a
        LEFT JOIN demo_application_profiles p ON p.application_id = a.id
        WHERE a.id = ?${scopedCenters.length ? ` AND a.assigned_center_id IN (${scopedCenters.map(() => "?").join(",")})` : ""}`,
      )
      .bind(applicationId, ...scopedCenters)
      .first<{ id: string; auth_user_id: string | null }>();
    if (!application)
      return fail(404, "Aplikimi nuk u gjet brenda fushës së autorizuar.", { code: "not_found" });
    const history = await db
      .prepare(
        `SELECT h.id, h.from_status, h.to_status, h.created_at,
          (h.actor_user_id = ?) AS by_applicant, (h.actor_user_id = ?) AS by_me,
          (h.actor_user_id = ? AND h.from_status = 'additional_information_requested') AS is_answer,
          s.display_name AS actor_name,
          CASE WHEN h.actor_user_id = ? AND ? != 'coordinator' THEN NULL ELSE h.public_reason END AS public_reason
        FROM demo_application_status_history h
        LEFT JOIN demo_staff_directory s ON s.user_id = h.actor_user_id
        WHERE h.application_id = ? ORDER BY h.created_at, h.id`,
      )
      .bind(
        application.auth_user_id ?? "",
        userId,
        application.auth_user_id ?? "",
        application.auth_user_id ?? "",
        role,
        applicationId,
      )
      .all();
    return NextResponse.json({ history: history.results }, { headers: responseHeaders });
  }

  if (scope === "admin") {
    const role = requestedAdminRole(url.searchParams.get("adminRole"));
    const readError = adminReadDenied(role, adminAccess.roles, [
      "coordinator",
      "finance",
      "privacy",
      "auditor",
    ]);
    if (readError) return readError;
    if (!role)
      return NextResponse.json(
        { error: "Zgjidh një rol administrativ të caktuar nga serveri." },
        { status: 403, headers: responseHeaders },
      );
    const scopedCenters = centerScope(adminAccess.centerIds);
    const canSeeMembership = role === "coordinator" || role === "auditor";
    const canSeeFinance = role === "finance" || role === "auditor";
    const canSeePrivacy = role === "privacy" || role === "auditor";
    const canSeeOperations = role === "coordinator" || role === "auditor";
    const limit = boundedInteger(url.searchParams.get("limit"), 25, 100);
    const memberLimit = boundedInteger(url.searchParams.get("memberLimit"), 25, 100);
    const status = url.searchParams.get("applicationStatus") ?? "all";
    // An application is found by its reference or by the applicant's name; the text is echoed as it was typed.
    const searchText = (url.searchParams.get("query") ?? "")
      .trim()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .replace(/\s+/g, " ")
      .slice(0, 50);
    const search = searchText.replace(/[^a-zA-Z0-9-]/g, "").toUpperCase();
    const searchWords = nameSearchWords(searchText);
    const applicationOrder = listOrder(
      url.searchParams.get("applicationOrder"),
      ["oldest", "newest"],
      "newest",
    );
    const memberOrder = listOrder(url.searchParams.get("memberOrder"), ["oldest", "newest"], "newest");
    const cursor = paginationCursor(url.searchParams.get("cursor"));
    const memberStatus = ["all", "active", "suspended", "inactive"].includes(
      url.searchParams.get("memberStatus") ?? "",
    )
      ? String(url.searchParams.get("memberStatus"))
      : "all";
    const memberSearch = (url.searchParams.get("memberQuery") ?? "")
      .trim()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .replace(/\s+/g, " ")
      .slice(0, 50);
    const memberCursor = paginationCursor(url.searchParams.get("memberCursor"));
    const where: string[] = [];
    const bindings: Array<string | number> = [];
    if (scopedCenters.length) {
      where.push(`a.assigned_center_id IN (${scopedCenters.map(() => "?").join(",")})`);
      bindings.push(...scopedCenters);
    }
    if (status !== "all") {
      where.push("a.status = ?");
      bindings.push(status);
    }
    if (searchText) {
      const clauses: string[] = [];
      if (search && looksLikeReference(searchText)) {
        // People copy the reference with or without its fixed beginning, and either beginning also
        // finds the references issued before applications took APL-QA-.
        const code = applicationReferenceCode(search);
        clauses.push("(a.reference_number GLOB ? OR a.reference_number GLOB ? OR a.reference_number GLOB ?)");
        bindings.push(
          `${search}*`,
          `${APPLICATION_REFERENCE_PREFIX}-${code}*`,
          `${LEGACY_APPLICATION_REFERENCE_PREFIX}-${code}*`,
        );
      }
      if (searchWords.length) {
        // Every typed word must begin a word of the name, with or without diacritics.
        const name = foldedNameSql("COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')");
        clauses.push(`(${searchWords.map(() => `instr(${name}, ?) > 0`).join(" AND ")})`);
        bindings.push(...searchWords.map((word) => ` ${word}`));
      }
      where.push(clauses.length ? `(${clauses.join(" OR ")})` : "0");
    }
    if (cursor) {
      where.push(
        applicationOrder === "oldest"
          ? "(a.submitted_at > ? OR (a.submitted_at = ? AND a.id > ?))"
          : "(a.submitted_at < ? OR (a.submitted_at = ? AND a.id < ?))",
      );
      bindings.push(cursor.timestamp, cursor.timestamp, cursor.id);
    }
    // Contact details go only to the role that acts on applications and claims; the auditor reviews the process
    // and gets the same rows without them.
    const contactColumn = (column: string, name: string) =>
      role === "coordinator" ? `${column} AS ${name}` : `NULL AS ${name}`;
    // An application whose newest step is the applicant's answer to a request for information waits for the reviewer.
    const applicationColumns = `SELECT a.id, a.reference_number, a.status, a.assigned_center_id, a.assigned_point_id, a.submitted_at,
      p.first_name, p.last_name, p.municipality, ${contactColumn("p.phone", "phone")}, p.personal_number_masked,
      (SELECT CASE WHEN h.actor_user_id = p.auth_user_id AND h.from_status = 'additional_information_requested' THEN h.created_at END
        FROM demo_application_status_history h WHERE h.application_id = a.id ORDER BY h.created_at DESC, h.id DESC LIMIT 1) AS answered_at
      FROM demo_membership_applications a
      LEFT JOIN demo_application_profiles p ON p.application_id = a.id`;
    const applicationQuery = `${applicationColumns}
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY ${applicationOrder === "oldest" ? "a.submitted_at ASC, a.id ASC" : "a.submitted_at DESC, a.id DESC"} LIMIT ?`;
    // The dashboard's waiting work is the oldest applications that wait for a person, whatever the list shows.
    const pendingApplicationQuery = `${applicationColumns}
      WHERE a.status IN ('submitted', 'local_review', 'under_local_review', 'additional_information_requested')${
        scopedCenters.length ? ` AND a.assigned_center_id IN (${scopedCenters.map(() => "?").join(",")})` : ""
      }
      ORDER BY a.submitted_at ASC, a.id ASC LIMIT 6`;
    const memberWhere: string[] = [];
    const memberBindings: Array<string | number> = [];
    if (scopedCenters.length) {
      memberWhere.push(`m.local_center_id IN (${scopedCenters.map(() => "?").join(",")})`);
      memberBindings.push(...scopedCenters);
    }
    if (memberStatus !== "all") {
      memberWhere.push("m.status = ?");
      memberBindings.push(memberStatus);
    }
    if (memberSearch) {
      // LIKE ignores case only for ASCII letters, so the beginnings of a name
      // are also tried with Ë and Ç (and any other letter outside ASCII) in
      // the other case: "ëndr" finds "Ëndrra".
      const prefixes = caseVariants(memberSearch).map((variant) => `${variant}%`);
      const nameClauses = prefixes.flatMap(() => ["m.first_name LIKE ?", "m.last_name LIKE ?"]);
      // Also without diacritics, a first name with a surname, and any part of a compound surname.
      const words = nameSearchWords(memberSearch);
      const folded = foldedNameSql("m.first_name || ' ' || m.last_name");
      const wordClause = words.length
        ? ` OR (${words.map(() => `instr(${folded}, ?) > 0`).join(" AND ")})`
        : "";
      memberWhere.push(
        `(m.membership_number GLOB ? OR m.membership_number GLOB ? OR ${nameClauses.join(" OR ")}${wordClause})`,
      );
      memberBindings.push(
        `${memberSearch.toUpperCase()}*`,
        `VV-QA-${memberSearch.toUpperCase()}*`,
        ...prefixes.flatMap((prefix) => [prefix, prefix]),
        ...words.map((word) => ` ${word}`),
      );
    }
    if (memberCursor) {
      memberWhere.push(
        memberOrder === "oldest"
          ? "(m.joined_at > ? OR (m.joined_at = ? AND m.id > ?))"
          : "(m.joined_at < ? OR (m.joined_at = ? AND m.id < ?))",
      );
      memberBindings.push(memberCursor.timestamp, memberCursor.timestamp, memberCursor.id);
    }
    const memberQuery = `SELECT m.id, m.application_id, m.membership_number, m.first_name, m.last_name,
      m.local_center_id, m.local_point_id, m.status, m.joined_at, m.updated_at, a.reference_number AS application_reference
      FROM demo_members m LEFT JOIN demo_membership_applications a ON a.id = m.application_id
      ${memberWhere.length ? `WHERE ${memberWhere.join(" AND ")}` : ""}
      ORDER BY ${memberOrder === "oldest" ? "m.joined_at ASC, m.id ASC" : "m.joined_at DESC, m.id DESC"} LIMIT ?`;
    const centerPlaceholders = scopedCenters.map(() => "?").join(",");
    const applicationCountsQuery = scopedCenters.length
      ? db
          .prepare(
            `SELECT status, COUNT(*) AS record_count FROM demo_membership_applications WHERE assigned_center_id IN (${centerPlaceholders}) GROUP BY status`,
          )
          .bind(...scopedCenters)
      : db.prepare(
          "SELECT status, COUNT(*) AS record_count FROM demo_membership_applications GROUP BY status",
        );
    const suggestionsQuery = scopedCenters.length
      ? db
          .prepare(
            `SELECT id, category, title, body_encrypted AS description, status, private_submission, response_text, responded_at, created_at, updated_at FROM demo_suggestions WHERE local_center_id IN (${centerPlaceholders}) ORDER BY updated_at DESC LIMIT 50`,
          )
          .bind(...scopedCenters)
      : db.prepare(
          "SELECT id, category, title, body_encrypted AS description, status, private_submission, response_text, responded_at, created_at, updated_at FROM demo_suggestions ORDER BY updated_at DESC LIMIT 50",
        );
    const activationQuery = scopedCenters.length
      ? db
          .prepare(
            `SELECT ar.id, ar.reference_number, ar.member_number, ${contactColumn("ar.claim_email", "claim_email")}, ar.user_id, ar.status, ar.review_reason, ar.created_at, ar.updated_at,
          m.first_name, m.last_name, m.local_center_id
          FROM demo_activation_requests ar JOIN demo_members m ON m.membership_number = ar.member_number
          WHERE m.local_center_id IN (${centerPlaceholders}) ORDER BY ar.created_at DESC LIMIT 50`,
          )
          .bind(...scopedCenters)
      : db.prepare(
          `SELECT ar.id, ar.reference_number, ar.member_number, ${contactColumn("ar.claim_email", "claim_email")}, ar.user_id, ar.status, ar.review_reason, ar.created_at, ar.updated_at,
          m.first_name, m.last_name, m.local_center_id
          FROM demo_activation_requests ar JOIN demo_members m ON m.membership_number = ar.member_number
          ORDER BY ar.created_at DESC LIMIT 50`,
        );
    const auditCenterRule = auditScopeSql(scopedCenters, userId);
    const auditQuery =
      role === "auditor"
        ? db
            .prepare(
              `${AUDIT_SELECT}${auditCenterRule.sql ? ` WHERE ${auditCenterRule.sql}` : ""} ORDER BY l.created_at DESC, l.id DESC LIMIT 50`,
            )
            .bind(...auditCenterRule.bindings)
        : db
            .prepare(
              `${AUDIT_SELECT} WHERE l.actor_user_id = ? ORDER BY l.created_at DESC, l.id DESC LIMIT 50`,
            )
            .bind(userId);
    const populationQuery = scopedCenters.length
      ? db
          .prepare(
            `SELECT
          (SELECT COUNT(*) FROM demo_membership_applications WHERE assigned_center_id IN (${centerPlaceholders})) AS application_total,
          (SELECT COUNT(*) FROM demo_membership_applications WHERE assigned_center_id IN (${centerPlaceholders}) AND status IN ('submitted', 'local_review', 'under_local_review', 'additional_information_requested')) AS application_pending,
          (SELECT COUNT(*) FROM demo_members WHERE local_center_id IN (${centerPlaceholders}) AND status != 'inactive') AS demo_member_total,
          ? AS last_event_at, ? AS updated_at`,
          )
          .bind(...scopedCenters, ...scopedCenters, ...scopedCenters, Date.now(), Date.now())
      : db.prepare(
          "SELECT application_total, application_pending, demo_member_total, last_event_at, updated_at FROM demo_population_counters WHERE id = 'population-national'",
        );
    const organizationQuery = scopedCenters.length
      ? db
          .prepare(
            `SELECT u.id, u.parent_id, u.unit_type, u.name, u.municipality, u.demo_only, u.status, u.sort_order,
          CASE WHEN u.unit_type = 'center' THEN (SELECT COUNT(*) FROM demo_members m WHERE m.local_center_id = u.id AND m.status = 'active')
               WHEN u.unit_type = 'point' THEN (SELECT COUNT(*) FROM demo_members m WHERE m.local_point_id = u.id AND m.status = 'active')
               ELSE (SELECT COUNT(*) FROM demo_members m WHERE m.status = 'active') END AS member_count,
          CASE WHEN u.unit_type = 'center' THEN (SELECT COUNT(*) FROM demo_membership_applications a WHERE a.assigned_center_id = u.id AND a.status IN ('submitted','local_review','under_local_review','additional_information_requested'))
               WHEN u.unit_type = 'point' THEN (SELECT COUNT(*) FROM demo_membership_applications a WHERE a.assigned_point_id = u.id AND a.status IN ('submitted','local_review','under_local_review','additional_information_requested'))
               ELSE (SELECT COUNT(*) FROM demo_membership_applications a WHERE a.status IN ('submitted','local_review','under_local_review','additional_information_requested')) END AS pending_count
        FROM demo_organization_units u WHERE u.id IN (${scopedCenters.map(() => "?").join(",")}) OR u.parent_id IN (${scopedCenters.map(() => "?").join(",")}) ORDER BY u.sort_order`,
          )
          .bind(...scopedCenters, ...scopedCenters)
      : db.prepare(
          `SELECT u.id, u.parent_id, u.unit_type, u.name, u.municipality, u.demo_only, u.status, u.sort_order,
          CASE WHEN u.unit_type = 'center' THEN (SELECT COUNT(*) FROM demo_members m WHERE m.local_center_id = u.id AND m.status = 'active')
               WHEN u.unit_type = 'point' THEN (SELECT COUNT(*) FROM demo_members m WHERE m.local_point_id = u.id AND m.status = 'active')
               ELSE (SELECT COUNT(*) FROM demo_members m WHERE m.status = 'active') END AS member_count,
          CASE WHEN u.unit_type = 'center' THEN (SELECT COUNT(*) FROM demo_membership_applications a WHERE a.assigned_center_id = u.id AND a.status IN ('submitted','local_review','under_local_review','additional_information_requested'))
               WHEN u.unit_type = 'point' THEN (SELECT COUNT(*) FROM demo_membership_applications a WHERE a.assigned_point_id = u.id AND a.status IN ('submitted','local_review','under_local_review','additional_information_requested'))
               ELSE (SELECT COUNT(*) FROM demo_membership_applications a WHERE a.status IN ('submitted','local_review','under_local_review','additional_information_requested')) END AS pending_count
        FROM demo_organization_units u ORDER BY u.sort_order`,
        );
    const scopedEventQuery = scopedCenters.length
      ? db
          .prepare(
            `SELECT id, title, description, location, event_date, visibility, capacity, target_unit_id, status, created_at, updated_at,
          (SELECT COUNT(*) FROM demo_rsvps r WHERE r.event_id = demo_admin_events.id AND r.status = 'going') AS going_count,
          (SELECT COUNT(*) FROM demo_rsvps r WHERE r.event_id = demo_admin_events.id AND r.status = 'waitlist') AS waitlist_count
        FROM demo_admin_events WHERE target_unit_id IN (${scopedCenters.map(() => "?").join(",")})
          OR target_unit_id IN (SELECT id FROM demo_organization_units WHERE parent_id IN (${scopedCenters.map(() => "?").join(",")}))
        ORDER BY event_date LIMIT 50`,
          )
          .bind(...scopedCenters, ...scopedCenters)
      : db.prepare(
          `SELECT id, title, description, location, event_date, visibility, capacity, target_unit_id, status, created_at, updated_at,
          (SELECT COUNT(*) FROM demo_rsvps r WHERE r.event_id = demo_admin_events.id AND r.status = 'going') AS going_count,
          (SELECT COUNT(*) FROM demo_rsvps r WHERE r.event_id = demo_admin_events.id AND r.status = 'waitlist') AS waitlist_count
        FROM demo_admin_events ORDER BY event_date LIMIT 50`,
        );
    const scopedCampaignQuery = scopedCenters.length
      ? db
          .prepare(
            `SELECT id, channel, language, title, body, target_unit_id, recipient_count, status, created_at
        FROM demo_campaign_tests WHERE target_unit_id IN (${scopedCenters.map(() => "?").join(",")})
          OR target_unit_id IN (SELECT id FROM demo_organization_units WHERE parent_id IN (${scopedCenters.map(() => "?").join(",")}))
        ORDER BY created_at DESC LIMIT 20`,
          )
          .bind(...scopedCenters, ...scopedCenters)
      : db.prepare(
          "SELECT id, channel, language, title, body, target_unit_id, recipient_count, status, created_at FROM demo_campaign_tests ORDER BY created_at DESC LIMIT 20",
        );
    // Everything this role may see is read in one round trip and from one
    // snapshot, so a list and the totals next to it always agree.
    const sections: Record<string, ReturnType<typeof db.prepare>> = { audits: auditQuery };
    if (canSeeMembership) {
      sections.applications = db.prepare(applicationQuery).bind(...bindings, limit + 1);
      sections.pendingApplications = db.prepare(pendingApplicationQuery).bind(...scopedCenters);
      sections.members = db.prepare(memberQuery).bind(...memberBindings, memberLimit + 1);
      sections.applicationCounts = applicationCountsQuery;
      sections.suggestions = suggestionsQuery;
    }
    if (canSeeFinance) {
      const contributionScope = contributionScopeSql(scopedCenters);
      const contributionWhere = contributionScope.sql ? `WHERE ${contributionScope.sql}` : "";
      sections.contributions = db
        .prepare(
          `SELECT id, transaction_reference, amount_cents, payment_type, status, created_at FROM demo_contributions ${contributionWhere} ORDER BY created_at DESC LIMIT 50`,
        )
        .bind(...contributionScope.bindings);
      sections.financeSummary = db
        .prepare(
          `SELECT COUNT(*) AS record_count, COALESCE(SUM(amount_cents), 0) AS amount_cents FROM demo_contributions ${contributionWhere}`,
        )
        .bind(...contributionScope.bindings);
    }
    // The member's own words, who they are and what the team did with the request reach only the privacy role,
    // which acts on them. The auditor checks the process: type, state, deadline and reference, without the text.
    // A role limited to Centers sees the requests of the members of those Centers, like the rest of its work.
    const privacyScope = contributionScopeSql(scopedCenters, "r.user_id");
    const privacyWhere = privacyScope.sql ? `WHERE ${privacyScope.sql}` : "";
    if (role === "privacy") {
      sections.privacyRequests = db
        .prepare(
          `SELECT r.id, r.reference_number, r.request_type, r.status, r.owner_role, r.due_at, r.created_at, r.updated_at, d.details,
          (r.user_id = ?) AS is_own,
          COALESCE(NULLIF(TRIM(COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')), ''),
            NULLIF(TRIM(COALESCE(lm.first_name, '') || ' ' || COALESCE(lm.last_name, '')), '')) AS requester_name,
          COALESCE(am.membership_number, lm.membership_number) AS requester_membership,
          acc.email AS requester_email, a.reference_number AS requester_application,
          a.status AS requester_application_status, p.phone AS requester_phone, p.address AS requester_address
        FROM demo_privacy_requests r
        LEFT JOIN demo_privacy_request_details d ON d.request_id = r.id
        LEFT JOIN demo_application_profiles p ON p.auth_user_id = r.user_id
        LEFT JOIN demo_membership_applications a ON a.id = p.application_id
        LEFT JOIN demo_members am ON am.application_id = a.id
        LEFT JOIN demo_member_account_links l ON l.user_id = r.user_id AND l.status = 'active'
        LEFT JOIN demo_members lm ON lm.id = l.member_id
        LEFT JOIN demo_auth_accounts acc ON acc.id = r.user_id
        ${privacyWhere}
        ORDER BY r.created_at DESC LIMIT 50`,
        )
        .bind(userId, ...privacyScope.bindings);
      sections.privacyNotes = db
        .prepare(
          `SELECT n.id, n.request_id, n.kind, n.from_status, n.to_status, n.body, n.created_at,
          (n.author_user_id = ?) AS by_me
        FROM demo_privacy_request_notes n
        WHERE n.request_id IN (SELECT r.id FROM demo_privacy_requests r ${privacyWhere} ORDER BY r.created_at DESC LIMIT 50)
        ORDER BY n.created_at, n.id`,
        )
        .bind(userId, ...privacyScope.bindings);
    } else if (canSeePrivacy)
      sections.privacyRequests = db
        .prepare(
          `SELECT r.id, r.reference_number, r.request_type, r.status, r.owner_role, r.due_at, r.created_at, r.updated_at, NULL AS details
          FROM demo_privacy_requests r ${privacyWhere} ORDER BY r.created_at DESC LIMIT 50`,
        )
        .bind(...privacyScope.bindings);
    if (canSeeOperations) {
      sections.adminEvents = scopedEventQuery;
      sections.campaignTests = scopedCampaignQuery;
      sections.capacity = db.prepare(
        "SELECT target_population, import_batch_size, peak_ballot_sessions, design_status, assumptions_json, updated_at FROM demo_capacity_configuration WHERE id = 'capacity-national'",
      );
      sections.population = populationQuery;
      // Import plans are national; a role limited to Centers neither makes nor reads them.
      if (!scopedCenters.length)
        sections.dataOperations = db.prepare(
          "SELECT id, operation_type, status, source_label, target_rows, batch_size, processed_rows, failed_rows, dry_run, requested_by_role, created_at, updated_at, completed_at FROM demo_data_operations ORDER BY created_at DESC LIMIT 20",
        );
      sections.activationRequests = activationQuery;
      sections.organizationUnits = organizationQuery;
    }
    const sectionNames = Object.keys(sections);
    const sectionResults = await db.batch<Record<string, unknown>>(
      sectionNames.map((name) => sections[name]),
    );
    // A section the role may not see is an empty list, or null for a single record.
    const rows = (name: string) => ({ results: sectionResults[sectionNames.indexOf(name)]?.results ?? [] });
    const record = (name: string) => rows(name).results[0] ?? null;
    const applications = rows("applications"),
      pendingApplications = rows("pendingApplications"),
      members = rows("members"),
      applicationCounts = rows("applicationCounts"),
      suggestions = rows("suggestions"),
      contributions = rows("contributions"),
      audits = rows("audits"),
      privacyRequests = rows("privacyRequests"),
      privacyNotes = rows("privacyNotes"),
      adminEvents = rows("adminEvents"),
      campaignTests = rows("campaignTests"),
      dataOperations = rows("dataOperations"),
      activationRequests = rows("activationRequests"),
      organizationUnits = rows("organizationUnits");
    const capacity = record("capacity"),
      population = record("population"),
      financeSummary = record("financeSummary");
    const page = applications.results.slice(0, limit);
    const last = page.at(-1) as { id?: string; submitted_at?: number } | undefined;
    const nextCursor =
      applications.results.length > limit && last?.id && last.submitted_at
        ? `${last.submitted_at}:${last.id}`
        : null;
    const memberPageRows = members.results.slice(0, memberLimit);
    const lastMember = memberPageRows.at(-1) as { id?: string; joined_at?: number } | undefined;
    const nextMemberCursor =
      members.results.length > memberLimit && lastMember?.id && lastMember.joined_at
        ? `${lastMember.joined_at}:${lastMember.id}`
        : null;
    return NextResponse.json(
      {
        demo: true,
        applications: page,
        pendingApplications: pendingApplications.results,
        applicationPage: {
          limit,
          nextCursor,
          hasMore: Boolean(nextCursor),
          query: searchText,
          status,
          order: applicationOrder,
        },
        members: memberPageRows,
        memberPage: {
          limit: memberLimit,
          nextCursor: nextMemberCursor,
          hasMore: Boolean(nextMemberCursor),
          query: memberSearch,
          status: memberStatus,
          order: memberOrder,
        },
        applicationCounts: applicationCounts.results,
        suggestions: suggestions.results,
        contributions: contributions.results,
        audits: audits.results,
        privacyRequests: privacyRequests.results,
        privacyNotes: privacyNotes.results,
        adminEvents: adminEvents.results,
        campaignTests: campaignTests.results,
        organizationUnits: organizationUnits.results,
        capacity,
        population,
        dataOperations: dataOperations.results,
        activationRequests: activationRequests.results,
        financeSummary,
        access: { role, scope: scopedCenters.length ? "centers" : "national", centerIds: scopedCenters },
      },
      { headers: responseHeaders },
    );
  }

  if (scope !== "member")
    return NextResponse.json(
      { error: "Fushë e panjohur e të dhënave." },
      { status: 400, headers: responseHeaders },
    );
  const yearUsage = ceilingUsage(
    userId,
    Date.UTC(new Date().getUTCFullYear(), 0, 1),
    Date.UTC(new Date().getUTCFullYear() + 1, 0, 1),
  );
  // One round trip and one consistent snapshot for everything the portal shows.
  const [
    accountRows,
    linkedMemberRows,
    history,
    suggestions,
    rsvps,
    contributions,
    contributionSummaryRows,
    preferenceRows,
    notifications,
    volunteerInterests,
    privacyRequests,
    events,
    content,
    cancelledEvents,
    pastEvents,
    privacyNotes,
    activationRows,
  ] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT a.id, a.reference_number, a.status, a.assigned_center_id, a.assigned_point_id, a.submitted_at, a.updated_at,
      p.first_name, p.last_name, p.birth_date, p.municipality, p.country, p.phone, p.preferred_language
      FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id = p.application_id
      WHERE p.auth_user_id = ? LIMIT 1`,
      )
      .bind(userId),
    db
      .prepare(
        `SELECT m.id, m.membership_number AS reference_number, m.status, m.local_center_id AS assigned_center_id, m.local_point_id AS assigned_point_id,
      m.joined_at AS submitted_at, m.updated_at, m.first_name, m.last_name,
      '' AS birth_date, '' AS municipality,
      'Kosovë' AS country, '' AS phone, 'Shqip' AS preferred_language
      FROM demo_member_account_links l JOIN demo_members m ON m.id = l.member_id
      WHERE l.user_id = ? AND l.status = 'active' LIMIT 1`,
      )
      .bind(userId),
    db
      .prepare(
        `SELECT h.id, h.from_status, h.to_status, h.public_reason, h.created_at
      FROM demo_application_status_history h JOIN demo_application_profiles p ON p.application_id = h.application_id
      WHERE p.auth_user_id = ? ORDER BY h.created_at DESC LIMIT 20`,
      )
      .bind(userId),
    db
      .prepare(
        "SELECT id, category, title, body_encrypted AS description, status, private_submission, response_text, responded_at, created_at, updated_at FROM demo_suggestions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
      )
      .bind(userId),
    db
      .prepare(
        "SELECT id, event_id, status, updated_at FROM demo_rsvps WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50",
      )
      .bind(userId),
    db
      .prepare(
        "SELECT id, transaction_reference, amount_cents, payment_type, status, created_at FROM demo_contributions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
      )
      .bind(userId),
    db
      .prepare(`SELECT ${yearUsage.sql} AS contribution_cents, ${yearUsage.pledgeSql} AS pledge_cents`)
      .bind(...yearUsage.bindings, ...yearUsage.bindings),
    db
      .prepare("SELECT channels_json, mfa_enabled, updated_at FROM demo_member_preferences WHERE user_id = ?")
      .bind(userId),
    db
      .prepare(
        "SELECT id, notification_type, title, body, target_unit_id, target_type, target_id, created_at, read_at FROM demo_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100",
      )
      .bind(userId),
    db
      .prepare(
        "SELECT id, opportunity_id, status, updated_at FROM demo_volunteer_interests WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50",
      )
      .bind(userId),
    db
      .prepare(
        "SELECT r.id, r.reference_number, r.request_type, r.status, r.owner_role, r.due_at, r.created_at, r.updated_at, d.details FROM demo_privacy_requests r LEFT JOIN demo_privacy_request_details d ON d.request_id = r.id WHERE r.user_id = ? ORDER BY r.created_at DESC LIMIT 50",
      )
      .bind(userId),
    // Both rules the list applies below run here first, before the limit, so events the account is not shown never
    // push its own off the list: a members-only event needs active membership (an approved application, or an
    // active link to an active member), and an event of a Centre or a Point needs the account's own unit, which is
    // the linked member's when the account has an active link and its application's otherwise. The filter below
    // stays the authority. going_count is a count only, the same the console shows; it names nobody. A published
    // event is not edited again, so its last change is its publication.
    db
      .prepare(
        `SELECT e.id, e.title, e.description, e.location, e.event_date, e.visibility, e.capacity, e.target_unit_id,
      e.updated_at AS published_at,
      (SELECT COUNT(*) FROM demo_rsvps r WHERE r.event_id = e.id AND r.status = 'going') AS going_count
      FROM demo_admin_events e
      WHERE e.status = 'published' AND e.visibility IN ('public', 'members') AND e.event_date >= ?
        AND (e.visibility = 'public'
          OR EXISTS (SELECT 1 FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id = p.application_id
            WHERE p.auth_user_id = ? AND a.status = 'approved')
          OR EXISTS (SELECT 1 FROM demo_member_account_links l JOIN demo_members m ON m.id = l.member_id
            WHERE l.user_id = ? AND l.status = 'active' AND m.status = 'active'))
        AND (e.target_unit_id = 'national' OR e.target_unit_id IN (
          SELECT m.local_center_id FROM demo_member_account_links l JOIN demo_members m ON m.id = l.member_id WHERE l.user_id = ? AND l.status = 'active'
          UNION SELECT m.local_point_id FROM demo_member_account_links l JOIN demo_members m ON m.id = l.member_id WHERE l.user_id = ? AND l.status = 'active'
          UNION SELECT a.assigned_center_id FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id = p.application_id WHERE p.auth_user_id = ?
            AND NOT EXISTS (SELECT 1 FROM demo_member_account_links WHERE user_id = ? AND status = 'active')
          UNION SELECT a.assigned_point_id FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id = p.application_id WHERE p.auth_user_id = ?
            AND NOT EXISTS (SELECT 1 FROM demo_member_account_links WHERE user_id = ? AND status = 'active')))
      ORDER BY e.event_date LIMIT 50`,
      )
      .bind(Date.now() - EVENT_UNDER_WAY_MS, ...Array.from({ length: 8 }, () => userId)),
    db.prepare(
      `SELECT v.content_id AS id, v.title, v.language, v.surface, v.body, v.target_unit_id, v.version, v.created_at AS updated_at
      FROM demo_content_versions v JOIN (
        SELECT content_id, MAX(version) AS version FROM demo_content_versions WHERE status = 'published' GROUP BY content_id
      ) latest ON latest.content_id = v.content_id AND latest.version = v.version
      WHERE v.surface IN ('public', 'member', 'resources') ORDER BY v.created_at DESC LIMIT 100`,
    ),
    // The member's own registrations only: a meeting they held a place or waited for that was cancelled in the
    // last week, with the organiser's reason they were already told, and the meetings they were registered for.
    db
      .prepare(
        `SELECT e.id, e.title, e.location, e.event_date, e.target_unit_id, e.visibility, e.capacity, e.cancel_reason, r.status AS rsvp_status
      FROM demo_rsvps r JOIN demo_admin_events e ON e.id = r.event_id
      WHERE r.user_id = ? AND r.status IN ('going', 'waitlist') AND e.status = 'cancelled' AND e.updated_at >= ?
      ORDER BY e.event_date LIMIT 20`,
      )
      .bind(userId, Date.now() - 7 * 86_400_000),
    db
      .prepare(
        `SELECT e.id, e.title, e.description, e.location, e.event_date, e.target_unit_id, e.visibility, e.capacity
      FROM demo_rsvps r JOIN demo_admin_events e ON e.id = r.event_id
      WHERE r.user_id = ? AND r.status = 'going' AND e.status = 'published' AND e.event_date < ? AND e.event_date >= ?
      ORDER BY e.event_date DESC LIMIT 20`,
      )
      .bind(userId, Date.now() - EVENT_UNDER_WAY_MS, Date.now() - 60 * 86_400_000),
    // What the team wrote to the member about their own requests: answers, the messages of a change of state and
    // corrections, which the console says the member reads word for word. Internal notes and who wrote each line
    // are never read here.
    db
      .prepare(
        `SELECT n.request_id, n.kind, n.to_status, n.body, n.created_at
      FROM demo_privacy_request_notes n JOIN demo_privacy_requests r ON r.id = n.request_id
      WHERE r.user_id = ? AND n.kind IN ('answer', 'status', 'correction') AND n.body != ''
      ORDER BY n.created_at DESC LIMIT 100`,
      )
      .bind(userId),
    // The account's own latest request to link an existing membership, with the reason written for this person,
    // as the activation page already shows it.
    db
      .prepare(
        `SELECT reference_number, status, review_reason, created_at, updated_at
      FROM demo_activation_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`,
      )
      .bind(userId),
  ]);
  const linkedRow = linkedMemberRows.results[0] ?? null;
  const account = accountRows.results[0] ?? null,
    // A member linked from the registry has no municipality of their own on
    // record; it is the one of their Center, written as the organisation writes it.
    linkedMember = linkedRow && {
      ...linkedRow,
      municipality: organizationUnit(String(linkedRow.assigned_center_id ?? ""))?.municipality ?? "",
    },
    contributionSummary = contributionSummaryRows.results[0] ?? null,
    preferences = preferenceRows.results[0] ?? null;
  const pref = preferences as { channels_json?: string; mfa_enabled?: number; updated_at?: number } | null;
  const accountRecord = account as {
    preferred_language?: string;
    status?: string;
    assigned_center_id?: string | null;
    assigned_point_id?: string | null;
  } | null;
  const linkedRecord = linkedMember as {
    status?: string;
    assigned_center_id?: string | null;
    assigned_point_id?: string | null;
  } | null;
  const hasActiveMembership = accountRecord?.status === "approved" || linkedRecord?.status === "active";
  const memberRecord = linkedRecord ?? accountRecord;
  const visibleEvents = events.results.filter((event) => {
    const row = event as { visibility?: string; target_unit_id?: string | null };
    if (!hasActiveMembership && row.visibility !== "public") return false;
    return (
      !row.target_unit_id ||
      row.target_unit_id === "national" ||
      row.target_unit_id === memberRecord?.assigned_center_id ||
      row.target_unit_id === memberRecord?.assigned_point_id
    );
  });
  const visibleContent = content.results.filter((item) => {
    const row = item as { target_unit_id?: string | null };
    return (
      !row.target_unit_id ||
      row.target_unit_id === "national" ||
      row.target_unit_id === memberRecord?.assigned_center_id ||
      row.target_unit_id === memberRecord?.assigned_point_id
    );
  });
  const localized = localizedContent(
    visibleContent,
    url.searchParams.get("language") || accountRecord?.preferred_language,
  );
  return NextResponse.json(
    {
      demo: true,
      contentLanguage: localized.language,
      session: { displayName: user.displayName, email: user.email },
      account: linkedMember ?? account,
      applicationHistory: history.results,
      suggestions: hasActiveMembership ? suggestions.results : [],
      hasActiveMembership,
      rsvps: rsvps.results,
      contributions: contributions.results,
      // What counts against the yearly ceiling: contributions, a monthly one twelve times, and the pledge of the
      // application, which is reported on its own so the portal can say where the amount comes from.
      annualContributionTotalCents:
        Number((contributionSummary as { contribution_cents?: number } | null)?.contribution_cents ?? 0) +
        Number((contributionSummary as { pledge_cents?: number } | null)?.pledge_cents ?? 0),
      annualPledgeCents: Number((contributionSummary as { pledge_cents?: number } | null)?.pledge_cents ?? 0),
      preferences: pref
        ? {
            channels: storedChannels(pref.channels_json),
            mfaEnabled: false,
            mfaConfigured: false,
            updatedAt: pref.updated_at,
          }
        : null,
      notifications: notifications.results,
      volunteerInterests: hasActiveMembership ? volunteerInterests.results : [],
      privacyRequests: privacyRequests.results,
      privacyNotes: privacyNotes.results,
      activation: activationRows.results[0] ?? null,
      events: visibleEvents,
      cancelledEvents: cancelledEvents.results,
      pastEvents: pastEvents.results,
      content: hasActiveMembership ? localized.items : [],
    },
    { headers: responseHeaders },
  );
}

async function performAction(request: Request) {
  const parsed = await readBody(request);
  if ("refusal" in parsed) return parsed.refusal;
  const body = parsed.body;
  const user = await getChatGPTUser();
  if (!user)
    return NextResponse.json({ error: "Kyçu për të vazhduar." }, { status: 401, headers: responseHeaders });
  // The administrator account is staff, never a member: an application, contribution or request it made could only
  // be decided by itself, and would count in the figures it reviews.
  if (user.authMethod === "hostinger-admin" && MEMBER_ACTIONS.has(body.action))
    return fail(
      403,
      "Llogaria e administratës nuk vepron si anëtare: nuk aplikon, nuk kontribuon, nuk voton dhe nuk hap kërkesa privatësie. Për të provuar portalin, hyr me një llogari anëtari.",
      { code: "staff_account" },
    );
  const adminAccess = getAdminAccess(user);
  if (isAdminAction(body.action) && !adminAccess.roles.length) {
    return NextResponse.json(
      { error: "Kjo llogari nuk ka qasje administrative." },
      { status: 403, headers: responseHeaders },
    );
  }
  const adminRole = requestedAdminRole(body.adminRole ?? body.actorRole);
  const permissionError = denied(body.action, adminRole, adminAccess.roles);
  if (permissionError) return permissionError;
  const db = await ensureDemoTables();
  const now = Date.now();
  const userId = user.userId;
  const scopedCenters = adminRole ? centerScope(adminAccess.centerIds) : [];
  // A staff action is attributed in the audit by the account's name and address, kept current here.
  if (isAdminAction(body.action))
    await db
      .prepare(
        `INSERT INTO demo_staff_directory (user_id, email, display_name, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, display_name = excluded.display_name, updated_at = excluded.updated_at
      WHERE demo_staff_directory.email != excluded.email OR demo_staff_directory.display_name != excluded.display_name`,
      )
      .bind(userId, user.email.slice(0, 200), (user.displayName || user.email).slice(0, 120), now)
      .run();
  const recordAudit = (
    action: string,
    targetType: string,
    targetId: string,
    metadata: Record<string, unknown> = {},
  ) => audit(action, targetType, targetId, metadata, userId);
  // The privacy team handles the requests of the members of its Centers, and never a request of its own: the
  // person who asked cannot also decide, answer, correct or export it.
  const privacyRequestRefusal = async (requester: string) => {
    if (requester === userId)
      return fail(403, "Kjo është kërkesa jote e privatësisë. E trajton një person tjetër i ekipit, jo ti.", {
        code: "own_request",
      });
    const reach = contributionScopeSql(scopedCenters, "?");
    if (!reach.sql) return null;
    const inside = await db
      .prepare(`SELECT 1 AS inside WHERE ${reach.sql}`)
      .bind(requester, ...reach.bindings)
      .first<{ inside: number }>();
    return inside
      ? null
      : fail(404, "Kërkesa nuk u gjet brenda fushës së autorizuar.", { code: "not_found" });
  };
  const activeMembership = () => activeMembershipUnit(db, userId);
  // Atomically takes one slot of a per-account budget. Answers null when a slot
  // was taken, otherwise the seconds until the window frees one again.
  const reserveAttempt = async (key: string, limit: number, windowMs: number): Promise<number | null> => {
    const [, reservation] = await db.batch([
      db
        .prepare(
          `INSERT OR IGNORE INTO demo_auth_rate_limits (auth_key, attempts, window_started_at, blocked_until, updated_at)
        VALUES (?, 0, ?, NULL, ?)`,
        )
        .bind(key, now, now),
      db
        .prepare(
          `UPDATE demo_auth_rate_limits SET
          attempts = CASE WHEN window_started_at < ? THEN 1 ELSE attempts + 1 END,
          window_started_at = CASE WHEN window_started_at < ? THEN ? ELSE window_started_at END,
          updated_at = ?
        WHERE auth_key = ? AND (window_started_at < ? OR attempts < ?)`,
        )
        .bind(now - windowMs, now - windowMs, now, now, key, now - windowMs, limit),
      // No budget of this API runs longer than a day, so older rows are spent.
      db
        .prepare(
          "DELETE FROM demo_auth_rate_limits WHERE auth_key >= 'data-api:' AND auth_key < 'data-api;' AND updated_at < ?",
        )
        .bind(now - 24 * 60 * 60 * 1000),
    ]);
    if (reservation.meta.changes) return null;
    const row = await db
      .prepare("SELECT window_started_at FROM demo_auth_rate_limits WHERE auth_key = ?")
      .bind(key)
      .first<{ window_started_at: number }>();
    return Math.max(1, Math.ceil((Number(row?.window_started_at ?? now) + windowMs - Date.now()) / 1000));
  };
  // The sentence ends with the real wait, and Retry-After says the same.
  const overBudget = (error: (wait: string) => string, retryAfterSeconds: number) =>
    NextResponse.json(
      { error: error(waitPhrase(retryAfterSeconds)), code: "too_many_attempts", retryAfterSeconds },
      { status: 429, headers: { ...responseHeaders, "Retry-After": String(retryAfterSeconds) } },
    );

  if (body.action === "submit_application") {
    // The form may say which account it was filled in for. When the session
    // changed in another tab, the answers must not be stored under a stranger.
    if (
      body.accountEmail !== undefined &&
      String(body.accountEmail).trim().toLowerCase() !== user.email.trim().toLowerCase()
    )
      return fail(
        409,
        "Ky formular u plotësua me një llogari tjetër nga ajo që është kyçur tani. Rifresko faqen dhe kontrollo llogarinë para dorëzimit.",
        { code: "account_mismatch" },
      );
    const consentChecks = {
      demo_terms: body.termsAccepted === true,
      fictional_data_declaration: body.declarationAccepted === true,
      political_data_demo: body.politicalDataConsent === true || body.consent === true,
      demo_code_of_conduct: body.codeAccepted === true,
    };
    if (Object.values(consentChecks).some((accepted) => !accepted)) {
      return fail(422, "Konfirmo veçmas kushtet, deklaratën, pëlqimin politik dhe kodin e sjelljes.", {
        field: "consents",
      });
    }
    const existingApplication = () =>
      db
        .prepare(
          `SELECT a.id, a.reference_number, a.status
      FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id = p.application_id
      WHERE p.auth_user_id = ? LIMIT 1`,
        )
        .bind(userId)
        .first<{ id: string; reference_number: string; status: string }>();
    const alreadyApplied = (existing: { id: string; reference_number: string; status: string }) =>
      NextResponse.json(
        {
          ok: true,
          demo: true,
          id: existing.id,
          reference: existing.reference_number,
          status: existing.status,
          existing: true,
        },
        { headers: responseHeaders },
      );
    const existing = await existingApplication();
    if (existing) return alreadyApplied(existing);
    // One road into membership per account: a linked member or an activation
    // waiting for its decision does not also apply.
    const otherRoad = await db
      .prepare(
        `SELECT 'linked' AS road, m.membership_number AS reference FROM demo_member_account_links l
        JOIN demo_members m ON m.id = l.member_id WHERE l.user_id = ?
      UNION ALL
      SELECT 'activation' AS road, reference_number AS reference FROM demo_activation_requests
        WHERE user_id = ? AND status = 'human_review'
      LIMIT 1`,
      )
      .bind(userId, userId)
      .first<{ road: string; reference: string }>();
    if (otherRoad?.road === "linked")
      return fail(
        409,
        `Kjo llogari është tashmë e lidhur me anëtarësinë ${otherRoad.reference}. Hape portalin; aplikim i ri nuk nevojitet.`,
        { code: "already_member" },
      );
    if (otherRoad)
      return fail(
        409,
        `Kjo llogari ka një kërkesë aktivizimi në verifikim (${otherRoad.reference}). Prit vendimin para se të dërgosh një aplikim të ri.`,
        { code: "activation_pending" },
      );

    const inputs = {
      firstName: textInput(body.firstName),
      lastName: textInput(body.lastName),
      birthDate: textInput(body.birthDate),
      municipality: textInput(body.municipality),
      address: textInput(body.address),
      country: textInput(body.country),
      phone: textInput(body.phone),
      language: textInput(body.language),
      personalNumber: textInput(body.personalNumber),
    };
    for (const [field, value] of Object.entries(inputs))
      if (value === null) return fail(422, "Kjo fushë duhet të jetë tekst.", { field });
    const firstName = inputs.firstName ?? "",
      lastName = inputs.lastName ?? "",
      birthDate = inputs.birthDate ?? "",
      municipality = inputs.municipality ?? "",
      address = inputs.address ?? "",
      country = inputs.country || "Kosovë",
      phone = (inputs.phone ?? "").replace(/\s+/g, " "),
      preferredLanguage = inputs.language || "Shqip",
      personalNumber = (inputs.personalNumber ?? "").toUpperCase();
    const firstNameError = personNameError(firstName, "Emri");
    if (firstNameError) return fail(422, firstNameError, { field: "firstName" });
    const lastNameError = personNameError(lastName, "Mbiemri");
    if (lastNameError) return fail(422, lastNameError, { field: "lastName" });
    const dateError = birthDateError(birthDate);
    if (dateError) return fail(422, dateError, { field: "birthDate" });
    if (!municipality) return fail(422, "Zgjidh komunën.", { field: "municipality" });
    if (address.length > ADDRESS_MAX_LENGTH)
      return fail(422, `Adresa mund të ketë më së shumti ${ADDRESS_MAX_LENGTH} shenja.`, {
        field: "address",
      });
    if (!oneOf(RESIDENCE_COUNTRIES, country))
      return fail(422, "Zgjidh shtetin e banimit nga lista.", { field: "country" });
    if (!(PREFERRED_LANGUAGES as readonly string[]).includes(preferredLanguage))
      return fail(422, "Gjuha e preferuar duhet të jetë Shqip, Srpski ose English.", { field: "language" });
    const numberError = phoneError(phone);
    if (numberError) return fail(422, numberError, { field: "phone" });
    const identifierError = testIdentifierError(personalNumber);
    if (identifierError) return fail(422, identifierError, { field: "personalNumber" });
    if (body.channels !== undefined && !Array.isArray(body.channels))
      return fail(422, "Kanalet e komunikimit duhet të jenë një listë.", { field: "channels" });
    const requestedChannels = [...new Set(((body.channels as unknown[] | undefined) ?? []).map(String))];
    if (requestedChannels.some((channel) => !(CONTACT_CHANNELS as readonly string[]).includes(channel)))
      return fail(422, "Kanalet e lejuara janë email, sms, phone dhe push.", { field: "channels" });
    const optionalChannels = requestedChannels;
    const contactError = channelPhoneError(optionalChannels, phone);
    if (contactError) return fail(422, contactError, { field: "phone" });
    if (body.cadence !== undefined && body.cadence !== "monthly" && body.cadence !== "one_time")
      return fail(422, "Zgjidh nëse kontributi është një herë apo çdo muaj.", { field: "cadence" });
    const cadence = body.cadence === "monthly" ? "monthly" : "one_time";
    // The yearly ceiling shown on the contribution step is applied here: a
    // monthly pledge counts twelve times.
    const contributionError = pledgeError(body.contribution, cadence);
    if (contributionError) return fail(422, contributionError, { field: "contribution" });
    const contribution = pledgeAmount(body.contribution) ?? 0;
    // The pledge shares one yearly ceiling with what the account has already
    // contributed in the portal this year, whichever of the two came first.
    const pledgeCents = yearlyCents(contribution * 100, cadence);
    const usage = ceilingUsage(
      userId,
      Date.UTC(new Date(now).getUTCFullYear(), 0, 1),
      Date.UTC(new Date(now).getUTCFullYear() + 1, 0, 1),
    );
    const contributedCents = async () => {
      const contributed = await db
        .prepare(`SELECT ${usage.sql} AS cents`)
        .bind(...usage.bindings)
        .first<{ cents: number }>();
      return Number(contributed?.cents ?? 0);
    };
    const ceilingRefusal = (contributed: number) => {
      const remainingCents = Math.max(0, ANNUAL_CONTRIBUTION_CEILING_EUR * 100 - contributed);
      const used = `Këtë vit ke kontribuar tashmë ${formatEuro(Math.ceil(contributed / 100))} në portal nga kufiri vjetor QA prej ${formatEuro(ANNUAL_CONTRIBUTION_CEILING_EUR)}`;
      const largest =
        cadence === "monthly"
          ? Math.min(MONTHLY_PLEDGE_MAXIMUM_EUR, Math.floor(remainingCents / 1200))
          : Math.floor(remainingCents / 100);
      return NextResponse.json(
        {
          error:
            largest > 0
              ? `${used}, ndaj kontributi në aplikim mund të jetë më së shumti ${formatEuro(largest)}${cadence === "monthly" ? " në muaj" : ""}.`
              : `${used}, ndaj zgjidh 0 € si kontribut në aplikim.`,
          field: "contribution",
          code: "annual_ceiling",
          remainingCents,
        },
        { status: 422, headers: responseHeaders },
      );
    };
    if (contribution > 0) {
      const contributed = await contributedCents();
      const remainingCents = Math.max(0, ANNUAL_CONTRIBUTION_CEILING_EUR * 100 - contributed);
      if (yearlyCents(contribution * 100, cadence) > remainingCents) return ceilingRefusal(contributed);
    }
    const center = centerForMunicipality(municipality);
    const centerId = String(body.centerId ?? center?.id ?? "");
    const pointId = String(body.pointId ?? "");
    const point = organizationUnit(pointId);
    if (!center || centerId !== center.id)
      return fail(422, "Komuna dhe Qendra e zgjedhur nuk përputhen.", { field: "municipality" });
    if (!point || point.type !== "point" || point.parentId !== centerId)
      return fail(422, "Zgjidh një Pikë brenda Qendrës së zgjedhur.", { field: "pointId" });
    const id = safeId("app"),
      ref = await uniqueReference(APPLICATION_REFERENCE_PREFIX, "demo_membership_applications");
    const consentHashes = Object.fromEntries(
      await Promise.all(
        Object.entries(REQUIRED_CONSENTS).map(async ([purpose, text]) => [purpose, await sha256Hex(text)]),
      ),
    );
    const maskedPersonalNumber = personalNumber ? `••••${personalNumber.slice(-4).toUpperCase()}` : null;
    // The application row checks the ceiling itself, as a portal contribution
    // does, so a contribution recorded at the same moment cannot slip past the
    // check above. Everything else in the transaction is written only beside it.
    const filed = "EXISTS (SELECT 1 FROM demo_membership_applications WHERE id = ?)";
    let filedRows = 0;
    try {
      const [applicationRow] = await db.batch([
        db
          .prepare(
            `INSERT INTO demo_membership_applications (id, reference_number, status, assigned_center_id, assigned_point_id, safe_demo_payload, submitted_at, created_at, updated_at)
        SELECT ?, ?, 'submitted', ?, ?, ?, ?, ?, ?
        WHERE ? = 0 OR ? + ${usage.sql} + ${usage.pledgeSql} <= ?`,
          )
          .bind(
            id,
            ref,
            centerId,
            pointId,
            JSON.stringify({
              channels: optionalChannels,
              voluntaryContribution: contribution,
              cadence,
              centerId,
              pointId,
              demoOnly: true,
            }),
            now,
            now,
            now,
            pledgeCents,
            pledgeCents,
            ...usage.bindings,
            ...usage.bindings,
            ANNUAL_CONTRIBUTION_CEILING_EUR * 100,
          ),
        db
          .prepare(
            `INSERT INTO demo_application_profiles
        (application_id, auth_user_id, first_name, last_name, birth_date, municipality, address, country, phone, preferred_language, personal_number_masked, created_at, updated_at)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${filed}`,
          )
          .bind(
            id,
            userId,
            firstName,
            lastName,
            birthDate,
            municipality,
            address,
            country,
            phone,
            preferredLanguage,
            maskedPersonalNumber,
            now,
            now,
            id,
          ),
        db
          .prepare(
            `INSERT INTO demo_application_status_history
        (id, application_id, from_status, to_status, public_reason, actor_user_id, created_at)
        SELECT ?, ?, NULL, 'submitted', 'Aplikimi QA u dorëzua për shqyrtim njerëzor.', ?, ? WHERE ${filed}`,
          )
          .bind(safeId("history"), id, userId, now, id),
        db
          .prepare(
            `INSERT INTO demo_member_preferences (user_id, channels_json, mfa_enabled, created_at, updated_at)
        SELECT ?, ?, 0, ?, ? WHERE ${filed}
        ON CONFLICT(user_id) DO UPDATE SET channels_json = excluded.channels_json, updated_at = excluded.updated_at`,
          )
          .bind(
            userId,
            JSON.stringify(
              Object.fromEntries(
                ["email", "sms", "phone", "push"].map((channel) => [
                  channel,
                  optionalChannels.includes(channel),
                ]),
              ),
            ),
            now,
            now,
            id,
          ),
        db
          .prepare(
            `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, created_at, read_at)
        SELECT ?, ?, 'Anëtarësim', 'Aplikimi u dorëzua', ?, ?, NULL WHERE ${filed}`,
          )
          .bind(
            safeId("notification"),
            userId,
            `Referenca ${ref} është në pritje të shqyrtimit njerëzor.`,
            now,
            id,
          ),
        db
          .prepare(
            `UPDATE demo_population_counters SET application_total = application_total + 1, application_pending = application_pending + 1, last_event_at = ?, updated_at = ? WHERE id = 'population-national' AND ${filed}`,
          )
          .bind(now, now, id),
        ...Object.keys(REQUIRED_CONSENTS).map((purpose) =>
          db
            .prepare(
              `INSERT INTO demo_consent_records
        (id, application_id, purpose, granted, consent_version, text_hash, verification_method, recorded_at)
        SELECT ?, ?, ?, 1, 'demo-2026.08', ?, 'authenticated-account-checkbox', ? WHERE ${filed}`,
            )
            .bind(safeId("consent"), id, purpose, String(consentHashes[purpose]), now, id),
        ),
        ...["email", "sms", "phone", "push"].map((channel) =>
          db
            .prepare(
              `INSERT INTO demo_consent_records
        (id, application_id, purpose, granted, consent_version, text_hash, verification_method, recorded_at)
        SELECT ?, ?, ?, ?, 'demo-2026.08', ?, 'authenticated-account-checkbox', ? WHERE ${filed}`,
            )
            .bind(
              safeId("consent"),
              id,
              `optional_${channel}`,
              optionalChannels.includes(channel) ? 1 : 0,
              String(consentHashes.demo_terms),
              now,
              id,
            ),
        ),
        db
          .prepare(
            `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'application.submitted', 'membership_application', ?, ?, ? WHERE ${filed}`,
          )
          .bind(
            safeId("audit"),
            userId,
            id,
            JSON.stringify({ reference: ref, centerId, pointId, demoOnly: true }),
            now,
            id,
          ),
      ]);
      filedRows = applicationRow.meta.changes ?? 0;
    } catch (error) {
      // Two submissions of the same account at the same moment: the profile's
      // unique owner lets exactly one through, and the other one reports it.
      const winner = await existingApplication();
      if (winner) return alreadyApplied(winner);
      throw error;
    }
    // A contribution recorded in the portal at the same moment took what the
    // pledge needed: nothing was written, and the pledge is refused as above.
    if (!filedRows) return ceilingRefusal(await contributedCents());
    return NextResponse.json(
      { ok: true, demo: true, id, reference: ref, status: "submitted" },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "activate_membership") {
    const memberNumber = normalizeMemberNumber(body.memberNumber),
      email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const memberNumberProblem = memberNumberError(memberNumber);
    if (memberNumberProblem) return fail(422, memberNumberProblem, { field: "memberNumber" });
    const emailProblem = registryEmailError(email);
    if (emailProblem) return fail(422, emailProblem, { field: "email" });
    // Activation is for members who do not have an account yet. An account
    // that is already a member, or is waiting for a decision, has nothing to activate.
    const [application, ownLink, ownPending] = await Promise.all([
      db
        .prepare(
          `SELECT a.reference_number, a.status FROM demo_application_profiles p
        JOIN demo_membership_applications a ON a.id = p.application_id WHERE p.auth_user_id = ? LIMIT 1`,
        )
        .bind(userId)
        .first<{ reference_number: string; status: string }>(),
      db
        .prepare(
          `SELECT m.membership_number FROM demo_member_account_links l
        JOIN demo_members m ON m.id = l.member_id WHERE l.user_id = ? LIMIT 1`,
        )
        .bind(userId)
        .first<{ membership_number: string }>(),
      db
        .prepare(
          "SELECT id, reference_number, member_number, status FROM demo_activation_requests WHERE user_id = ? AND status = 'human_review' ORDER BY created_at DESC LIMIT 1",
        )
        .bind(userId)
        .first<{ id: string; reference_number: string; member_number: string; status: string }>(),
    ]);
    if (ownLink)
      return fail(
        409,
        `Kjo llogari është tashmë e lidhur me anëtarësinë ${ownLink.membership_number}. Hape portalin; aktivizimi nuk nevojitet.`,
        { code: "already_member" },
      );
    if (application?.status === "approved")
      return fail(409, "Kjo llogari është tashmë anëtare aktive. Hape portalin; aktivizimi nuk nevojitet.", {
        code: "already_member",
      });
    if (application?.status === "suspended")
      return fail(
        409,
        "Anëtarësia e kësaj llogarie është e pezulluar. Për rishqyrtim, dërgo një kërkesë kontakti te «Kërkesat e mia» në portal.",
        { code: "membership_suspended" },
      );
    if (application && !["declined", "withdrawn", "archived"].includes(application.status))
      return fail(
        409,
        `Kjo llogari ka një aplikim në shqyrtim (${application.reference_number}). Ndiqe në portal; aktivizimi është vetëm për anëtarë ekzistues pa llogari.`,
        { code: "application_in_review" },
      );
    if (ownPending && ownPending.member_number === memberNumber)
      return NextResponse.json(
        {
          ok: true,
          demo: true,
          id: ownPending.id,
          reference: ownPending.reference_number,
          status: ownPending.status,
          existing: true,
        },
        { headers: responseHeaders },
      );
    if (ownPending)
      return fail(
        409,
        `Ke tashmë një kërkesë në verifikim (${ownPending.reference_number}) për një numër tjetër anëtari. Prit vendimin para se të dërgosh një tjetër.`,
        { code: "activation_pending" },
      );
    // Guessing number and email pairs must not turn into a way to read the registry.
    // The answer names its wait like every other budget, so the page can say when to try again.
    const activationWait = await reserveAttempt(`data-api:activation:${userId}`, 10, 60 * 60 * 1000);
    if (activationWait !== null)
      return overBudget(
        (wait) =>
          `Shumë përpjekje aktivizimi nga kjo llogari. Kontrollo numrin dhe emailin dhe provo përsëri ${wait}.`,
        activationWait,
      );
    const member = await db
      .prepare("SELECT id, status, activation_email FROM demo_members WHERE membership_number = ? LIMIT 1")
      .bind(memberNumber)
      .first<{ id: string; status: string; activation_email: string | null }>();
    // One answer for an unknown number and for a wrong email, so neither can be probed.
    if (!member || !member.activation_email || member.activation_email.toLowerCase() !== email)
      return fail(
        404,
        "Numri i anëtarit dhe emaili nuk përputhen me regjistrin. Kontrollo të dyja fushat; emaili është ai me të cilin je regjistruar si anëtar.",
        { code: "registry_mismatch" },
      );
    if (member.status !== "active")
      return fail(
        409,
        member.status === "suspended"
          ? "Anëtarësia me këtë numër është e pezulluar dhe nuk mund të lidhet me llogari. Për rishqyrtim, dërgo një kërkesë kontakti te «Kërkesat e mia» në portal ose pyet Qendrën tënde."
          : "Ky rekord anëtarësie nuk është më aktiv. Për ta rikthyer, dërgo një kërkesë kontakti te «Kërkesat e mia» në portal ose apliko përsëri.",
        { code: member.status === "suspended" ? "member_suspended" : "member_inactive" },
      );
    const [linked, claimed] = await Promise.all([
      db
        .prepare("SELECT id FROM demo_member_account_links WHERE member_id = ? LIMIT 1")
        .bind(member.id)
        .first(),
      db
        .prepare(
          "SELECT id FROM demo_activation_requests WHERE member_number = ? AND status = 'human_review' LIMIT 1",
        )
        .bind(memberNumber)
        .first(),
    ]);
    if (linked)
      return fail(
        409,
        "Ky numër anëtari është lidhur tashmë me një llogari. Nëse nuk e ke lidhur ti, njofto ekipin me një kërkesë kontakti te «Kërkesat e mia» në portal.",
        { code: "member_already_linked" },
      );
    if (claimed)
      return fail(
        409,
        "Për këtë numër anëtari ka tashmë një kërkesë në verifikim. Prit vendimin; nëse kërkesa nuk është e jotja, njofto ekipin me një kërkesë kontakti te «Kërkesat e mia» në portal.",
        { code: "claim_pending" },
      );
    const id = safeId("activation"),
      ref = await uniqueReference("ACT-QA", "demo_activation_requests");
    // The checks above are repeated inside the insert, so two requests arriving
    // together cannot both hold a claim on the number or on the account.
    const [created] = await db.batch([
      db
        .prepare(
          `INSERT INTO demo_activation_requests (id, reference_number, member_number, email_domain, claim_email, user_id, status, created_at, updated_at)
        SELECT ?, ?, ?, '.example.com', ?, ?, 'human_review', ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM demo_activation_requests WHERE status = 'human_review' AND (member_number = ? OR user_id = ?))
          AND NOT EXISTS (SELECT 1 FROM demo_member_account_links WHERE member_id = ? OR user_id = ?)`,
        )
        .bind(id, ref, memberNumber, email, userId, now, now, memberNumber, userId, member.id, userId),
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'activation.requested', 'activation_request', ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM demo_activation_requests WHERE id = ?)`,
        )
        .bind(safeId("audit"), userId, id, JSON.stringify({ humanReview: true }), now, id),
    ]);
    if (!created.meta.changes)
      return fail(
        409,
        "Kërkesa nuk u regjistrua, sepse ndërkohë u krijua një tjetër për këtë numër ose për këtë llogari. Rifresko faqen.",
        { code: "claim_pending" },
      );
    return NextResponse.json(
      { ok: true, demo: true, id, reference: ref, status: "human_review" },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "submit_suggestion") {
    const title = textInput(body.title),
      category = body.category === undefined || body.category === null ? "Tjetër" : textInput(body.category);
    if (title === null || !title) return fail(422, "Titulli është i nevojshëm.", { field: "title" });
    if (title.length < 4 || title.length > 120)
      return fail(422, "Titulli duhet të ketë ndërmjet 4 dhe 120 shenjash.", { field: "title" });
    if (!oneOf(IDEA_CATEGORIES, category))
      return fail(422, "Zgjidh një kategori nga lista.", { field: "category" });
    if (body.description !== undefined && typeof body.description !== "string")
      return fail(422, "Përshkrimi i idesë duhet të jetë tekst.", { field: "description" });
    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (body.description !== undefined && !description)
      return fail(422, "Përshkrimi i idesë nuk mund të jetë bosh.", { field: "description" });
    if (description.length > 2000)
      return fail(422, "Përshkrimi mund të ketë më së shumti 2.000 shenja. Shkurtoje dhe provo përsëri.", {
        field: "description",
      });
    for (const [field, value] of [
      ["isPrivate", body.isPrivate],
      ["publishAnonymously", body.publishAnonymously],
    ] as const)
      if (value !== undefined && typeof value !== "boolean")
        return fail(422, "Zgjedhjet e dukshmërisë duhet të jenë po ose jo.", { field });
    const membership = await activeMembership();
    if (!membership) return fail(403, "Vetëm anëtarët aktivë mund të dërgojnë ide nga portali.");
    // A second click, or a retry after a slow answer, returns the idea that
    // was already stored instead of filing it again.
    const duplicateWindow = now - 10 * 60 * 1000;
    const sameIdea = () =>
      db
        .prepare(
          "SELECT id, status FROM demo_suggestions WHERE user_id = ? AND title = ? AND body_encrypted = ? AND created_at > ? ORDER BY created_at DESC LIMIT 1",
        )
        .bind(userId, title, description || "[DEMO CONTENT REDACTED]", duplicateWindow)
        .first<{ id: string; status: string }>();
    const already = await sameIdea();
    if (already)
      return NextResponse.json(
        { ok: true, demo: true, id: already.id, status: already.status, existing: true },
        { headers: responseHeaders },
      );
    const suggestionWait = await reserveAttempt(`data-api:suggestion:${userId}`, 20, 24 * 60 * 60 * 1000);
    if (suggestionWait !== null)
      return overBudget(
        (wait) =>
          `Ke dërguar shumë ide brenda një dite. Idetë e dërguara janë ruajtur; të tjerat mund t'i dërgosh ${wait}.`,
        suggestionWait,
      );
    const id = safeId("idea");
    const stored = await db
      .prepare(
        `INSERT INTO demo_suggestions (id, user_id, local_center_id, category, title, body_encrypted, status, private_submission, anonymized_publication_consent, created_at, updated_at)
      SELECT ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM demo_suggestions WHERE user_id = ? AND title = ? AND body_encrypted = ? AND created_at > ?)`,
      )
      .bind(
        id,
        userId,
        membership.center_id,
        category,
        title,
        description || "[DEMO CONTENT REDACTED]",
        body.isPrivate === false ? 0 : 1,
        body.publishAnonymously === true ? 1 : 0,
        now,
        now,
        userId,
        title,
        description || "[DEMO CONTENT REDACTED]",
        duplicateWindow,
      )
      .run();
    if (!stored.meta.changes) {
      const winner = await sameIdea();
      return NextResponse.json(
        { ok: true, demo: true, id: winner?.id ?? id, status: winner?.status ?? "submitted", existing: true },
        { headers: responseHeaders },
      );
    }
    await recordAudit("suggestion.submitted", "suggestion", id, {
      category,
      descriptionStored: Boolean(description),
      demoOnly: true,
    });
    return NextResponse.json(
      { ok: true, demo: true, id, status: "submitted" },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "rsvp") {
    const eventId = textInput(body.eventId),
      requestedStatus = body.status;
    if (!isRecordId(eventId)) return fail(422, "Zgjidh një ngjarje.", { field: "eventId" });
    if (requestedStatus !== "going" && requestedStatus !== "cancelled")
      return fail(422, "Zgjidh nëse do të marrësh pjesë apo e anulon regjistrimin.", { field: "status" });
    // The rule the calendar file applies too: published, open to this account, and not started yet.
    const access = await memberEventAccess(db, userId, eventId, now);
    if ("status" in access) return fail(access.status, access.message);
    const { event } = access;
    const current = await db
      .prepare("SELECT id, status FROM demo_rsvps WHERE event_id = ? AND user_id = ?")
      .bind(eventId, userId)
      .first<{ id: string; status: string }>();
    // Asking again for what is already recorded changes nothing and logs nothing.
    if (requestedStatus === "going" && current?.status === "going")
      return NextResponse.json(
        { ok: true, demo: true, eventId, status: "going", existing: true },
        { headers: responseHeaders },
      );
    if (requestedStatus === "cancelled" && (!current || current.status === "cancelled"))
      return NextResponse.json(
        { ok: true, demo: true, eventId, status: "cancelled", existing: true },
        { headers: responseHeaders },
      );
    const rsvpWait = await reserveAttempt(`data-api:rsvp:${userId}`, 60, 60 * 60 * 1000);
    if (rsvpWait !== null)
      return overBudget(
        (wait) => `Shumë ndryshime regjistrimi brenda një ore. Provo përsëri ${wait}.`,
        rsvpWait,
      );
    const id = safeId("rsvp");
    let status: string = requestedStatus;
    if (requestedStatus === "cancelled") {
      const promotionToken = `promoted-${crypto.randomUUID()}`;
      const stamp = Date.now();
      await db.batch([
        db
          .prepare(
            "UPDATE demo_rsvps SET status = 'cancelled', updated_at = ? WHERE event_id = ? AND user_id = ?",
          )
          .bind(now, eventId, userId),
        // The place that became free goes to whoever has waited longest. The
        // token marks that one row until the notification below is written.
        db
          .prepare(
            `UPDATE demo_rsvps SET status = ?, updated_at = ? WHERE id = (
          SELECT id FROM demo_rsvps WHERE event_id = ? AND status = 'waitlist' ORDER BY updated_at, id LIMIT 1
        ) AND (SELECT COUNT(*) FROM demo_rsvps WHERE event_id = ? AND status = 'going') < ?`,
          )
          .bind(promotionToken, now, eventId, eventId, event.capacity),
        // Both registrations that changed are in the log: the cancellation, and
        // after it the promotion, under the person whose registration it is.
        db
          .prepare(
            `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
          VALUES (?, ?, 'event.rsvp_changed', 'event', ?, ?, ?)`,
          )
          .bind(safeId("audit"), userId, eventId, JSON.stringify({ status, demoOnly: true }), stamp),
        db
          .prepare(
            `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
          SELECT 'audit-' || lower(hex(randomblob(16))), user_id, 'event.rsvp_changed', 'event', ?, ?, ?
          FROM demo_rsvps WHERE event_id = ? AND status = ?`,
          )
          .bind(
            eventId,
            JSON.stringify({ status: "going", fromWaitlist: true, demoOnly: true }),
            stamp + 1,
            eventId,
            promotionToken,
          ),
        db
          .prepare(
            `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, target_unit_id, target_type, target_id, created_at, read_at)
          SELECT 'notification-' || lower(hex(randomblob(16))), user_id, 'Ngjarje', ?, ?, ?, 'event', ?, ?, NULL
          FROM demo_rsvps WHERE event_id = ? AND status = ?`,
          )
          .bind(
            "U lirua një vend për ty",
            `Regjistrimi yt për «${event.title}» kaloi nga lista e pritjes në pjesëmarrje të konfirmuar.`,
            event.target_unit_id ?? "national",
            eventId,
            now,
            eventId,
            promotionToken,
          ),
        db
          .prepare("UPDATE demo_rsvps SET status = 'going' WHERE event_id = ? AND status = ?")
          .bind(eventId, promotionToken),
      ]);
    } else {
      const reserved = await db
        .prepare(
          `INSERT INTO demo_rsvps (id, event_id, user_id, status, created_at, updated_at)
        SELECT ?, ?, ?, 'going', ?, ? WHERE (SELECT COUNT(*) FROM demo_rsvps WHERE event_id = ? AND status = 'going') < ?
        ON CONFLICT(event_id, user_id) DO UPDATE SET status = 'going', updated_at = excluded.updated_at`,
        )
        .bind(id, eventId, userId, now, now, eventId, event.capacity)
        .run();
      if (!reserved.meta.changes) {
        status = "waitlist";
        // Someone already waiting keeps their place in the queue.
        const queued = await db
          .prepare(
            `INSERT INTO demo_rsvps (id, event_id, user_id, status, created_at, updated_at) VALUES (?, ?, ?, 'waitlist', ?, ?)
          ON CONFLICT(event_id, user_id) DO UPDATE SET status = 'waitlist', updated_at = excluded.updated_at
          WHERE demo_rsvps.status != 'waitlist'`,
          )
          .bind(id, eventId, userId, now, now)
          .run();
        if (!queued.meta.changes)
          return NextResponse.json(
            { ok: true, demo: true, eventId, status, existing: true },
            { headers: responseHeaders },
          );
      } else status = "going";
      await recordAudit("event.rsvp_changed", "event", eventId, { status, demoOnly: true });
    }
    return NextResponse.json({ ok: true, demo: true, eventId, status }, { headers: responseHeaders });
  }

  if (body.action === "volunteer_interest") {
    const opportunityId = textInput(body.opportunityId);
    if (!oneOf(VOLUNTEER_OPPORTUNITY_IDS, opportunityId))
      return fail(422, "Zgjidh një mundësi vullnetarizmi nga lista.", { field: "opportunityId" });
    if (body.withdraw !== undefined && typeof body.withdraw !== "boolean")
      return fail(422, "Zgjidh nëse interesi shprehet apo tërhiqet.", { field: "withdraw" });
    if (!(await activeMembership()))
      return fail(403, "Vetëm anëtarët aktivë mund të regjistrojnë interes vullnetar.");
    // Withdrawing keeps the row, so expressing interest again reuses it. Only
    // the request that changes the row logs the change.
    if (body.withdraw === true) {
      const withdrawn = await db
        .prepare(
          `UPDATE demo_volunteer_interests SET status = 'withdrawn', updated_at = ?
        WHERE user_id = ? AND opportunity_id = ? AND status != 'withdrawn'`,
        )
        .bind(now, userId, opportunityId)
        .run();
      if (!withdrawn.meta.changes)
        return NextResponse.json(
          { ok: true, demo: true, opportunityId, status: "withdrawn", existing: true },
          { headers: responseHeaders },
        );
      await recordAudit("volunteer.interest_withdrawn", "opportunity", opportunityId, { demoOnly: true });
      return NextResponse.json(
        { ok: true, demo: true, opportunityId, status: "withdrawn" },
        { headers: responseHeaders },
      );
    }
    // Repeating the same choice stores nothing new and logs nothing.
    const registered = await db
      .prepare(
        `INSERT INTO demo_volunteer_interests (id, opportunity_id, user_id, status, created_at, updated_at)
      SELECT ?, ?, ?, 'interested', ?, ?
      WHERE (SELECT COUNT(*) FROM demo_volunteer_interests WHERE user_id = ?) < 50
        OR EXISTS (SELECT 1 FROM demo_volunteer_interests WHERE user_id = ? AND opportunity_id = ?)
      ON CONFLICT(opportunity_id, user_id) DO UPDATE SET status = 'interested', updated_at = excluded.updated_at
      WHERE demo_volunteer_interests.status != 'interested'`,
      )
      .bind(safeId("volunteer"), opportunityId, userId, now, now, userId, userId, opportunityId)
      .run();
    if (!registered.meta.changes) {
      const existing = await db
        .prepare("SELECT 1 AS found FROM demo_volunteer_interests WHERE user_id = ? AND opportunity_id = ?")
        .bind(userId, opportunityId)
        .first();
      if (!existing)
        return fail(
          409,
          "Ke shprehur interes për shumë mundësi. Nuk mund të shtohen të tjera në këtë llogari.",
          {
            code: "interest_limit",
          },
        );
      return NextResponse.json(
        { ok: true, demo: true, opportunityId, status: "interested", existing: true },
        { headers: responseHeaders },
      );
    }
    await recordAudit("volunteer.interest_registered", "opportunity", opportunityId, { demoOnly: true });
    return NextResponse.json(
      { ok: true, demo: true, opportunityId, status: "interested" },
      { headers: responseHeaders },
    );
  }

  if (body.action === "simulate_contribution") {
    const amount = contributionCents(body.amount);
    if (amount === null)
      return fail(422, "Shkruaj shumën me numra, me më së shumti dy shifra pas presjes.", {
        field: "amount",
      });
    if (amount < 100 || amount > 200000)
      return fail(422, "Shuma QA duhet të jetë ndërmjet 1 € dhe 2.000 €.", { field: "amount" });
    if (body.cadence !== undefined && body.cadence !== "monthly" && body.cadence !== "one_time")
      return fail(422, "Zgjidh nëse kontributi është një herë apo çdo muaj.", { field: "cadence" });
    const cadence = body.cadence === "monthly" ? "monthly" : "one_time";
    // The same rule as the pledge of the wizard: a monthly amount is paid twelve times a year.
    if (cadence === "monthly" && amount > MONTHLY_PLEDGE_MAXIMUM_EUR * 100)
      return fail(422, MONTHLY_LIMIT_MESSAGE, { field: "amount", code: "monthly_limit" });
    const id = safeId("contribution"),
      txRef = await uniqueReference("QA-TX", "demo_contributions");
    const yearStart = Date.UTC(new Date(now).getUTCFullYear(), 0, 1),
      nextYear = Date.UTC(new Date(now).getUTCFullYear() + 1, 0, 1);
    const usage = ceilingUsage(userId, yearStart, nextYear);
    // The ceiling is checked by the insert itself, so contributions arriving
    // together cannot add up past it. The log entry is written in the same
    // transaction: no contribution exists without it.
    const [inserted] = await db.batch([
      db
        .prepare(
          `INSERT INTO demo_contributions
      (id, user_id, transaction_reference, provider_reference, amount_cents, currency, payment_type, accounting_classification, status, contributor_identified, received_at, created_at, updated_at)
      SELECT ?, ?, ?, 'QA-NO-PAYMENT', ?, 'EUR', ?, 'voluntary_contribution', 'simulated', 1, NULL, ?, ?
      WHERE ? + ${usage.sql} + ${usage.pledgeSql} <= ?`,
        )
        .bind(
          id,
          userId,
          txRef,
          amount,
          cadence === "monthly" ? "recurring" : "one_time",
          now,
          now,
          yearlyCents(amount, cadence),
          ...usage.bindings,
          ...usage.bindings,
          ANNUAL_CONTRIBUTION_CEILING_EUR * 100,
        ),
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'contribution.simulated', 'contribution', ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM demo_contributions WHERE id = ?)`,
        )
        .bind(
          safeId("audit"),
          userId,
          id,
          JSON.stringify({ amountCents: amount, paymentMoved: false }),
          now,
          id,
        ),
    ]);
    if (!inserted.meta.changes) {
      const used = await db
        .prepare(`SELECT ${usage.sql} AS contribution_cents, ${usage.pledgeSql} AS pledge_cents`)
        .bind(...usage.bindings, ...usage.bindings)
        .first<{ contribution_cents: number; pledge_cents: number }>();
      const pledgeCents = Number(used?.pledge_cents ?? 0);
      const remainingCents = Math.max(
        0,
        ANNUAL_CONTRIBUTION_CEILING_EUR * 100 - Number(used?.contribution_cents ?? 0) - pledgeCents,
      );
      return NextResponse.json(
        {
          // The same sentence the portal shows before sending, from the same rules.
          error: annualCeilingMessage(cadence, remainingCents, pledgeCents),
          code: "annual_ceiling",
          field: "amount",
          remainingCents,
        },
        { status: 409, headers: responseHeaders },
      );
    }
    return NextResponse.json(
      { ok: true, demo: true, id, reference: txRef, status: "simulated", paymentMoved: false },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "update_preferences") {
    const channels = cleanChannels(body.channels);
    if (!channels)
      return fail(
        422,
        "Preferencat duhet të përmbajnë saktësisht email, sms, phone dhe push me vlera true/false.",
        {
          field: "channels",
        },
      );
    const [stored, profile] = await Promise.all([
      db
        .prepare("SELECT channels_json FROM demo_member_preferences WHERE user_id = ?")
        .bind(userId)
        .first<{ channels_json: string | null }>(),
      db
        .prepare("SELECT phone FROM demo_application_profiles WHERE auth_user_id = ? LIMIT 1")
        .bind(userId)
        .first<{ phone: string | null }>(),
    ]);
    const before = stored ? storedChannels(stored.channels_json) : null;
    // Switching a channel off is always possible. Switching SMS or phone on
    // needs a number that can be reached, otherwise the consent means nothing.
    const newlyEnabled = (["sms", "phone"] as const).filter((key) => channels[key] && !before?.[key]);
    if (newlyEnabled.length && channelPhoneError(newlyEnabled, profile?.phone ?? ""))
      return fail(
        422,
        "Për SMS ose telefonata nevojitet një numër telefoni i vlefshëm në profil. Kërko korrigjimin e numrit te «Kërkesat e mia» dhe pastaj aktivizo këtë kanal.",
        { field: "channels", code: "phone_required" },
      );
    if (before && preferenceChannels.every((key) => before[key] === channels[key]))
      return NextResponse.json(
        { ok: true, demo: true, channels, existing: true },
        { headers: responseHeaders },
      );
    const preferencesWait = await reserveAttempt(`data-api:preferences:${userId}`, 60, 60 * 60 * 1000);
    if (preferencesWait !== null)
      return overBudget(
        (wait) => `Shumë ndryshime të preferencave brenda një ore. Provo përsëri ${wait}.`,
        preferencesWait,
      );
    await db
      .prepare(
        `INSERT INTO demo_member_preferences (user_id, channels_json, mfa_enabled, created_at, updated_at) VALUES (?, ?, 0, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET channels_json = excluded.channels_json, updated_at = excluded.updated_at`,
      )
      .bind(userId, JSON.stringify(channels), now, now)
      .run();
    await recordAudit("preferences.updated", "member_preferences", userId, { channels });
    return NextResponse.json({ ok: true, demo: true, channels }, { headers: responseHeaders });
  }

  if (body.action === "enable_mfa") {
    return NextResponse.json(
      {
        error: "Verifikimi me dy hapa kërkon konfigurimin e ofruesit të identitetit.",
        code: "configuration_required",
        mfaEnabled: false,
      },
      { status: 409, headers: responseHeaders },
    );
  }

  if (body.action === "mark_notifications_read") {
    const single =
      body.notificationId !== undefined && body.notificationId !== null && body.notificationId !== "";
    if (single && !isRecordId(body.notificationId))
      return fail(422, "Njoftimi i zgjedhur nuk është i vlefshëm.", { field: "notificationId" });
    const notificationId = single ? String(body.notificationId) : "";
    if (single) {
      const owned = await db
        .prepare("SELECT read_at FROM demo_notifications WHERE id = ? AND user_id = ?")
        .bind(notificationId, userId)
        .first<{ read_at: number | null }>();
      // Somebody else's notification is answered exactly like one that does not exist.
      if (!owned) return fail(404, "Njoftimi nuk u gjet.", { code: "not_found" });
      if (owned.read_at)
        return NextResponse.json(
          { ok: true, demo: true, updated: 0, existing: true },
          { headers: responseHeaders },
        );
    }
    const marked = single
      ? await db
          .prepare(
            "UPDATE demo_notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL",
          )
          .bind(now, notificationId, userId)
          .run()
      : await db
          .prepare("UPDATE demo_notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL")
          .bind(now, userId)
          .run();
    const updated = Number(marked.meta.changes ?? 0);
    // Reading is also when this person's long-read notifications are let go, so the table does not grow forever.
    await db
      .prepare("DELETE FROM demo_notifications WHERE user_id = ? AND read_at IS NOT NULL AND read_at < ?")
      .bind(userId, now - READ_NOTIFICATION_RETENTION_DAYS * 86400000)
      .run();
    // Reading is logged when something was actually marked.
    if (updated)
      await recordAudit("notifications.read", "notification", notificationId || "all", {
        demoOnly: true,
        updated,
      });
    return NextResponse.json({ ok: true, demo: true, updated }, { headers: responseHeaders });
  }

  if (body.action === "create_privacy_request") {
    const requestTypes = ["export", "correction", "withdrawal", "contact"];
    if (
      body.requestType !== undefined &&
      (typeof body.requestType !== "string" || !requestTypes.includes(body.requestType))
    )
      return fail(422, "Zgjidh llojin e kërkesës: eksport, korrigjim, tërheqje e pëlqimit ose kontakt.", {
        field: "requestType",
      });
    const requestType = typeof body.requestType === "string" ? body.requestType : "contact";
    if (body.details !== undefined && body.details !== null && typeof body.details !== "string")
      return fail(422, "Përshkrimi i kërkesës duhet të jetë tekst.", { field: "details" });
    const details = typeof body.details === "string" ? body.details.trim() : "";
    if ((["correction", "contact"].includes(requestType) && details.length < 10) || details.length > 2000)
      return fail(422, "Përshkruaj kërkesën me 10–2,000 karaktere. Përdor vetëm të dhëna testimi.", {
        field: "details",
      });
    // The same request sent twice (a second click, a retry) is the same request.
    const sameRequest = () =>
      db
        .prepare(
          `SELECT r.id, r.reference_number, r.status, r.due_at FROM demo_privacy_requests r
        JOIN demo_privacy_request_details d ON d.request_id = r.id
        WHERE r.user_id = ? AND r.request_type = ? AND d.details = ? AND r.status IN ('open', 'in_progress')
        ORDER BY r.created_at DESC LIMIT 1`,
        )
        .bind(userId, requestType, details)
        .first<{ id: string; reference_number: string; status: string; due_at: number | null }>();
    const already = await sameRequest();
    if (already)
      return NextResponse.json(
        {
          ok: true,
          demo: true,
          id: already.id,
          reference: already.reference_number,
          requestType,
          status: already.status,
          dueAt: already.due_at,
          existing: true,
        },
        { headers: responseHeaders },
      );
    const OPEN_REQUEST_LIMIT = 5;
    const id = safeId("privacy"),
      ref = await uniqueReference("PRIV-QA", "demo_privacy_requests"),
      dueAt = now + 30 * 86400000;
    // The limit is part of the insert, so parallel requests cannot pass it together.
    const [created] = await db.batch([
      db
        .prepare(
          `INSERT INTO demo_privacy_requests (id, reference_number, user_id, request_type, status, owner_role, due_at, created_at, updated_at)
        SELECT ?, ?, ?, ?, 'open', 'privacy', ?, ?, ?
        WHERE (SELECT COUNT(*) FROM demo_privacy_requests WHERE user_id = ? AND status IN ('open', 'in_progress')) < ?
          AND NOT EXISTS (
            SELECT 1 FROM demo_privacy_requests r JOIN demo_privacy_request_details d ON d.request_id = r.id
            WHERE r.user_id = ? AND r.request_type = ? AND d.details = ? AND r.status IN ('open', 'in_progress')
          )`,
        )
        .bind(
          id,
          ref,
          userId,
          requestType,
          dueAt,
          now,
          now,
          userId,
          OPEN_REQUEST_LIMIT,
          userId,
          requestType,
          details,
        ),
      db
        .prepare(
          "INSERT INTO demo_privacy_request_details (request_id, details) SELECT ?, ? WHERE EXISTS (SELECT 1 FROM demo_privacy_requests WHERE id = ?)",
        )
        .bind(id, details, id),
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'privacy.request_created', 'privacy_request', ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM demo_privacy_requests WHERE id = ?)`,
        )
        .bind(safeId("audit"), userId, id, JSON.stringify({ requestType, reference: ref }), now, id),
    ]);
    if (!created.meta.changes) {
      const winner = await sameRequest();
      if (winner)
        return NextResponse.json(
          {
            ok: true,
            demo: true,
            id: winner.id,
            reference: winner.reference_number,
            requestType,
            status: winner.status,
            dueAt: winner.due_at,
            existing: true,
          },
          { headers: responseHeaders },
        );
      return fail(
        409,
        "Ke tashmë pesë kërkesa privatësie në shqyrtim. Prit përgjigjen për njërën prej tyre para se të hapësh një tjetër.",
        { code: "open_request_limit" },
      );
    }
    return NextResponse.json(
      { ok: true, demo: true, id, reference: ref, requestType, status: "open", dueAt },
      { status: 201, headers: responseHeaders },
    );
  }

  // The applicant answers a request for information. The answer joins the application's history, the
  // application goes back to the reviewer, and nothing reaches the privacy team.
  if (body.action === "answer_information_request") {
    if (body.details !== undefined && typeof body.details !== "string")
      return fail(422, "Përgjigjja duhet të jetë tekst.", { field: "details" });
    const details = typeof body.details === "string" ? body.details.trim() : "";
    if (details.length < 10 || details.length > 2000)
      return fail(422, "Shkruaj përgjigjen me 10–2.000 shenja. Përdor vetëm të dhëna testimi.", {
        field: "details",
      });
    const own = await db
      .prepare(
        `SELECT a.id, a.reference_number, a.status FROM demo_application_profiles p
        JOIN demo_membership_applications a ON a.id = p.application_id WHERE p.auth_user_id = ? LIMIT 1`,
      )
      .bind(userId)
      .first<{ id: string; reference_number: string; status: string }>();
    if (!own) return fail(404, "Kjo llogari nuk ka aplikim.", { code: "no_application" });
    // The same answer sent twice (a second click, a retry) is the same answer. Only an answer given since the
    // latest request for information counts: the same words sent for a second request answer that request.
    const sent = await db
      .prepare(
        `SELECT id FROM demo_application_status_history WHERE application_id = ? AND actor_user_id = ? AND public_reason = ?
        AND from_status = 'additional_information_requested'
        AND created_at >= COALESCE((SELECT MAX(created_at) FROM demo_application_status_history
          WHERE application_id = ? AND to_status = 'additional_information_requested'), 0) LIMIT 1`,
      )
      .bind(own.id, userId, details, own.id)
      .first<{ id: string }>();
    if (sent)
      return NextResponse.json(
        { ok: true, demo: true, reference: own.reference_number, status: own.status, existing: true },
        { headers: responseHeaders },
      );
    if (own.status !== "additional_information_requested")
      return fail(409, "Aplikimi yt nuk pret informata shtesë tani. Shiko gjendjen e tij në portal.", {
        code: "not_waiting",
      });
    const waiting =
      "EXISTS (SELECT 1 FROM demo_membership_applications WHERE id = ? AND status = 'additional_information_requested')";
    const [, , , changed] = await db.batch([
      db
        .prepare(
          `INSERT INTO demo_application_status_history
        (id, application_id, from_status, to_status, public_reason, actor_user_id, created_at)
        SELECT ?, ?, 'additional_information_requested', 'under_local_review', ?, ?, ? WHERE ${waiting}`,
        )
        .bind(safeId("history"), own.id, details, userId, now, own.id),
      db
        .prepare(
          `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, created_at, read_at)
        SELECT ?, ?, 'Anëtarësim', 'Informatat u dërguan', ?, ?, NULL WHERE ${waiting}`,
        )
        .bind(
          safeId("notification"),
          userId,
          `Përgjigjja jote u shtua te aplikimi ${own.reference_number}. Shqyrtuesi vazhdon me vendimin.`,
          now,
          own.id,
        ),
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'application.information_provided', 'membership_application', ?, ?, ? WHERE ${waiting}`,
        )
        .bind(
          safeId("audit"),
          userId,
          own.id,
          JSON.stringify({
            reference: own.reference_number,
            fromStatus: "additional_information_requested",
            status: "under_local_review",
            length: details.length,
          }),
          now,
          own.id,
        ),
      db
        .prepare(
          "UPDATE demo_membership_applications SET status = 'under_local_review', updated_at = ? WHERE id = ? AND status = 'additional_information_requested'",
        )
        .bind(now, own.id),
    ]);
    if (!changed.meta.changes)
      return fail(409, "Aplikimi u ndryshua ndërkohë. Rifresko faqen dhe kontrollo gjendjen.", {
        code: "conflict",
      });
    return NextResponse.json(
      { ok: true, demo: true, reference: own.reference_number, status: "under_local_review" },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "review_application") {
    const allowed = [
      "under_local_review",
      "additional_information_requested",
      "approved",
      "declined",
      "withdrawn",
      "suspended",
      "archived",
    ];
    const applicationId = body.applicationId,
      status = String(body.status ?? "");
    if (!isRecordId(applicationId))
      return fail(422, "Zgjidh aplikimin për të cilin po vendos.", { field: "applicationId" });
    if (!allowed.includes(status))
      return fail(422, "Zgjidh një vendim të vlefshëm për aplikimin.", { field: "status" });
    const scopeSql = scopedCenters.length
      ? ` AND a.assigned_center_id IN (${scopedCenters.map(() => "?").join(",")})`
      : "";
    const previous = await db
      .prepare(
        `SELECT a.status, a.reference_number, a.assigned_center_id, a.assigned_point_id, a.submitted_at,
      p.auth_user_id, p.first_name, p.last_name, m.membership_number,
      (SELECT lm.membership_number FROM demo_member_account_links l JOIN demo_members lm ON lm.id = l.member_id
        WHERE l.user_id = p.auth_user_id LIMIT 1) AS linked_membership
      FROM demo_membership_applications a LEFT JOIN demo_application_profiles p ON p.application_id = a.id
      LEFT JOIN demo_members m ON m.application_id = a.id
      WHERE a.id = ?${scopeSql}`,
      )
      .bind(applicationId, ...scopedCenters)
      .first<{
        status: string;
        reference_number: string;
        assigned_center_id?: string | null;
        assigned_point_id?: string | null;
        submitted_at?: number | null;
        auth_user_id?: string | null;
        first_name?: string | null;
        last_name?: string | null;
        membership_number?: string | null;
        linked_membership?: string | null;
      }>();
    if (!previous)
      return fail(404, "Aplikimi nuk u gjet brenda fushës së autorizuar.", { code: "not_found" });
    if (previous.auth_user_id && previous.auth_user_id === userId)
      return fail(403, "Vendimin për aplikimin tënd duhet ta marrë një shqyrtues tjetër.", {
        code: "own_record",
      });
    if (previous.status === status)
      return NextResponse.json(
        { ok: true, demo: true, id: applicationId, status, existing: true },
        { headers: responseHeaders },
      );
    const transitions: Record<string, string[]> = {
      submitted: ["under_local_review", "additional_information_requested", "approved", "declined"],
      local_review: ["under_local_review", "additional_information_requested", "approved", "declined"],
      under_local_review: ["additional_information_requested", "approved", "declined"],
      additional_information_requested: ["under_local_review", "approved", "declined", "withdrawn"],
      approved: ["suspended", "withdrawn", "archived"],
      suspended: ["approved", "withdrawn", "archived"],
      // A refusal is looked at again only by someone who did not take it.
      declined: ["under_local_review"],
    };
    if (!(transitions[previous.status] ?? []).includes(status))
      return fail(
        409,
        `Një aplikim ${applicationStatusLabel(previous.status)} nuk mund të kalojë në gjendjen “${applicationStatusLabel(status)}”.`,
        { code: "invalid_transition" },
      );
    if (previous.status === "declined") {
      const refusal = await db
        .prepare(
          "SELECT actor_user_id FROM demo_application_status_history WHERE application_id = ? AND to_status = 'declined' ORDER BY created_at DESC, id DESC LIMIT 1",
        )
        .bind(applicationId)
        .first<{ actor_user_id: string }>();
      if (refusal?.actor_user_id === userId)
        return fail(403, "Rishqyrtimin e një refuzimi duhet ta hapë një person tjetër, jo ai që e refuzoi.", {
          code: "same_reviewer",
        });
    }
    const publicReason = textInput(body.reason) ?? "";
    if (publicReason.length < 8)
      return fail(422, "Shkruaj një arsye publike prej së paku 8 shenjash.", { field: "reason" });
    if (publicReason.length > 240)
      return fail(422, "Arsyeja publike mund të ketë më së shumti 240 shenja.", { field: "reason" });
    if (status === "approved" && previous.linked_membership)
      return fail(
        409,
        `Llogaria e aplikantit është tashmë e lidhur me anëtarësinë ${previous.linked_membership}. Refuzoje aplikimin në vend që të krijosh një anëtarësi të dytë.`,
        { code: "already_member" },
      );
    const memberNumber =
      status === "approved"
        ? (previous.membership_number ??
          (await uniqueReference("VV-QA-M", "demo_members", {
            preferred: `VV-QA-M-${previous.reference_number.replace(/-/g, "").slice(-8)}`,
          })))
        : null;
    // The decision and everything that follows from it are one transaction.
    // Each follow-up only runs when this request's own claim went through.
    const decisionToken = crypto.randomUUID();
    const decided = "EXISTS (SELECT 1 FROM demo_membership_applications WHERE id = ? AND decision_token = ?)";
    const statements = [
      db
        .prepare(
          "UPDATE demo_membership_applications SET status = ?, decision_token = ?, updated_at = ? WHERE id = ? AND status = ?",
        )
        .bind(status, decisionToken, now, applicationId, previous.status),
      db
        .prepare(
          `INSERT INTO demo_application_status_history
        (id, application_id, from_status, to_status, public_reason, actor_user_id, created_at)
        SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${decided}`,
        )
        .bind(
          safeId("history"),
          applicationId,
          previous.status,
          status,
          publicReason,
          userId,
          now,
          applicationId,
          decisionToken,
        ),
    ];
    if (previous.status === "declined" && previous.auth_user_id) {
      // A refused application's pledge leaves the yearly ceiling, and the
      // account may have contributed in the portal since. Reopening counts the
      // pledge again, so in the same transaction it is lowered to what the
      // contributions of its year left; the first amount pledged is kept beside it.
      const year = new Date(previous.submitted_at ?? now).getUTCFullYear();
      const contributions = ceilingUsage(
        previous.auth_user_id,
        Date.UTC(year, 0, 1),
        Date.UTC(year + 1, 0, 1),
      );
      const pledged = "CAST(json_extract(safe_demo_payload, '$.voluntaryContribution') AS INTEGER)";
      const room = `CAST(MAX(0, ? - ${contributions.sql}) / CASE WHEN json_extract(safe_demo_payload, '$.cadence') = 'monthly' THEN 1200 ELSE 100 END AS INTEGER)`;
      const ceilingCents = ANNUAL_CONTRIBUTION_CEILING_EUR * 100;
      statements.push(
        db
          .prepare(
            `UPDATE demo_membership_applications SET safe_demo_payload = json_set(safe_demo_payload,
        '$.voluntaryContribution', ${room},
        '$.pledgeBeforeReconsideration', COALESCE(json_extract(safe_demo_payload, '$.pledgeBeforeReconsideration'), ${pledged}))
        WHERE id = ? AND decision_token = ? AND ${room} < ${pledged}`,
          )
          .bind(
            ceilingCents,
            ...contributions.bindings,
            applicationId,
            decisionToken,
            ceilingCents,
            ...contributions.bindings,
          ),
      );
    }
    if (previous.auth_user_id) {
      // The title names the decision; the reason the reviewer wrote is the body.
      const wasMember = previous.status === "approved" || previous.status === "suspended";
      const decisionTitle =
        status === "approved"
          ? previous.status === "suspended"
            ? "Anëtarësia jote u rikthye"
            : "Aplikimi yt u aprovua"
          : status === "declined"
            ? "Aplikimi yt nuk u aprovua"
            : status === "additional_information_requested"
              ? "Administrata kërkon të dhëna shtesë për aplikimin tënd"
              : status === "under_local_review"
                ? "Aplikimi yt është në shqyrtim"
                : status === "suspended"
                  ? "Anëtarësia jote u pezullua"
                  : wasMember
                    ? "Anëtarësia jote u mbyll"
                    : status === "withdrawn"
                      ? "Aplikimi yt u tërhoq"
                      : "Aplikimi yt u mbyll";
      statements.push(
        db
          .prepare(
            `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, created_at, read_at)
        SELECT ?, ?, 'Anëtarësim', ?, ?, ?, NULL WHERE ${decided}`,
          )
          .bind(
            safeId("notification"),
            previous.auth_user_id,
            decisionTitle,
            publicReason,
            now,
            applicationId,
            decisionToken,
          ),
      );
    }
    if (status === "approved") {
      statements.push(
        db
          .prepare(
            `INSERT INTO demo_members
        (id, application_id, membership_number, first_name, last_name, local_center_id, local_point_id, status, joined_at, updated_at)
        SELECT ?, ?, ?, ?, ?, ?, ?, 'active', ?, ? WHERE ${decided}
        ON CONFLICT(application_id) DO UPDATE SET first_name = excluded.first_name, last_name = excluded.last_name,
        local_center_id = excluded.local_center_id, local_point_id = excluded.local_point_id, status = 'active', updated_at = excluded.updated_at`,
          )
          .bind(
            `member-${applicationId}`,
            applicationId,
            memberNumber,
            previous.first_name || "Anëtar",
            previous.last_name || "Demo",
            previous.assigned_center_id ?? null,
            previous.assigned_point_id ?? null,
            now,
            now,
            applicationId,
            decisionToken,
          ),
      );
    } else if (previous.status === "approved" || previous.status === "suspended") {
      // Leaving membership, from either state, must be reflected in the register.
      const memberStatus = status === "suspended" ? "suspended" : "inactive";
      statements.push(
        db
          .prepare(
            `UPDATE demo_members SET status = ?, updated_at = ? WHERE application_id = ? AND ${decided}`,
          )
          .bind(memberStatus, now, applicationId, applicationId, decisionToken),
      );
    }
    statements.push(
      db
        .prepare(
          `UPDATE demo_population_counters SET
      application_pending = (SELECT COUNT(*) FROM demo_membership_applications WHERE status IN ('submitted', 'local_review', 'under_local_review', 'additional_information_requested')),
      demo_member_total = (SELECT COUNT(*) FROM demo_members WHERE status != 'inactive'),
      last_event_at = ?, updated_at = ? WHERE id = 'population-national'`,
        )
        .bind(now, now),
    );
    statements.push(
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
      SELECT ?, ?, 'application.reviewed', 'membership_application', ?, ?, ? WHERE ${decided}`,
        )
        .bind(
          safeId("audit"),
          userId,
          applicationId,
          JSON.stringify({
            status,
            fromStatus: previous.status,
            reference: previous.reference_number,
            publicReason,
            humanDecision: true,
            role: adminRole,
            scope: scopedCenters,
          }),
          now,
          applicationId,
          decisionToken,
        ),
    );
    const [claim] = await db.batch(statements);
    if (!claim.meta.changes)
      return fail(409, "Aplikimi u ndryshua nga një shqyrtues tjetër. Rifresko të dhënat.", {
        code: "conflict",
      });
    return NextResponse.json(
      { ok: true, demo: true, id: applicationId, status },
      { headers: responseHeaders },
    );
  }

  if (body.action === "review_activation") {
    const requestId = body.requestId;
    const status = body.status === "verified" ? "verified" : body.status === "rejected" ? "rejected" : "";
    const reason = textInput(body.reason) ?? "";
    if (!isRecordId(requestId))
      return fail(422, "Zgjidh kërkesën e aktivizimit për të cilën po vendos.", { field: "requestId" });
    if (!status) return fail(422, "Zgjidh vendimin: verifiko ose refuzo.", { field: "status" });
    if (reason.length < 8)
      return fail(422, "Shkruaj një arsye prej së paku 8 shenjash.", { field: "reason" });
    if (reason.length > 240)
      return fail(422, "Arsyeja mund të ketë më së shumti 240 shenja.", { field: "reason" });
    const scopeSql = scopedCenters.length
      ? ` AND m.local_center_id IN (${scopedCenters.map(() => "?").join(",")})`
      : "";
    const activation = await db
      .prepare(
        `SELECT ar.id, ar.user_id, ar.member_number, ar.status, m.id AS member_id, m.status AS member_status, m.local_center_id
      FROM demo_activation_requests ar JOIN demo_members m ON m.membership_number = ar.member_number
      WHERE ar.id = ?${scopeSql}`,
      )
      .bind(requestId, ...scopedCenters)
      .first<{
        id: string;
        user_id: string | null;
        member_number: string;
        status: string;
        member_id: string;
        member_status: string;
        local_center_id: string | null;
      }>();
    if (!activation)
      return fail(404, "Kërkesa nuk u gjet brenda fushës së autorizuar.", { code: "not_found" });
    if (activation.user_id && activation.user_id === userId)
      return fail(403, "Vendimin për kërkesën tënde duhet ta marrë një shqyrtues tjetër.", {
        code: "own_record",
      });
    if (activation.status !== "human_review") {
      // Repeating the decision that was taken changes nothing. Asking for the
      // opposite one must not be answered as if it had been recorded.
      if (activation.status === status)
        return NextResponse.json(
          { ok: true, demo: true, id: requestId, status: activation.status, existing: true },
          { headers: responseHeaders },
        );
      return fail(
        409,
        activation.status === "verified"
          ? "Kjo kërkesë është verifikuar tashmë dhe anëtari është lidhur me llogarinë; vendimi nuk ndryshohet më. Rifresko listën."
          : "Kjo kërkesë është mbyllur tashmë pa lidhje dhe vendimi nuk ndryshohet më. Për një verifikim, anëtari dërgon një kërkesë të re aktivizimi.",
        { code: "already_decided" },
      );
    }
    if (status === "verified") {
      if (!activation.user_id)
        return fail(409, "Rekordi i vjetër nuk ka pronar dhe nuk mund të lidhet automatikisht.", {
          code: "no_owner",
        });
      if (activation.member_status !== "active")
        return fail(
          409,
          "Ky rekord anëtarësie nuk është aktiv, ndaj nuk mund të lidhet me llogari. Refuzoje kërkesën me arsye.",
          { code: "member_inactive" },
        );
      // Refuse with a reason the reviewer can act on instead of failing later.
      const taken = await db
        .prepare(
          `SELECT CASE WHEN member_id = ? THEN 'member' ELSE 'account' END AS holder FROM demo_member_account_links
          WHERE member_id = ? OR user_id = ?
        UNION ALL
        SELECT 'application' AS holder FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id = p.application_id
          WHERE p.auth_user_id = ? AND a.status IN ('approved', 'suspended')
        LIMIT 1`,
        )
        .bind(activation.member_id, activation.member_id, activation.user_id, activation.user_id)
        .first<{ holder: string }>();
      if (taken)
        return fail(
          409,
          taken.holder === "member"
            ? "Ky anëtar është lidhur tashmë me një llogari tjetër. Refuzoje këtë kërkesë me arsye."
            : "Llogaria kërkuese ka tashmë një anëtarësi. Refuzoje këtë kërkesë me arsye.",
          { code: taken.holder === "member" ? "member_already_linked" : "already_member" },
        );
    }
    // The decision, the link and the notices are one transaction; the follow-ups
    // only run when this request's own claim went through.
    const reviewToken = crypto.randomUUID();
    const decided = "EXISTS (SELECT 1 FROM demo_activation_requests WHERE id = ? AND review_token = ?)";
    const duplicateReason =
      "Një kërkesë tjetër për të njëjtin numër anëtari u verifikua; kjo kërkesë u mbyll.";
    const statements = [
      db
        .prepare(
          `UPDATE demo_activation_requests SET status = ?, review_reason = ?, review_token = ?, updated_at = ?
        WHERE id = ? AND status = 'human_review' AND (? = 'rejected' OR NOT EXISTS (
          SELECT 1 FROM demo_member_account_links WHERE member_id = ? OR user_id = ?
        ))`,
        )
        .bind(
          status,
          reason,
          reviewToken,
          now,
          requestId,
          status,
          activation.member_id,
          activation.user_id ?? "",
        ),
    ];
    if (status === "verified" && activation.user_id) {
      statements.push(
        db
          .prepare(
            `INSERT INTO demo_member_account_links
          (id, member_id, user_id, activation_request_id, status, linked_at, updated_at)
          SELECT ?, ?, ?, ?, 'active', ?, ? WHERE ${decided}`,
          )
          .bind(
            safeId("member-link"),
            activation.member_id,
            activation.user_id,
            requestId,
            now,
            now,
            requestId,
            reviewToken,
          ),
        // Older records may hold further claims on the same number; they are
        // closed with a notice so nobody keeps waiting for a decision.
        db
          .prepare(
            `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, created_at, read_at)
          SELECT 'notification-' || lower(hex(randomblob(16))), other.user_id, 'Anëtarësim', 'Anëtarësia jote nuk u lidh me këtë llogari', ?, ?, NULL
          FROM demo_activation_requests other
          WHERE other.member_number = ? AND other.status = 'human_review' AND other.id != ? AND other.user_id IS NOT NULL AND ${decided}`,
          )
          .bind(duplicateReason, now, activation.member_number, requestId, requestId, reviewToken),
        db
          .prepare(
            `UPDATE demo_activation_requests SET status = 'rejected', review_reason = ?, updated_at = ?
          WHERE member_number = ? AND status = 'human_review' AND id != ? AND ${decided}`,
          )
          .bind(duplicateReason, now, activation.member_number, requestId, requestId, reviewToken),
      );
    }
    if (activation.user_id) {
      statements.push(
        db
          .prepare(
            `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, created_at, read_at)
        SELECT ?, ?, 'Anëtarësim', ?, ?, ?, NULL WHERE ${decided}`,
          )
          .bind(
            safeId("notification"),
            activation.user_id,
            status === "verified"
              ? "Anëtarësia jote u lidh me këtë llogari"
              : "Anëtarësia jote nuk u lidh me këtë llogari",
            reason,
            now,
            requestId,
            reviewToken,
          ),
      );
    }
    statements.push(
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'activation.reviewed', 'activation_request', ?, ?, ? WHERE ${decided}`,
        )
        .bind(
          safeId("audit"),
          userId,
          requestId,
          JSON.stringify({ status, role: adminRole, scope: scopedCenters }),
          now,
          requestId,
          reviewToken,
        ),
    );
    const [claim] = await db.batch(statements);
    if (!claim.meta.changes)
      return fail(
        409,
        "Kërkesa u vendos ndërkohë nga një shqyrtues tjetër, ose anëtari u lidh me një llogari. Rifresko të dhënat.",
        { code: "conflict" },
      );
    return NextResponse.json({ ok: true, demo: true, id: requestId, status }, { headers: responseHeaders });
  }

  if (body.action === "create_poll") {
    const title = textInput(body.title);
    const optionList = Array.isArray(body.options) ? body.options : [];
    if (title === null || optionList.some((option) => typeof option !== "string"))
      return fail(422, "Pyetja dhe alternativat duhet të jenë tekst.", {
        field: title === null ? "title" : "options",
      });
    const options = (optionList as string[]).map((option) => option.trim()).filter(Boolean);
    if (!title || options.length < 2)
      return fail(422, "Votimi kërkon pyetje dhe së paku dy alternativa.", {
        field: title ? "options" : "title",
      });
    if (title.length > 180)
      return fail(422, "Pyetja mund të ketë më së shumti 180 shenja.", { field: "title" });
    if (options.length > 8)
      return fail(422, "Një votim mund të ketë më së shumti tetë alternativa.", { field: "options" });
    if (options.some((option) => option.length > 120))
      return fail(422, "Çdo alternativë mund të ketë më së shumti 120 shenja.", { field: "options" });
    if (new Set(options.map((option) => option.toLocaleLowerCase("sq"))).size !== options.length)
      return fail(422, "Dy alternativa kanë të njëjtin tekst. Ndrysho njërën prej tyre.", {
        field: "options",
      });
    if (body.durationDays !== undefined && ![3, 7, 14].includes(Number(body.durationDays)))
      return fail(422, "Kohëzgjatja e votimit duhet të jetë 3, 7 ose 14 ditë.", { field: "durationDays" });
    const id = safeId("poll"),
      durationDays = body.durationDays === undefined ? 7 : Number(body.durationDays);
    const ballotType = String(body.ballotType ?? ""),
      resultVisibility = String(body.resultVisibility ?? ""),
      audience = String(body.audience ?? "");
    if (!["secret", "identified"].includes(ballotType))
      return fail(422, "Lloji i ballotës duhet të jetë secret ose identified.", { field: "ballotType" });
    if (!["after_close", "after_audit"].includes(resultVisibility))
      return fail(422, "Rregulli i rezultateve duhet të jetë after_close ose after_audit.", {
        field: "resultVisibility",
      });
    if (!["center", "all_active"].includes(audience))
      return fail(422, "Audienca duhet të jetë center ose all_active.", { field: "audience" });
    const closesAt = now + durationDays * 86400000;
    if (audience === "all_active" && scopedCenters.length)
      return fail(403, "Ky rol koordinatori është i kufizuar te qendra dhe nuk mund të hapë votim kombëtar.");
    // A Center poll belongs to exactly one Center: the one named in the
    // request, or the role's own Center when the role has exactly one.
    let centerId: string | null = null;
    if (audience === "center") {
      const requested =
        body.centerId === undefined || body.centerId === null || body.centerId === ""
          ? ""
          : textInput(body.centerId);
      // A value that is not text names no Center; it is not a reason to fall
      // back to the role's own Center.
      if (requested === null) return fail(422, "Qendra e zgjedhur nuk ekziston.", { field: "centerId" });
      if (requested) {
        if (organizationUnit(requested)?.type !== "center")
          return fail(422, "Qendra e zgjedhur nuk ekziston.", { field: "centerId" });
        if (!unitAllowedForScope(requested, scopedCenters))
          return fail(403, "Kjo Qendër është jashtë fushës së këtij roli.", { field: "centerId" });
        centerId = requested;
      } else if (scopedCenters.length === 1) centerId = scopedCenters[0];
      else
        return fail(
          422,
          "Ky rol mbulon më shumë se një Qendër. Zgjidh Qendrën për të cilën hapet votimi, ose hap një votim kombëtar.",
          { field: "centerId", code: "center_required" },
        );
    }
    // Results held for an audit are released by an auditor other than the
    // poll's author. Where nobody else holds that role, the poll could never
    // show its results, so the rule is not accepted.
    if (resultVisibility === "after_audit" && !anotherStaffMemberHolds(user, "auditor", centerId))
      return fail(
        422,
        "Rezultatet pas auditit i liron një auditor tjetër, jo ai që e hap votimin. Në këtë mjedis nuk ka auditor tjetër për këtë audiencë, ndaj zgjidh “Pas mbylljes”.",
        { field: "resultVisibility", code: "second_auditor_unavailable" },
      );
    const eligibleUsersSql = `SELECT p.auth_user_id AS user_id FROM demo_application_profiles p
      JOIN demo_membership_applications a ON a.id = p.application_id
      WHERE a.status = 'approved'${centerId ? " AND a.assigned_center_id = ?" : ""}
      UNION
      SELECT l.user_id AS user_id FROM demo_member_account_links l
      JOIN demo_members m ON m.id = l.member_id
      WHERE l.status = 'active' AND m.status = 'active'${centerId ? " AND m.local_center_id = ?" : ""}`;
    const eligibleBindings = centerId ? [centerId, centerId] : [];
    const expected = await db
      .prepare(`SELECT COUNT(*) AS count FROM (${eligibleUsersSql}) eligible`)
      .bind(...eligibleBindings)
      .first<{ count: number }>();
    if (Number(expected?.count ?? 0) > 5000)
      return NextResponse.json(
        {
          error:
            "Audienca kalon kufirin sinkron prej 5.000. Krijo snapshot-in përmes worker-it me pako para hapjes.",
        },
        { status: 503, headers: responseHeaders },
      );
    const electorateProblem = secretBallotElectorateError(ballotType, Number(expected?.count ?? 0));
    if (electorateProblem)
      return fail(409, electorateProblem, { field: "ballotType", code: "electorate_too_small" });
    const pollWait = await reserveAttempt(`data-api:poll:${userId}`, 30, 60 * 60 * 1000);
    if (pollWait !== null)
      return overBudget(
        (wait) => `Janë hapur shumë votime brenda një ore nga kjo llogari. Provo përsëri ${wait}.`,
        pollWait,
      );
    const results = await db.batch([
      db
        .prepare(
          `INSERT INTO demo_polls (id, title, description, audience_rule_json, ballot_type, result_visibility, allow_abstain, status, opens_at, closes_at, creator_user_id, created_at, updated_at)
        VALUES (?, ?, 'Konsultim QA; jo zgjedhje statutore.', ?, ?, ?, 1, 'open', ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          title,
          JSON.stringify({ audience, centerId, eligibilityFrozenAt: now }),
          ballotType,
          resultVisibility,
          now,
          closesAt,
          userId,
          now,
          now,
        ),
      db
        .prepare(
          `INSERT OR IGNORE INTO demo_poll_eligibility (id, poll_id, user_id, eligible_at)
        SELECT ? || '-' || eligible.user_id, ?, eligible.user_id, ? FROM (${eligibleUsersSql}) eligible`,
        )
        .bind(`eligibility-${id}`, id, now, ...eligibleBindings),
      // Every voter on the frozen list, and nobody else, finds the new poll among their notices. The notice says
      // when voting closes and whether the ballot is secret; it never holds a choice.
      db
        .prepare(
          `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, target_unit_id, target_type, target_id, created_at, read_at)
        SELECT 'notification-' || lower(hex(randomblob(16))), e.user_id, 'Votim', ?, ?, ?, 'poll', ?, ?, NULL
        FROM demo_poll_eligibility e WHERE e.poll_id = ?`,
        )
        .bind(
          `Votim i ri: ${title}`,
          `Ke të drejtë vote. Votimi mbyllet më ${formatDateTime(closesAt)}.${
            ballotType === "secret" ? " Vota është e fshehtë." : ""
          }`,
          centerId ?? "national",
          id,
          now,
          id,
        ),
      ...options.map((option, index) =>
        db
          .prepare("INSERT INTO demo_poll_options (id, poll_id, label, position) VALUES (?, ?, ?, ?)")
          .bind(safeId("option"), id, option, index + 1),
      ),
      // The log states the size of the list that was actually frozen.
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        VALUES (?, ?, 'poll.created', 'poll', ?,
          json_set(?, '$.eligibilityCount', (SELECT COUNT(*) FROM demo_poll_eligibility WHERE poll_id = ?)), ?)`,
        )
        .bind(
          safeId("audit"),
          userId,
          id,
          JSON.stringify({
            ballotType,
            optionCount: options.length,
            audience,
            centerId,
            durationDays,
            resultVisibility,
            eligibilityFrozenAt: now,
            statutoryElection: false,
            role: adminRole,
          }),
          id,
          now,
        ),
    ]);
    const eligibilityCount = Number(results[1].meta.changes ?? 0);
    return NextResponse.json(
      {
        ok: true,
        demo: true,
        id,
        status: "open",
        closesAt,
        audience,
        centerId,
        resultVisibility,
        eligibilityCount,
        eligibilityFrozenAt: now,
      },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "vote") {
    if (!(await activeMembership()))
      return NextResponse.json(
        { error: "Vetëm anëtarët aktivë të listës së ngrirë mund të votojnë." },
        { status: 403, headers: responseHeaders },
      );
    const pollId = textInput(body.pollId),
      optionId = textInput(body.optionId);
    if (!isRecordId(pollId) || !isRecordId(optionId))
      return fail(422, "Zgjidh një alternativë.", { field: isRecordId(pollId) ? "optionId" : "pollId" });
    const poll = await db
      .prepare("SELECT id, ballot_type, status, opens_at, closes_at FROM demo_polls WHERE id = ?")
      .bind(pollId)
      .first<{ id: string; ballot_type: string; status: string; opens_at: number; closes_at: number }>();
    // Closed from the closing instant on, the same instant from which results may be shown.
    if (!poll || poll.status !== "open" || poll.opens_at > now || poll.closes_at <= now)
      return NextResponse.json(
        { error: "Votimi nuk është i hapur." },
        { status: 409, headers: responseHeaders },
      );
    const option = await db
      .prepare("SELECT id FROM demo_poll_options WHERE id = ? AND poll_id = ?")
      .bind(optionId, pollId)
      .first<{ id: string }>();
    if (!option)
      return NextResponse.json(
        { error: "Alternativë e pavlefshme." },
        { status: 422, headers: responseHeaders },
      );
    const eligibility = await db
      .prepare("SELECT consumed_at FROM demo_poll_eligibility WHERE poll_id = ? AND user_id = ?")
      .bind(pollId, userId)
      .first<{ consumed_at: number | null }>();
    if (!eligibility)
      return NextResponse.json(
        { error: "Kjo llogari nuk është në audiencën e këtij votimi." },
        { status: 403, headers: responseHeaders },
      );
    if (eligibility.consumed_at)
      return NextResponse.json(
        { error: "Vota QA është regjistruar tashmë." },
        { status: 409, headers: responseHeaders },
      );
    // Codes issued before as RECEIPT-… keep their spelling; nothing reads the prefix.
    const receipt = await uniqueReference("VOTA", "demo_poll_receipts", { groups: 3 }),
      ballotProof = reference("BALLOT-PROOF"),
      consumptionToken = crypto.randomUUID();
    const results = await db.batch([
      db
        .prepare(
          `UPDATE demo_poll_eligibility SET consumed_at = ?, consumption_token = ?
        WHERE poll_id = ? AND user_id = ? AND consumed_at IS NULL
          AND EXISTS (SELECT 1 FROM demo_polls WHERE id = ? AND status = 'open' AND opens_at <= ? AND closes_at > ?)
          AND EXISTS (SELECT 1 FROM demo_poll_options WHERE id = ? AND poll_id = ?)
          AND (
          EXISTS (SELECT 1 FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id = p.application_id
            WHERE p.auth_user_id = ? AND a.status = 'approved')
          OR EXISTS (SELECT 1 FROM demo_member_account_links l JOIN demo_members m ON m.id = l.member_id
            WHERE l.user_id = ? AND l.status = 'active' AND m.status = 'active')
        )`,
        )
        .bind(now, consumptionToken, pollId, userId, pollId, now, now, optionId, pollId, userId, userId),
      db
        .prepare(
          `INSERT INTO demo_poll_votes (id, poll_id, option_id, ballot_receipt_hash, voter_user_id, cast_at)
        SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (
          SELECT 1 FROM demo_poll_eligibility WHERE poll_id = ? AND user_id = ? AND consumption_token = ?
        )`,
        )
        .bind(
          safeId("ballot"),
          pollId,
          optionId,
          ballotProof,
          poll.ballot_type === "identified" ? userId : null,
          // A secret ballot does not record when it was cast: the voter's
          // eligibility, receipt and audit entry all carry that moment.
          poll.ballot_type === "identified" ? now : poll.opens_at,
          pollId,
          userId,
          consumptionToken,
        ),
      db
        .prepare(
          `INSERT INTO demo_poll_receipts (id, poll_id, user_id, receipt_code, created_at)
        SELECT ?, ?, ?, ?, ? WHERE EXISTS (
          SELECT 1 FROM demo_poll_eligibility WHERE poll_id = ? AND user_id = ? AND consumption_token = ?
        )`,
        )
        .bind(safeId("receipt"), pollId, userId, receipt, now, pollId, userId, consumptionToken),
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'poll.ballot_cast', 'poll', ?, ?, ? WHERE EXISTS (
          SELECT 1 FROM demo_poll_eligibility WHERE poll_id = ? AND user_id = ? AND consumption_token = ?
        )`,
        )
        .bind(
          safeId("audit"),
          userId,
          pollId,
          JSON.stringify({ secretBallot: poll.ballot_type === "secret", selectionLogged: false }),
          now,
          pollId,
          userId,
          consumptionToken,
        ),
    ]);
    if (!results[0].meta.changes)
      return NextResponse.json(
        { error: "Vota QA është regjistruar tashmë." },
        { status: 409, headers: responseHeaders },
      );
    return NextResponse.json(
      { ok: true, demo: true, pollId, receipt, secretBallot: poll.ballot_type === "secret" },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "close_poll") {
    const pollId = textInput(body.pollId);
    if (!isRecordId(pollId)) return fail(422, "Zgjidh votimin që do të mbyllet.", { field: "pollId" });
    const reason = textInput(body.reason);
    if (reason === null || reason.length < 10 || reason.length > 300)
      return fail(
        422,
        "Shkruaj arsyen e mbylljes së hershme me 10 deri në 300 shenja; ajo ruhet në auditim.",
        {
          field: "reason",
        },
      );
    const poll = await db
      .prepare(
        "SELECT status, closes_at, json_extract(audience_rule_json, '$.centerId') AS center_id FROM demo_polls WHERE id = ?",
      )
      .bind(pollId)
      .first<{ status: string; closes_at: number; center_id: string | null }>();
    // A poll outside the role's Centers is answered like one that does not exist.
    if (!poll || (scopedCenters.length && !(poll.center_id && scopedCenters.includes(poll.center_id))))
      return fail(404, "Votimi nuk u gjet.", { code: "not_found" });
    if (poll.status !== "open" || poll.closes_at <= now)
      return NextResponse.json(
        { ok: true, demo: true, pollId, closedAt: Math.min(poll.closes_at, now), existing: true },
        { headers: responseHeaders },
      );
    // Moving the closing time to now ends voting at once: a ballot is accepted only before the closing time, in the
    // same transaction that records it. The log entry carries the same condition, so a poll that was already closed
    // logs nothing.
    const stillOpen = "EXISTS (SELECT 1 FROM demo_polls WHERE id = ? AND status = 'open' AND closes_at > ?)";
    // A ballot that started before this request and committed first was accepted against the planned closing time;
    // the recorded closing time stays after it, so no accepted ballot appears to have come after the close.
    const closeMoment = `MAX(?, COALESCE((SELECT MAX(consumed_at) + 1 FROM demo_poll_eligibility WHERE poll_id = ?), 0))`;
    const [, closed] = await db.batch([
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'poll.closed_early', 'poll', ?, ?, ? WHERE ${stillOpen}`,
        )
        .bind(
          safeId("audit"),
          userId,
          pollId,
          JSON.stringify({ reason, scheduledClose: poll.closes_at, role: adminRole }),
          now,
          pollId,
          now,
        ),
      db
        .prepare(
          `UPDATE demo_polls SET closes_at = ${closeMoment}, updated_at = ? WHERE id = ? AND status = 'open' AND closes_at > ?`,
        )
        .bind(now, pollId, now, pollId, now),
    ]);
    const closedAt =
      (
        await db
          .prepare("SELECT closes_at FROM demo_polls WHERE id = ?")
          .bind(pollId)
          .first<{ closes_at: number }>()
      )?.closes_at ?? now;
    if (!closed.meta.changes)
      return NextResponse.json(
        { ok: true, demo: true, pollId, closedAt, existing: true },
        { headers: responseHeaders },
      );
    return NextResponse.json({ ok: true, demo: true, pollId, closedAt }, { headers: responseHeaders });
  }

  if (body.action === "release_poll_results") {
    const pollId = textInput(body.pollId);
    if (!isRecordId(pollId)) return fail(422, "Zgjidh votimin që do të lirohet.", { field: "pollId" });
    // An auditor limited to Centers releases the polls of those Centers only.
    const releaseScopeSql = scopedCenters.length
      ? ` AND json_extract(audience_rule_json, '$.centerId') IN (${scopedCenters.map(() => "?").join(",")})`
      : "";
    const result = await db
      .prepare(
        `UPDATE demo_polls SET results_released_at = ?, updated_at = ? WHERE id = ? AND result_visibility = 'after_audit' AND closes_at <= ? AND results_released_at IS NULL AND creator_user_id IS NOT NULL AND creator_user_id != ?${releaseScopeSql}`,
      )
      .bind(now, now, pollId, now, userId, ...scopedCenters)
      .run();
    if (!result.meta.changes) {
      // Nothing was released; say which of the conditions was not met.
      const poll = await db
        .prepare(
          "SELECT result_visibility, closes_at, results_released_at, creator_user_id, audience_rule_json FROM demo_polls WHERE id = ?",
        )
        .bind(pollId)
        .first<{
          audience_rule_json: string;
          result_visibility: string;
          closes_at: number;
          results_released_at: number | null;
          creator_user_id: string | null;
        }>();
      const centerOfPoll = poll ? pollCenter(poll.audience_rule_json) : null;
      if (!poll || (scopedCenters.length && !(centerOfPoll && scopedCenters.includes(centerOfPoll))))
        return fail(404, "Votimi nuk u gjet.", { code: "not_found" });
      if (!poll.creator_user_id || poll.creator_user_id === userId)
        return fail(
          409,
          anotherStaffMemberHolds(user, "auditor", centerOfPoll)
            ? "Rezultatet lirohen nga një person tjetër, jo nga llogaria që e ka hapur votimin. Kërkoji një auditori tjetër ta bëjë lirimin."
            : "Rezultatet lirohen nga një person tjetër, jo nga llogaria që e ka hapur votimin, dhe në këtë mjedis nuk ka auditor tjetër për këtë votim. Rezultatet e tij mbeten të mbyllura.",
          { code: "own_record" },
        );
      if (poll.result_visibility !== "after_audit")
        return fail(409, "Ky votim i shfaq rezultatet vetë pas mbylljes dhe nuk kërkon lirim nga auditori.", {
          code: "release_not_required",
        });
      if (poll.results_released_at)
        return NextResponse.json(
          { ok: true, demo: true, pollId, releasedAt: poll.results_released_at, existing: true },
          { headers: responseHeaders },
        );
      return fail(409, "Votimi është ende i hapur. Rezultatet lirohen pasi të mbyllet.", {
        code: "poll_open",
      });
    }
    await recordAudit("poll.results_released", "poll", pollId, {
      role: adminRole,
      secondPersonApproval: true,
      distinctApprover: true,
    });
    return NextResponse.json({ ok: true, demo: true, pollId, releasedAt: now }, { headers: responseHeaders });
  }

  if (body.action === "create_content_draft") {
    const title = textInput(body.title),
      contentBody = textInput(body.content);
    if (title === null || !title)
      return fail(422, "Titulli i përmbajtjes është i nevojshëm.", { field: "title" });
    if (title.length > 160)
      return fail(422, "Titulli mund të ketë më së shumti 160 shenja.", { field: "title" });
    if (contentBody === null || contentBody.length < 10)
      return fail(422, "Shkruaj së paku 10 shenja për përmbajtjen.", { field: "content" });
    if (contentBody.length > 4000)
      return fail(422, "Përmbajtja mund të ketë më së shumti 4.000 shenja. Shkurtoje dhe provo përsëri.", {
        field: "content",
      });
    if (body.language !== undefined && !["sq", "sr", "en"].includes(body.language as string))
      return fail(422, "Gjuha e përmbajtjes duhet të jetë sq, sr ose en.", { field: "language" });
    if (body.surface !== undefined && !["public", "member", "resources"].includes(body.surface as string))
      return fail(422, "Vendi i shfaqjes duhet të jetë public, member ose resources.", { field: "surface" });
    const language = typeof body.language === "string" ? body.language : "sq";
    const surface = typeof body.surface === "string" ? body.surface : "resources",
      id = safeId("content");
    const targetUnitId = String(body.targetUnitId ?? scopedCenters[0] ?? "national");
    if (!unitAllowedForScope(targetUnitId, scopedCenters))
      return fail(403, "Njësia e përmbajtjes është jashtë fushës së autorizuar.", { field: "targetUnitId" });
    await db.batch([
      db
        .prepare(
          "INSERT INTO demo_content_items (id, title, language, surface, body, target_unit_id, status, version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'draft', 1, ?, ?)",
        )
        .bind(id, title, language, surface, contentBody, targetUnitId, now, now),
      db
        .prepare(
          "INSERT INTO demo_content_versions (id, content_id, version, title, language, surface, body, target_unit_id, status, created_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?, 'draft', ?)",
        )
        .bind(safeId("content-version"), id, title, language, surface, contentBody, targetUnitId, now),
    ]);
    await recordAudit("cms.draft_created", "content_item", id, {
      language,
      surface,
      targetUnitId,
      role: adminRole,
    });
    return NextResponse.json(
      {
        ok: true,
        demo: true,
        item: {
          id,
          title,
          language,
          surface,
          body: contentBody,
          target_unit_id: targetUnitId,
          status: "draft",
          version: 1,
          updated_at: now,
        },
      },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "create_content_version") {
    const contentId = textInput(body.contentId);
    if (!isRecordId(contentId))
      return fail(422, "Zgjidh përmbajtjen që po ndryshon.", { field: "contentId" });
    const current = await db
      .prepare(
        "SELECT title, language, surface, body, target_unit_id, version FROM demo_content_items WHERE id = ?",
      )
      .bind(contentId)
      .first<{
        title: string;
        language: string;
        surface: string;
        body: string;
        target_unit_id: string;
        version: number;
      }>();
    if (!current) return fail(404, "Përmbajtja nuk u gjet.");
    if (!unitAllowedForScope(current.target_unit_id, scopedCenters))
      return fail(403, "Përmbajtja është jashtë fushës së autorizuar.");
    const title = body.title === undefined ? current.title : textInput(body.title),
      contentBody = body.content === undefined ? current.body : textInput(body.content);
    if (!title || contentBody === null || contentBody.length < 10)
      return fail(422, "Versioni kërkon titull dhe së paku 10 shenja përmbajtje.", {
        field: title ? "content" : "title",
      });
    if (title.length > 160)
      return fail(422, "Titulli mund të ketë më së shumti 160 shenja.", { field: "title" });
    if (contentBody.length > 4000)
      return fail(422, "Përmbajtja mund të ketë më së shumti 4.000 shenja. Shkurtoje dhe provo përsëri.", {
        field: "content",
      });
    if (body.language !== undefined && !["sq", "sr", "en"].includes(body.language as string))
      return fail(422, "Gjuha e versionit duhet të jetë sq, sr ose en.", { field: "language" });
    if (body.surface !== undefined && !["public", "member", "resources"].includes(body.surface as string))
      return fail(422, "Vendi i shfaqjes duhet të jetë public, member ose resources.", { field: "surface" });
    // An editor may say which version the change was written against.
    const staleEdit = () =>
      fail(
        409,
        "Dikush tjetër e ka ndryshuar këtë përmbajtje ndërkohë. Rifresko listën, shiko versionin e ri dhe ruaje ndryshimin përsëri.",
        { code: "version_conflict" },
      );
    if (body.baseVersion !== undefined && body.baseVersion !== current.version) return staleEdit();
    const language = body.language === undefined ? current.language : String(body.language);
    const surface = body.surface === undefined ? current.surface : String(body.surface);
    const version = current.version + 1;
    // The item moves to the next version only from the version that was read,
    // so two editors saving together cannot both become that next version.
    // The version row is written first, under the same condition as the move:
    // inside one transaction both see the item as it was, so either both
    // happen or neither does. A timestamp would not tell two requests apart.
    const [, moved] = await db.batch([
      db
        .prepare(
          `INSERT INTO demo_content_versions (id, content_id, version, title, language, surface, body, target_unit_id, status, created_at)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?
        WHERE EXISTS (SELECT 1 FROM demo_content_items WHERE id = ? AND version = ?)`,
        )
        .bind(
          safeId("content-version"),
          contentId,
          version,
          title,
          language,
          surface,
          contentBody,
          current.target_unit_id,
          now,
          contentId,
          current.version,
        ),
      db
        .prepare(
          "UPDATE demo_content_items SET title = ?, language = ?, surface = ?, body = ?, status = 'draft', version = ?, updated_at = ? WHERE id = ? AND version = ?",
        )
        .bind(title, language, surface, contentBody, version, now, contentId, current.version),
    ]);
    if (!moved.meta.changes) return staleEdit();
    await recordAudit("cms.version_created", "content_item", contentId, {
      version,
      language,
      role: adminRole,
    });
    return NextResponse.json(
      { ok: true, demo: true, id: contentId, status: "draft", version, language },
      { headers: responseHeaders },
    );
  }

  if (body.action === "publish_content") {
    const contentId = textInput(body.contentId);
    if (!isRecordId(contentId))
      return fail(422, "Zgjidh përmbajtjen që do të publikohet.", { field: "contentId" });
    const current = await db
      .prepare("SELECT version, status, target_unit_id FROM demo_content_items WHERE id = ?")
      .bind(contentId)
      .first<{ version: number; status: string; target_unit_id: string }>();
    if (!current) return fail(404, "Përmbajtja nuk u gjet.");
    if (!unitAllowedForScope(current.target_unit_id, scopedCenters))
      return fail(403, "Përmbajtja është jashtë fushës së autorizuar.");
    const changedMeanwhile = () =>
      fail(
        409,
        "Përmbajtja u ndryshua ndërkohë dhe ka një version më të ri. Rifresko listën dhe shiko versionin e fundit para publikimit.",
        { code: "version_conflict" },
      );
    // The reviewer may name the version that was read before publishing.
    if (body.version !== undefined && body.version !== current.version) return changedMeanwhile();
    if (current.status === "published")
      return NextResponse.json(
        {
          ok: true,
          demo: true,
          id: contentId,
          status: "published",
          version: current.version,
          existing: true,
        },
        { headers: responseHeaders },
      );
    // Exactly the version that was read becomes public: if a newer version was
    // saved in the meantime nothing is published. The log entry and the
    // version row come first and carry the same condition as the change of
    // the item itself. Inside one transaction all three see the item as it
    // was, so a request that publishes nothing also logs nothing, even when
    // another request published in the same millisecond.
    const unpublished =
      "EXISTS (SELECT 1 FROM demo_content_items WHERE id = ? AND version = ? AND status != 'published')";
    const [, , published] = await db.batch([
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'cms.content_published', 'content_item', ?, ?, ? WHERE ${unpublished}`,
        )
        .bind(
          safeId("audit"),
          userId,
          contentId,
          JSON.stringify({ version: current.version, role: adminRole }),
          now,
          contentId,
          current.version,
        ),
      db
        .prepare(
          `UPDATE demo_content_versions SET status = 'published' WHERE content_id = ? AND version = ? AND ${unpublished}`,
        )
        .bind(contentId, current.version, contentId, current.version),
      db
        .prepare(
          "UPDATE demo_content_items SET status = 'published', updated_at = ? WHERE id = ? AND version = ? AND status != 'published'",
        )
        .bind(now, contentId, current.version),
    ]);
    if (!published.meta.changes) {
      const latest = await db
        .prepare("SELECT version, status FROM demo_content_items WHERE id = ?")
        .bind(contentId)
        .first<{ version: number; status: string }>();
      if (latest?.status === "published" && latest.version === current.version)
        return NextResponse.json(
          {
            ok: true,
            demo: true,
            id: contentId,
            status: "published",
            version: current.version,
            existing: true,
          },
          { headers: responseHeaders },
        );
      return changedMeanwhile();
    }
    return NextResponse.json(
      { ok: true, demo: true, id: contentId, status: "published", version: current.version },
      { headers: responseHeaders },
    );
  }

  if (body.action === "unpublish_content") {
    const contentId = textInput(body.contentId);
    if (!isRecordId(contentId))
      return fail(422, "Zgjidh përmbajtjen që do të tërhiqet nga publikimi.", { field: "contentId" });
    const reason = textInput(body.reason);
    if (reason === null || reason.length < 10 || reason.length > 300)
      return fail(422, "Shkruaj arsyen e tërheqjes me 10 deri në 300 shenja; ajo ruhet në auditim.", {
        field: "reason",
      });
    const current = await db
      .prepare("SELECT status, target_unit_id FROM demo_content_items WHERE id = ?")
      .bind(contentId)
      .first<{ status: string; target_unit_id: string }>();
    if (!current) return fail(404, "Përmbajtja nuk u gjet.");
    if (!unitAllowedForScope(current.target_unit_id, scopedCenters))
      return fail(403, "Përmbajtja është jashtë fushës së autorizuar.");
    // Members read the newest published version, which may sit behind a newer draft; every published version of
    // the item is withdrawn, the draft stays a draft, and the log entry is written only when something was public.
    const live = "EXISTS (SELECT 1 FROM demo_content_versions WHERE content_id = ? AND status = 'published')";
    // The item is updated before its versions, while the condition can still see what was live, so a repeat
    // withdrawal changes nothing and leaves the list order alone.
    const [, , withdrawn] = await db.batch([
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'cms.content_withdrawn', 'content_item', ?, ?, ? WHERE ${live}`,
        )
        .bind(
          safeId("audit"),
          userId,
          contentId,
          JSON.stringify({ reason, role: adminRole }),
          now,
          contentId,
        ),
      db
        .prepare(
          `UPDATE demo_content_items SET status = CASE WHEN status = 'published' THEN 'withdrawn' ELSE status END, updated_at = ?
        WHERE id = ? AND ${live}`,
        )
        .bind(now, contentId, contentId),
      db
        .prepare(
          "UPDATE demo_content_versions SET status = 'withdrawn' WHERE content_id = ? AND status = 'published'",
        )
        .bind(contentId),
    ]);
    const status = current.status === "published" ? "withdrawn" : current.status;
    if (!withdrawn.meta.changes)
      return NextResponse.json(
        { ok: true, demo: true, id: contentId, status, existing: true },
        { headers: responseHeaders },
      );
    return NextResponse.json({ ok: true, demo: true, id: contentId, status }, { headers: responseHeaders });
  }

  if (body.action === "create_event") {
    const checked = eventInput(body, now, scopedCenters);
    if (!checked.event) return checked.problem;
    const { title, capacity, visibility, eventDate, description, location, targetUnitId } = checked.event;
    const id = safeId("event");
    await db
      .prepare(
        "INSERT INTO demo_admin_events (id, title, event_date, visibility, capacity, description, location, target_unit_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)",
      )
      .bind(id, title, eventDate, visibility, capacity, description, location, targetUnitId, now, now)
      .run();
    await recordAudit("event.draft_created", "event", id, {
      visibility,
      capacity,
      targetUnitId,
      role: adminRole,
    });
    return NextResponse.json(
      { ok: true, demo: true, id, status: "draft" },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "edit_event") {
    const eventId = textInput(body.eventId);
    if (!isRecordId(eventId)) return fail(422, "Zgjidh draftin që do të ndryshohet.", { field: "eventId" });
    const seen = eventVersionInput(body.updatedAt);
    if (seen === undefined)
      return fail(422, "Versioni i draftit nuk është i vlefshëm.", { field: "updatedAt" });
    const existing = await db
      .prepare("SELECT target_unit_id, status FROM demo_admin_events WHERE id = ?")
      .bind(eventId)
      .first<{ target_unit_id: string; status: string }>();
    if (!existing || !unitAllowedForScope(existing.target_unit_id, scopedCenters))
      return fail(404, "Drafti nuk u gjet brenda fushës së autorizuar.");
    // A published event has members registered on what it said; only a draft is edited in place.
    if (existing.status !== "draft")
      return fail(
        409,
        "Kjo ngjarje është publikuar dhe anëtarët mund të jenë regjistruar. Ndryshimet bëhen në një draft të ri.",
        { code: "event_published" },
      );
    const checked = eventInput(body, now, scopedCenters);
    if (!checked.event) return checked.problem;
    const { title, capacity, visibility, eventDate, description, location, targetUnitId } = checked.event;
    // The draft must still be the one that was read: a draft, in the same unit, and unchanged since the form opened.
    const unchanged = "id = ? AND status = 'draft' AND target_unit_id = ? AND (? IS NULL OR updated_at = ?)";
    const [, edited] = await db.batch([
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'event.draft_edited', 'event', ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM demo_admin_events WHERE ${unchanged})`,
        )
        .bind(
          safeId("audit"),
          userId,
          eventId,
          JSON.stringify({ visibility, capacity, targetUnitId, role: adminRole }),
          now,
          eventId,
          existing.target_unit_id,
          seen,
          seen,
        ),
      db
        .prepare(
          `UPDATE demo_admin_events SET title = ?, event_date = ?, visibility = ?, capacity = ?, description = ?, location = ?, target_unit_id = ?, updated_at = ?
        WHERE ${unchanged}`,
        )
        .bind(
          title,
          eventDate,
          visibility,
          capacity,
          description,
          location,
          targetUnitId,
          now,
          eventId,
          existing.target_unit_id,
          seen,
          seen,
        ),
    ]);
    if (!edited.meta.changes)
      return eventChanged(
        await db
          .prepare("SELECT status FROM demo_admin_events WHERE id = ?")
          .bind(eventId)
          .first<{ status: string }>(),
      );
    return NextResponse.json(
      { ok: true, demo: true, id: eventId, status: "draft" },
      { headers: responseHeaders },
    );
  }

  if (body.action === "publish_event") {
    const eventId = textInput(body.eventId);
    if (!isRecordId(eventId)) return fail(422, "Zgjidh ngjarjen që do të publikohet.", { field: "eventId" });
    const seen = eventVersionInput(body.updatedAt);
    if (seen === undefined)
      return fail(422, "Versioni i draftit nuk është i vlefshëm.", { field: "updatedAt" });
    const event = await db
      .prepare("SELECT target_unit_id, status, event_date FROM demo_admin_events WHERE id = ?")
      .bind(eventId)
      .first<{ target_unit_id: string; status: string; event_date: number }>();
    if (!event || !unitAllowedForScope(event.target_unit_id, scopedCenters))
      return fail(404, "Drafti nuk u gjet brenda fushës së autorizuar.");
    if (event.status === "published")
      return NextResponse.json(
        { ok: true, demo: true, id: eventId, status: "published", existing: true },
        { headers: responseHeaders },
      );
    if (event.event_date <= now)
      return fail(409, "Data e kësaj ngjarjeje ka kaluar. Krijo një draft të ri me datë të ardhshme.", {
        code: "event_date_passed",
      });
    const result = await db
      .prepare(
        `UPDATE demo_admin_events SET status = 'published', updated_at = ?
        WHERE id = ? AND status = 'draft' AND visibility IN ('public', 'members') AND target_unit_id = ?
          AND (? IS NULL OR updated_at = ?)`,
      )
      .bind(now, eventId, event.target_unit_id, seen, seen)
      .run();
    if (!result.meta.changes) {
      const after = await db
        .prepare("SELECT status, visibility FROM demo_admin_events WHERE id = ?")
        .bind(eventId)
        .first<{ status: string; visibility: string }>();
      if (after?.status === "published")
        return NextResponse.json(
          { ok: true, demo: true, id: eventId, status: "published", existing: true },
          { headers: responseHeaders },
        );
      if (after?.status === "draft" && after.visibility === "private")
        return fail(409, "Ngjarjet me ftesë nuk publikohen derisa të ketë modul ftesash.", {
          code: "event_private",
        });
      return eventChanged(after);
    }
    await recordAudit("event.published", "event", eventId, { role: adminRole });
    return NextResponse.json(
      { ok: true, demo: true, id: eventId, status: "published" },
      { headers: responseHeaders },
    );
  }

  // A draft or a published event that has not taken place is cancelled with a reason. Everyone registered or
  // waiting is told in the portal, the event leaves the portal and the public site, and the decision is audited.
  if (body.action === "cancel_event") {
    const eventId = textInput(body.eventId);
    if (!isRecordId(eventId)) return fail(422, "Zgjidh ngjarjen që do të anulohet.", { field: "eventId" });
    const reason = textInput(body.reason);
    if (reason === null || reason.length < 10 || reason.length > 300)
      return fail(422, "Shkruaj arsyen e anulimit me 10 deri në 300 shenja; të regjistruarit e lexojnë.", {
        field: "reason",
      });
    const event = await db
      .prepare("SELECT title, target_unit_id, status, event_date FROM demo_admin_events WHERE id = ?")
      .bind(eventId)
      .first<{ title: string; target_unit_id: string; status: string; event_date: number }>();
    if (!event || !unitAllowedForScope(event.target_unit_id, scopedCenters))
      return fail(404, "Ngjarja nuk u gjet brenda fushës së autorizuar.");
    if (event.status === "cancelled")
      return NextResponse.json(
        { ok: true, demo: true, id: eventId, status: "cancelled", existing: true, notified: 0 },
        { headers: responseHeaders },
      );
    if (event.event_date <= now)
      return fail(409, "Kjo ngjarje ka kaluar; një ngjarje e mbajtur nuk anulohet.", {
        code: "event_date_passed",
      });
    // Everything below is written only while the event is still in the state that was read: a second request,
    // or one that crossed another change, writes nothing.
    const unchanged = "EXISTS (SELECT 1 FROM demo_admin_events WHERE id = ? AND status = ?)";
    const registered =
      "SELECT user_id FROM demo_rsvps WHERE event_id = ? AND status IN ('going', 'waitlist')";
    const count = await db
      .prepare(`SELECT COUNT(*) AS total FROM (${registered})`)
      .bind(eventId)
      .first<{ total: number }>();
    const [, , cancelled] = await db.batch([
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'event.cancelled', 'event', ?, ?, ? WHERE ${unchanged}`,
        )
        .bind(
          safeId("audit"),
          userId,
          eventId,
          JSON.stringify({
            fromStatus: event.status,
            reason,
            notified: Number(count?.total ?? 0),
            role: adminRole,
          }),
          now,
          eventId,
          event.status,
        ),
      db
        .prepare(
          `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, target_unit_id, target_type, target_id, created_at, read_at)
        SELECT 'notification-' || lower(hex(randomblob(16))), user_id, 'Ngjarje', ?, ?, ?, 'event', ?, ?, NULL
        FROM (${registered}) WHERE ${unchanged}`,
        )
        .bind(
          `Ngjarja u anulua: ${event.title}`,
          reason,
          event.target_unit_id ?? "national",
          eventId,
          now,
          eventId,
          eventId,
          event.status,
        ),
      // The reason stays with the event, so the registrants find it next to the cancelled meeting too.
      db
        .prepare(
          "UPDATE demo_admin_events SET status = 'cancelled', cancel_reason = ?, updated_at = ? WHERE id = ? AND status = ?",
        )
        .bind(reason, now, eventId, event.status),
    ]);
    if (!cancelled.meta.changes)
      return fail(
        409,
        "Ngjarja u ndryshua ndërkohë. Rifresko listën dhe kontrollo gjendjen para se ta anulosh.",
        {
          code: "event_changed",
        },
      );
    return NextResponse.json(
      {
        ok: true,
        demo: true,
        id: eventId,
        status: "cancelled",
        notified: event.status === "published" ? Number(count?.total ?? 0) : 0,
      },
      { headers: responseHeaders },
    );
  }

  if (body.action === "test_campaign") {
    const title = textInput(body.title),
      messageBody = textInput(body.message);
    if (title === null || !title) return fail(422, "Titulli është i nevojshëm.", { field: "title" });
    if (title.length > 160)
      return fail(422, "Titulli mund të ketë më së shumti 160 shenja.", { field: "title" });
    if (messageBody === null || messageBody.length < 10)
      return fail(422, "Mesazhi duhet të ketë së paku 10 shenja.", { field: "message" });
    if (messageBody.length > 800)
      return fail(422, "Mesazhi mund të ketë më së shumti 800 shenja. Shkurtoje dhe provo përsëri.", {
        field: "message",
      });
    // An unknown channel must never fall back to the one channel that really delivers.
    if (body.channel !== undefined && !["inapp", "email", "sms", "push"].includes(body.channel as string))
      return fail(422, "Kanali duhet të jetë inapp, email, sms ose push.", { field: "channel" });
    if (body.language !== undefined && !["sq", "sr", "en"].includes(body.language as string))
      return fail(422, "Gjuha e njoftimit duhet të jetë sq, sr ose en.", { field: "language" });
    const id = safeId("campaign"),
      channel = typeof body.channel === "string" ? body.channel : "inapp",
      language = typeof body.language === "string" ? body.language : "sq";
    const targetUnitId = String(body.targetUnitId ?? "national");
    const targetUnit = organizationUnit(targetUnitId);
    if (!targetUnit || !unitAllowedForScope(targetUnitId, scopedCenters))
      return NextResponse.json(
        { error: "Audienca është jashtë fushës së autorizuar." },
        { status: 403, headers: responseHeaders },
      );
    const applicationUnitFilter =
      targetUnit.type === "national"
        ? ""
        : targetUnit.type === "center"
          ? " AND a.assigned_center_id = ?"
          : " AND a.assigned_point_id = ?";
    const memberUnitFilter =
      targetUnit.type === "national"
        ? ""
        : targetUnit.type === "center"
          ? " AND m.local_center_id = ?"
          : " AND m.local_point_id = ?";
    const consentFilter = channel === "inapp" ? "" : " AND json_extract(mp.channels_json, ?) = 1";
    const normalizedLanguageSql = `CASE lower(trim(COALESCE(p.preferred_language, '')))
      WHEN 'shqip' THEN 'sq' WHEN 'srpski' THEN 'sr' WHEN 'english' THEN 'en'
      ELSE lower(trim(COALESCE(p.preferred_language, ''))) END`;
    const recipientBindings: Array<string> = [language];
    if (channel !== "inapp") recipientBindings.push(`$.${channel}`);
    if (targetUnit.type !== "national") recipientBindings.push(targetUnitId);
    recipientBindings.push(language);
    if (channel !== "inapp") recipientBindings.push(`$.${channel}`);
    if (targetUnit.type !== "national") recipientBindings.push(targetUnitId);
    const audience = await db
      .prepare(
        `SELECT user_id FROM (
      SELECT p.auth_user_id AS user_id FROM demo_application_profiles p
      JOIN demo_membership_applications a ON a.id = p.application_id
      LEFT JOIN demo_member_preferences mp ON mp.user_id = p.auth_user_id
      WHERE a.status = 'approved' AND ${normalizedLanguageSql} = ?${consentFilter}${applicationUnitFilter}
      UNION
      SELECT l.user_id AS user_id FROM demo_member_account_links l
      JOIN demo_members m ON m.id = l.member_id
      LEFT JOIN demo_application_profiles p ON p.auth_user_id = l.user_id
      LEFT JOIN demo_member_preferences mp ON mp.user_id = l.user_id
      WHERE l.status = 'active' AND m.status = 'active'
        AND COALESCE(NULLIF(${normalizedLanguageSql}, ''), 'sq') = ?${consentFilter}${memberUnitFilter}
    ) recipients LIMIT 5000`,
      )
      .bind(...recipientBindings)
      .all<{ user_id: string }>();
    const recipientIds = audience.results.map((row) => row.user_id);
    const recipientCount = recipientIds.length;
    const delivered = channel === "inapp";
    const campaignWait = await reserveAttempt(`data-api:campaign:${userId}`, 20, 60 * 60 * 1000);
    if (campaignWait !== null)
      return overBudget(
        (wait) => `Janë dërguar shumë njoftime brenda një ore nga kjo llogari. Provo përsëri ${wait}.`,
        campaignWait,
      );
    await db.batch([
      db
        .prepare(
          "INSERT INTO demo_campaign_tests (id, channel, language, title, body, target_unit_id, recipient_count, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          id,
          channel,
          language,
          title,
          messageBody,
          targetUnitId,
          recipientCount,
          delivered ? "portal_delivered" : "test_created",
          now,
        ),
      ...(delivered
        ? recipientIds.map((recipientId) =>
            db
              .prepare(
                `INSERT INTO demo_notifications
        (id, user_id, notification_type, title, body, target_unit_id, created_at, read_at)
        VALUES (?, ?, 'Njoftim organizativ', ?, ?, ?, ?, NULL)`,
              )
              .bind(safeId("notification"), recipientId, title, messageBody, targetUnitId, now),
          )
        : []),
    ]);
    await recordAudit(delivered ? "campaign.portal_delivered" : "campaign.test_created", "campaign", id, {
      channel,
      language,
      targetUnitId,
      recipientCount,
      role: adminRole,
      deliveryPerformed: delivered,
    });
    return NextResponse.json(
      {
        ok: true,
        demo: true,
        id,
        status: delivered ? "portal_delivered" : "test_created",
        recipientCount,
        deliveryPerformed: delivered,
      },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "assign_suggestion") {
    const suggestionId = textInput(body.suggestionId);
    if (!isRecordId(suggestionId))
      return fail(422, "Zgjidh idenë që do të caktohet.", { field: "suggestionId" });
    const scopeSql = scopedCenters.length
      ? ` AND local_center_id IN (${scopedCenters.map(() => "?").join(",")})`
      : "";
    // Only an idea that is still waiting moves to "assigned"; one that was
    // answered keeps its answer.
    const result = await db
      .prepare(
        `UPDATE demo_suggestions SET status = 'assigned', updated_at = ? WHERE id = ? AND status IN ('submitted', 'in_review')${scopeSql}`,
      )
      .bind(now, suggestionId, ...scopedCenters)
      .run();
    if (!result.meta.changes) {
      const existing = await db
        .prepare(`SELECT status FROM demo_suggestions WHERE id = ?${scopeSql}`)
        .bind(suggestionId, ...scopedCenters)
        .first<{ status: string }>();
      if (!existing) return fail(404, "Ideja nuk u gjet.");
      if (existing.status === "assigned")
        return NextResponse.json(
          { ok: true, demo: true, id: suggestionId, status: "assigned", existing: true },
          { headers: responseHeaders },
        );
      return fail(409, "Kjo ide është mbyllur me përgjigje dhe nuk caktohet më.", {
        code: "invalid_transition",
      });
    }
    await recordAudit("suggestion.assigned", "suggestion", suggestionId, {
      role: adminRole,
      scope: scopedCenters,
    });
    return NextResponse.json(
      { ok: true, demo: true, id: suggestionId, status: "assigned" },
      { headers: responseHeaders },
    );
  }

  if (body.action === "respond_suggestion") {
    const suggestionId = textInput(body.suggestionId);
    if (!isRecordId(suggestionId))
      return fail(422, "Zgjidh idenë që do të trajtohet.", { field: "suggestionId" });
    const outcome = body.outcome === "answered" || body.outcome === "closed" ? body.outcome : null;
    if (!outcome) return fail(422, "Zgjidh nëse ideja merr përgjigje apo mbyllet.", { field: "outcome" });
    const message = textInput(body.reason);
    if (message === null || message.length < 10 || message.length > 1000)
      return fail(422, "Shkruaj përgjigjen me 10 deri në 1000 shenja; anëtari e lexon.", { field: "reason" });
    const scopeSql = scopedCenters.length
      ? ` AND local_center_id IN (${scopedCenters.map(() => "?").join(",")})`
      : "";
    const idea = await db
      .prepare(`SELECT title, status, response_text FROM demo_suggestions WHERE id = ?${scopeSql}`)
      .bind(suggestionId, ...scopedCenters)
      .first<{ title: string; status: string; response_text: string | null }>();
    if (!idea) return fail(404, "Ideja nuk u gjet.");
    // The same reply sent twice is one reply; an idea that already has its answer keeps it.
    if (idea.status === outcome && idea.response_text === message)
      return NextResponse.json(
        { ok: true, demo: true, id: suggestionId, status: outcome, existing: true },
        { headers: responseHeaders },
      );
    if (!["submitted", "in_review", "assigned"].includes(idea.status))
      return fail(409, "Kjo ide ka marrë tashmë përgjigje ose është mbyllur.", {
        code: "invalid_transition",
      });
    // The member is reached through the idea itself: the console never learns who wrote it.
    const unchanged = "EXISTS (SELECT 1 FROM demo_suggestions WHERE id = ? AND status = ?)";
    const [, , responded] = await db.batch([
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, ?, 'suggestion', ?, ?, ? WHERE ${unchanged}`,
        )
        .bind(
          safeId("audit"),
          userId,
          `suggestion.${outcome}`,
          suggestionId,
          JSON.stringify({ fromStatus: idea.status, reason: message, role: adminRole, scope: scopedCenters }),
          now,
          suggestionId,
          idea.status,
        ),
      db
        .prepare(
          `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, target_type, target_id, created_at, read_at)
        SELECT ?, user_id, 'Ide', ?, ?, 'idea', ?, ?, NULL FROM demo_suggestions WHERE id = ? AND status = ?`,
        )
        .bind(
          safeId("notification"),
          outcome === "answered"
            ? `Ideja jote mori përgjigje: ${idea.title}`
            : `Ideja jote u mbyll: ${idea.title}`,
          message,
          suggestionId,
          now,
          suggestionId,
          idea.status,
        ),
      db
        .prepare(
          "UPDATE demo_suggestions SET status = ?, response_text = ?, responded_at = ?, updated_at = ? WHERE id = ? AND status = ?",
        )
        .bind(outcome, message, now, now, suggestionId, idea.status),
    ]);
    if (!responded.meta.changes)
      return fail(409, "Ideja u ndryshua ndërkohë. Rifresko listën dhe kontrollo gjendjen e saj.", {
        code: "suggestion_changed",
      });
    return NextResponse.json(
      { ok: true, demo: true, id: suggestionId, status: outcome },
      { headers: responseHeaders },
    );
  }

  if (body.action === "create_population_plan") {
    // Capacity planning covers the whole country, like a national poll.
    if (scopedCenters.length)
      return fail(
        403,
        "Planet e kapacitetit kombëtar i krijon vetëm një rol kombëtar. Ky rol është i kufizuar te qendra.",
        { code: "national_role_required" },
      );
    const configuration = await db
      .prepare("SELECT target_population FROM demo_capacity_configuration WHERE id = 'capacity-national'")
      .first<{ target_population: number }>();
    const maximum = configuration?.target_population ?? 400000;
    // Numbers arrive as JSON numbers and the name as text; nothing is coerced.
    const targetRows = body.targetRows ?? maximum;
    const batchSize = body.batchSize ?? 5000;
    if (
      typeof targetRows !== "number" ||
      !Number.isInteger(targetRows) ||
      targetRows < 1000 ||
      targetRows > maximum
    )
      return fail(
        422,
        `Plani duhet të ketë ndërmjet 1.000 dhe ${formatNumber(maximum)} rreshta, si numër i plotë.`,
        {
          field: "targetRows",
        },
      );
    if (!oneOf(POPULATION_BATCH_SIZES, batchSize))
      return fail(422, "Madhësia e pakos duhet të jetë 500, 1.000, 2.500 ose 5.000.", { field: "batchSize" });
    const labelInput = textInput(body.sourceLabel);
    if (labelInput === null) return fail(422, "Emri i planit duhet të jetë tekst.", { field: "sourceLabel" });
    if (labelInput.length > SOURCE_LABEL_MAX_LENGTH)
      return fail(422, `Emri i planit mund të ketë më së shumti ${SOURCE_LABEL_MAX_LENGTH} shenja.`, {
        field: "sourceLabel",
      });
    const id = safeId("data-plan");
    const sourceLabel = labelInput || "Plan sintetik i kapacitetit";
    await db
      .prepare(
        `INSERT INTO demo_data_operations
      (id, operation_type, status, source_label, target_rows, batch_size, processed_rows, failed_rows, dry_run, requested_by_role, created_at, updated_at)
      VALUES (?, 'population_import', 'planned', ?, ?, ?, 0, 0, 1, ?, ?, ?)`,
      )
      .bind(id, sourceLabel, targetRows, batchSize, String(adminRole), now, now)
      .run();
    await recordAudit("population.plan_created", "data_operation", id, {
      targetRows,
      batchSize,
      dryRun: true,
      dataImported: false,
      role: adminRole,
      scope: scopedCenters,
    });
    return NextResponse.json(
      {
        ok: true,
        demo: true,
        id,
        status: "planned",
        targetRows,
        batchSize,
        dryRun: true,
        dataImported: false,
      },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "update_privacy_request") {
    const requestId = textInput(body.requestId),
      status = String(body.status ?? "");
    if (!isRecordId(requestId) || !Object.hasOwn(PRIVACY_STATUS_WORDS, status))
      return fail(422, "Zgjidh kërkesën dhe një status të vlefshëm privatësie.", {
        field: isRecordId(requestId) ? "status" : "requestId",
      });
    if (body.message !== undefined && body.message !== null && typeof body.message !== "string")
      return fail(422, "Mesazhi për anëtarin duhet të jetë tekst.", { field: "message" });
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const current = await db
      .prepare("SELECT status, user_id, reference_number FROM demo_privacy_requests WHERE id = ?")
      .bind(requestId)
      .first<{ status: string; user_id: string; reference_number: string }>();
    if (!current) return fail(404, "Kërkesa nuk u gjet.");
    const outOfReach = await privacyRequestRefusal(current.user_id);
    if (outOfReach) return outOfReach;
    if (current.status === status)
      return NextResponse.json(
        { ok: true, demo: true, id: requestId, status, existing: true },
        { headers: responseHeaders },
      );
    if (!(PRIVACY_TRANSITIONS[current.status] ?? []).includes(status))
      return fail(
        409,
        current.status === "completed"
          ? "Kjo kërkesë është e përfunduar dhe nuk ndryshohet më. Për një çështje të re, anëtari hap një kërkesë të re."
          : `Një kërkesë ${PRIVACY_STATUS_WORDS[current.status] ?? "në këtë gjendje"} nuk mund të kalojë në «${PRIVACY_STATUS_WORDS[status]}».`,
        { code: "invalid_transition" },
      );
    const messageProblem = privacyMessageError(status, message);
    if (messageProblem) return fail(422, messageProblem, { field: "message" });
    const notice = privacyStatusNotice(current.reference_number, status);
    // The change, its log entry, the note in the request's history and the
    // member's notification are written together, and only from the status
    // that was read. Every entry comes before the change and carries the same
    // condition: inside one transaction they all see the request as it was,
    // so a request that changes nothing writes nothing, even when another one
    // made the same change in the same millisecond.
    const unchanged = "EXISTS (SELECT 1 FROM demo_privacy_requests WHERE id = ? AND status = ?)";
    const [, , , changed] = await db.batch([
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'privacy.request_updated', 'privacy_request', ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM demo_privacy_requests WHERE id = ? AND status = ?)`,
        )
        .bind(
          safeId("audit"),
          userId,
          requestId,
          JSON.stringify({
            fromStatus: current.status,
            status,
            role: adminRole,
            reference: current.reference_number,
            memberNotified: true,
            messageLength: message.length,
          }),
          now,
          requestId,
          current.status,
        ),
      db
        .prepare(
          `INSERT INTO demo_privacy_request_notes (id, request_id, author_user_id, kind, from_status, to_status, body, created_at)
        SELECT ?, ?, ?, 'status', ?, ?, ?, ? WHERE ${unchanged}`,
        )
        .bind(
          safeId("privacy-note"),
          requestId,
          userId,
          current.status,
          status,
          message,
          now,
          requestId,
          current.status,
        ),
      db
        .prepare(
          `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, target_type, target_id, created_at, read_at)
        SELECT ?, ?, 'Privatësi', ?, ?, 'privacy_request', ?, ?, NULL WHERE ${unchanged}`,
        )
        .bind(
          safeId("notification"),
          current.user_id,
          notice.title,
          message || notice.body,
          requestId,
          now,
          requestId,
          current.status,
        ),
      db
        .prepare("UPDATE demo_privacy_requests SET status = ?, updated_at = ? WHERE id = ? AND status = ?")
        .bind(status, now, requestId, current.status),
    ]);
    if (!changed.meta.changes)
      return fail(409, "Kërkesa u ndryshua nga një përdorues tjetër. Rifresko të dhënat.", {
        code: "conflict",
      });
    return NextResponse.json(
      { ok: true, demo: true, id: requestId, status, memberNotified: true },
      { headers: responseHeaders },
    );
  }

  // The privacy team writes to the member (who is notified) or leaves a note for the team. Either way the
  // request's history keeps the text; the audit keeps that it happened, never the words.
  if (body.action === "answer_privacy_request") {
    const requestId = textInput(body.requestId);
    if (!isRecordId(requestId)) return fail(422, "Zgjidh kërkesën.", { field: "requestId" });
    if (body.body !== undefined && typeof body.body !== "string")
      return fail(422, "Teksti duhet të jetë tekst.", { field: "body" });
    const text = typeof body.body === "string" ? body.body.trim() : "";
    const problem = privacyNoteError(body.kind, text);
    if (problem)
      return fail(422, problem, { field: body.kind === "answer" || body.kind === "note" ? "body" : "kind" });
    const kind = body.kind as "answer" | "note";
    const request = await db
      .prepare("SELECT status, user_id, reference_number FROM demo_privacy_requests WHERE id = ?")
      .bind(requestId)
      .first<{ status: string; user_id: string; reference_number: string }>();
    if (!request) return fail(404, "Kërkesa nuk u gjet.");
    const outOfReach = await privacyRequestRefusal(request.user_id);
    if (outOfReach) return outOfReach;
    if (kind === "answer" && request.status === "completed")
      return fail(
        409,
        "Kjo kërkesë është e përfunduar. Përgjigjja përfundimtare iu dërgua anëtarit kur u mbyll.",
        {
          code: "request_closed",
        },
      );
    // A second press of the same button sends nothing new.
    const repeated = await db
      .prepare(
        "SELECT id FROM demo_privacy_request_notes WHERE request_id = ? AND kind = ? AND body = ? AND author_user_id = ? AND created_at > ? LIMIT 1",
      )
      .bind(requestId, kind, text, userId, now - 10 * 60 * 1000)
      .first<{ id: string }>();
    if (repeated)
      return NextResponse.json(
        { ok: true, demo: true, id: repeated.id, kind, existing: true },
        { headers: responseHeaders },
      );
    const noteId = safeId("privacy-note");
    const statements = [
      db
        .prepare(
          `INSERT INTO demo_privacy_request_notes (id, request_id, author_user_id, kind, from_status, to_status, body, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(noteId, requestId, userId, kind, request.status, request.status, text, now),
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        VALUES (?, ?, ?, 'privacy_request', ?, ?, ?)`,
        )
        .bind(
          safeId("audit"),
          userId,
          kind === "answer" ? "privacy.request_answered" : "privacy.request_noted",
          requestId,
          JSON.stringify({ reference: request.reference_number, kind, length: text.length, role: adminRole }),
          now,
        ),
    ];
    if (kind === "answer")
      statements.push(
        db
          .prepare(
            `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, target_type, target_id, created_at, read_at)
          VALUES (?, ?, 'Privatësi', ?, ?, 'privacy_request', ?, ?, NULL)`,
          )
          .bind(
            safeId("notification"),
            request.user_id,
            `Përgjigje për kërkesën ${request.reference_number}`,
            text,
            requestId,
            now,
          ),
      );
    await db.batch(statements);
    return NextResponse.json(
      { ok: true, demo: true, id: noteId, kind, memberNotified: kind === "answer" },
      { status: 201, headers: responseHeaders },
    );
  }

  // After verifying a correction request, the privacy team changes the field in the member's profile. The audit
  // names the field, never the old or the new value.
  if (body.action === "correct_privacy_profile") {
    const requestId = textInput(body.requestId),
      field = String(body.field ?? "");
    if (!isRecordId(requestId)) return fail(422, "Zgjidh kërkesën.", { field: "requestId" });
    if (!Object.hasOwn(CORRECTABLE_FIELDS, field))
      return fail(422, "Zgjidh fushën që po korrigjon: telefoni, emri, mbiemri ose adresa.", {
        field: "field",
      });
    if (typeof body.value !== "string") return fail(422, "Shkruaj vlerën e re.", { field: "value" });
    const value = body.value.trim().replace(/\s+/g, " ");
    const valueProblem =
      field === "phone"
        ? value
          ? phoneError(value)
          : "Shkruaj numrin e ri të telefonit."
        : field === "address"
          ? value.length < 3
            ? "Shkruaj adresën me së paku 3 shenja."
            : value.length > ADDRESS_MAX_LENGTH
              ? `Adresa mund të ketë më së shumti ${ADDRESS_MAX_LENGTH} shenja.`
              : null
          : personNameError(value, field === "first_name" ? "Emri" : "Mbiemri");
    if (valueProblem) return fail(422, valueProblem, { field: "value" });
    const request = await db
      .prepare(
        `SELECT r.status, r.request_type, r.user_id, r.reference_number, p.application_id,
          (SELECT l.member_id FROM demo_member_account_links l WHERE l.user_id = r.user_id AND l.status = 'active' LIMIT 1) AS linked_member
        FROM demo_privacy_requests r LEFT JOIN demo_application_profiles p ON p.auth_user_id = r.user_id
        WHERE r.id = ?`,
      )
      .bind(requestId)
      .first<{
        status: string;
        request_type: string;
        user_id: string;
        reference_number: string;
        application_id: string | null;
        linked_member: string | null;
      }>();
    if (!request) return fail(404, "Kërkesa nuk u gjet.");
    const outOfReach = await privacyRequestRefusal(request.user_id);
    if (outOfReach) return outOfReach;
    if (request.request_type !== "correction")
      return fail(409, "Të dhënat korrigjohen vetëm nga një kërkesë për korrigjim.", {
        code: "wrong_request_type",
      });
    if (request.status !== "in_progress")
      return fail(
        409,
        request.status === "open"
          ? "Merre kërkesën në trajtim para se të korrigjosh të dhënat."
          : "Kjo kërkesë nuk është në trajtim, prandaj të dhënat nuk korrigjohen prej saj.",
        { code: "request_not_in_progress" },
      );
    const nameField = field === "first_name" || field === "last_name";
    if (!request.application_id && !(nameField && request.linked_member))
      return fail(
        409,
        nameField
          ? "Kjo llogari nuk ka profil aplikimi as anëtarësi të lidhur, prandaj nuk ka emër për të korrigjuar."
          : "Kjo llogari nuk ka profil aplikimi, prandaj kjo fushë nuk ruhet askund për t'u korrigjuar.",
        { code: "no_profile" },
      );
    const label = CORRECTABLE_FIELDS[field];
    const inWork = "EXISTS (SELECT 1 FROM demo_privacy_requests WHERE id = ? AND status = 'in_progress')";
    const statements = [
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        SELECT ?, ?, 'privacy.profile_corrected', 'privacy_request', ?, ?, ? WHERE ${inWork}`,
        )
        .bind(
          safeId("audit"),
          userId,
          requestId,
          JSON.stringify({ reference: request.reference_number, field, role: adminRole }),
          now,
          requestId,
        ),
      db
        .prepare(
          `INSERT INTO demo_privacy_request_notes (id, request_id, author_user_id, kind, from_status, to_status, body, created_at)
        SELECT ?, ?, ?, 'correction', 'in_progress', 'in_progress', ?, ? WHERE ${inWork}`,
        )
        .bind(safeId("privacy-note"), requestId, userId, `${label} u korrigjua në profil.`, now, requestId),
      db
        .prepare(
          `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, target_type, target_id, created_at, read_at)
        SELECT ?, ?, 'Privatësi', ?, ?, 'privacy_request', ?, ?, NULL WHERE ${inWork}`,
        )
        .bind(
          safeId("notification"),
          request.user_id,
          `Të dhënat u korrigjuan: ${label.toLowerCase()}`,
          `Pas kërkesës ${request.reference_number}, fusha «${label}» në profilin tënd u korrigjua nga ekipi i privatësisë.`,
          requestId,
          now,
          requestId,
        ),
    ];
    if (request.application_id)
      statements.push(
        db
          .prepare(
            `UPDATE demo_application_profiles SET ${field} = ?, updated_at = ? WHERE application_id = ? AND ${inWork}`,
          )
          .bind(value, now, request.application_id, requestId),
      );
    if (nameField)
      statements.push(
        db
          .prepare(
            `UPDATE demo_members SET ${field} = ?, updated_at = ? WHERE (application_id = ? OR id = ?) AND ${inWork}`,
          )
          .bind(value, now, request.application_id ?? "", request.linked_member ?? "", requestId),
      );
    const results = await db.batch(statements);
    if (!results[0].meta.changes)
      return fail(409, "Kërkesa u ndryshua nga një përdorues tjetër. Rifresko të dhënat.", {
        code: "conflict",
      });
    return NextResponse.json(
      { ok: true, demo: true, id: requestId, field, memberNotified: true },
      { headers: responseHeaders },
    );
  }

  // A copy of what is stored for the person who asked, for the privacy team to check and hand over. The audit
  // keeps its fingerprint and what it contains, not its content.
  if (body.action === "export_privacy_subject") {
    const requestId = textInput(body.requestId);
    if (!isRecordId(requestId)) return fail(422, "Zgjidh kërkesën.", { field: "requestId" });
    const request = await db
      .prepare(
        "SELECT status, request_type, user_id, reference_number, created_at FROM demo_privacy_requests WHERE id = ?",
      )
      .bind(requestId)
      .first<{
        status: string;
        request_type: string;
        user_id: string;
        reference_number: string;
        created_at: number;
      }>();
    if (!request) return fail(404, "Kërkesa nuk u gjet.");
    const outOfReach = await privacyRequestRefusal(request.user_id);
    if (outOfReach) return outOfReach;
    if (request.request_type !== "export")
      return fail(409, "Kopja e të dhënave përgatitet vetëm për një kërkesë eksporti.", {
        code: "wrong_request_type",
      });
    if (request.status !== "in_progress")
      return fail(
        409,
        request.status === "open"
          ? "Merre kërkesën në trajtim para se të përgatitësh kopjen."
          : "Kjo kërkesë nuk është në trajtim, prandaj kopja nuk përgatitet prej saj.",
        { code: "request_not_in_progress" },
      );
    const subject = request.user_id;
    const [
      profile,
      history,
      membership,
      preferences,
      contributions,
      rsvps,
      suggestions,
      notifications,
      requests,
    ] = await db.batch<Record<string, unknown>>([
      db
        .prepare(
          `SELECT a.reference_number, a.status, a.assigned_center_id, a.assigned_point_id, a.submitted_at,
            p.first_name, p.last_name, p.birth_date, p.municipality, p.address, p.country, p.phone, p.preferred_language,
            p.personal_number_masked
            FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id = p.application_id
            WHERE p.auth_user_id = ?`,
        )
        .bind(subject),
      db
        .prepare(
          `SELECT h.from_status, h.to_status, h.public_reason, h.created_at FROM demo_application_status_history h
            JOIN demo_application_profiles p ON p.application_id = h.application_id WHERE p.auth_user_id = ? ORDER BY h.created_at`,
        )
        .bind(subject),
      db
        .prepare(
          `SELECT m.membership_number, m.first_name, m.last_name, m.local_center_id, m.local_point_id, m.status, m.joined_at
            FROM demo_members m WHERE m.application_id IN (SELECT application_id FROM demo_application_profiles WHERE auth_user_id = ?)
              OR m.id IN (SELECT member_id FROM demo_member_account_links WHERE user_id = ?)`,
        )
        .bind(subject, subject),
      db
        .prepare("SELECT channels_json, updated_at FROM demo_member_preferences WHERE user_id = ?")
        .bind(subject),
      db
        .prepare(
          "SELECT transaction_reference, amount_cents, payment_type, status, created_at FROM demo_contributions WHERE user_id = ? ORDER BY created_at",
        )
        .bind(subject),
      db
        .prepare(
          `SELECT e.title, e.event_date, r.status, r.updated_at FROM demo_rsvps r LEFT JOIN demo_admin_events e ON e.id = r.event_id
            WHERE r.user_id = ? ORDER BY r.updated_at`,
        )
        .bind(subject),
      db
        .prepare(
          "SELECT category, title, status, response_text, responded_at, created_at FROM demo_suggestions WHERE user_id = ? ORDER BY created_at",
        )
        .bind(subject),
      db
        .prepare(
          "SELECT notification_type, title, body, created_at, read_at FROM demo_notifications WHERE user_id = ? ORDER BY created_at",
        )
        .bind(subject),
      db
        .prepare(
          "SELECT reference_number, request_type, status, created_at, updated_at FROM demo_privacy_requests WHERE user_id = ? ORDER BY created_at",
        )
        .bind(subject),
    ]);
    const copy = {
      shenim: "Kopje e të dhënave fiktive të testimit, e përgatitur nga ekipi i privatësisë.",
      kerkesa: request.reference_number,
      pergatitur: new Date(now).toISOString(),
      profili: profile.results[0] ?? null,
      ecuriaEAplikimit: history.results,
      anetaresia: membership.results,
      preferencat: preferences.results[0] ?? null,
      kontributet: contributions.results,
      regjistrimetNeNgjarje: rsvps.results,
      idete: suggestions.results,
      njoftimet: notifications.results,
      kerkesatEPrivatesise: requests.results,
    };
    const content = JSON.stringify(copy, null, 2);
    const sha256 = await sha256Hex(content);
    const filename = `kopja-e-te-dhenave-${request.reference_number.toLowerCase()}-${new Date(now).toISOString().slice(0, 10)}.json`;
    const sections = {
      profile: profile.results.length,
      history: history.results.length,
      membership: membership.results.length,
      contributions: contributions.results.length,
      rsvps: rsvps.results.length,
      suggestions: suggestions.results.length,
      notifications: notifications.results.length,
      requests: requests.results.length,
    };
    await db.batch([
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        VALUES (?, ?, 'privacy.subject_exported', 'privacy_request', ?, ?, ?)`,
        )
        .bind(
          safeId("audit"),
          userId,
          requestId,
          JSON.stringify({
            reference: request.reference_number,
            filename,
            sha256,
            sections,
            role: adminRole,
          }),
          now,
        ),
      db
        .prepare(
          `INSERT INTO demo_privacy_request_notes (id, request_id, author_user_id, kind, from_status, to_status, body, created_at)
        VALUES (?, ?, ?, 'export', 'in_progress', 'in_progress', ?, ?)`,
        )
        .bind(safeId("privacy-note"), requestId, userId, `Kopja u përgatit: ${filename}`, now),
    ]);
    return NextResponse.json(
      { ok: true, demo: true, filename, sha256, content, sections },
      { headers: responseHeaders },
    );
  }

  if (body.action === "generate_export") {
    const exportType = String(body.exportType ?? "");
    if (!["accounting", "legal", "settlements"].includes(exportType))
      return NextResponse.json(
        { error: "Zgjidh një nga eksportet: kontabiliteti, përmbledhja mujore ose pajtimi ditor." },
        { status: 422, headers: responseHeaders },
      );
    const period = financePeriod(body.period);
    if (period === "invalid")
      return fail(422, "Zgjidh një muaj nga lista ose të gjitha periudhat.", { field: "period" });
    // A finance role limited to Centers exports the contributions of those Centers only, for the chosen month.
    const exportScope = contributionScopeSql(scopedCenters);
    const exportClauses = [
      ...(period ? ["created_at >= ?", "created_at < ?"] : []),
      ...(exportScope.sql ? [exportScope.sql] : []),
    ];
    const exportWhere = exportClauses.length ? ` WHERE ${exportClauses.join(" AND ")}` : "";
    const exportBindings = [...(period ? [period.from, period.to] : []), ...exportScope.bindings];
    const summary = await db
      .prepare(`SELECT COUNT(*) AS record_count FROM demo_contributions${exportWhere}`)
      .bind(...exportBindings)
      .first<{ record_count: number }>();
    const recordCount = Number(summary?.record_count ?? 0);
    if (recordCount > 10000)
      return NextResponse.json(
        {
          error:
            "Eksporti kalon 10.000 rreshta dhe kërkon gjeneruesin asinkron të prodhimit; asnjë skedar i pjesshëm nuk u krijua.",
        },
        { status: 503, headers: responseHeaders },
      );
    const rows = await db
      .prepare(
        `SELECT transaction_reference, amount_cents, payment_type, status, created_at FROM demo_contributions${exportWhere} ORDER BY created_at DESC`,
      )
      .bind(...exportBindings)
      .all<ContributionLine>();
    // Each file answers its own question: every contribution for accounting, totals by month and type for
    // reporting, and totals by day to compare with the bank. Albanian headings; amounts keep a decimal point and
    // the accounting file keeps ISO 8601 times in UTC, so spreadsheets and accounting tools read them without guessing.
    const csv =
      exportType === "legal"
        ? monthlyCsv(rows.results)
        : exportType === "settlements"
          ? dailyCsv(rows.results)
          : accountingCsv(rows.results);
    const exportId = safeId("export");
    const fileStems: Record<string, string> = {
      accounting: "kontabiliteti",
      legal: "permbledhja-mujore",
      settlements: "pajtimi-ditor",
    };
    const fileStem = fileStems[exportType];
    // The name says what the file is, which period it covers and when it was made.
    const filename = `${fileStem}-qa-${period ? period.month : "e-plote"}-${kosovoDay(now)}-${exportId.slice(-8)}.csv`;
    const sha256 = await sha256Hex("\uFEFF" + csv);
    await recordAudit("finance.export_generated", "export", exportId, {
      exportType,
      filename,
      sha256,
      period: period ? period.month : "all",
      rowCount: rows.results.length,
      complete: rows.results.length === recordCount,
      role: adminRole,
      scope: scopedCenters.length ? scopedCenters : "national",
    });
    return NextResponse.json(
      {
        ok: true,
        demo: true,
        exportId,
        filename,
        sha256,
        content: csv,
        period: period ? period.month : "all",
        rowCount: rows.results.length,
        complete: rows.results.length === recordCount,
      },
      { headers: responseHeaders },
    );
  }

  return NextResponse.json({ error: "Veprim i panjohur." }, { status: 400, headers: responseHeaders });
}
