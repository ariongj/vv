import { localizedContent } from "@/lib/content-language";
import { NextResponse } from "next/server";
import { birthDateError } from "@/lib/birth-date";
import { audit, ensureDemoTables, reference, safeId } from "@/lib/demo-db";
import { AdminRole, getAdminAccess, getChatGPTUser, isAdminUser } from "@/app/chatgpt-auth";
import { centerForMunicipality, DEMO_ORGANIZATION_UNITS, organizationUnit } from "@/lib/organization";

type DemoAction = { action: string; adminRole?: AdminRole; actorRole?: AdminRole; [key: string]: unknown };

const responseHeaders = { "Cache-Control": "no-store", "X-Demo-Mode": "true" };
const adminPermissions: Record<string, AdminRole[]> = {
  review_application: ["coordinator"],
  review_activation: ["coordinator"],
  create_poll: ["coordinator"],
  release_poll_results: ["auditor"],
  create_content_draft: ["coordinator"],
  create_content_version: ["coordinator"],
  publish_content: ["coordinator"],
  create_event: ["coordinator"],
  publish_event: ["coordinator"],
  test_campaign: ["coordinator"],
  assign_suggestion: ["coordinator"],
  create_population_plan: ["coordinator"],
  update_privacy_request: ["privacy"],
  generate_export: ["finance"],
};

function denied(action: string, role: AdminRole | undefined, assignedRoles: AdminRole[]) {
  const allowed = adminPermissions[action];
  if (!allowed) return null;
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

function centerScope(role: AdminRole, centerIds: string[]) {
  if (role !== "coordinator" || centerIds.includes("*")) return [];
  return centerIds;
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

const REQUIRED_CONSENTS = {
  demo_terms: "Pranoj kushtet e mjedisit QA dhe e kuptoj se nuk krijohet anëtarësi zyrtare.",
  fictional_data_declaration: "Deklaroj se të dhënat e futura janë fiktive dhe përdoren vetëm për QA.",
  political_data_demo: "Jap pëlqim të qartë për simulimin e përpunimit të të dhënave politike.",
  demo_code_of_conduct: "Pranoj kodin e sjelljes dhe shqyrtimin njerëzor në mjedisin QA.",
} as const;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const scope = url.searchParams.get("scope") ?? "member";
  const db = await ensureDemoTables();

  if (scope === "public") {
    const [content, events] = await Promise.all([
      db
        .prepare(
          `SELECT v.content_id AS id, v.title, v.language, v.surface, v.body, v.version, v.created_at AS updated_at
        FROM demo_content_versions v JOIN (
          SELECT content_id, MAX(version) AS version FROM demo_content_versions WHERE status = 'published' GROUP BY content_id
        ) latest ON latest.content_id = v.content_id AND latest.version = v.version
        WHERE v.surface = 'public' AND v.target_unit_id = 'national' ORDER BY v.created_at DESC LIMIT 100`,
        )
        .all(),
      db
        .prepare(
          "SELECT id, title, description, location, event_date, capacity, target_unit_id FROM demo_admin_events WHERE status = 'published' AND visibility = 'public' AND target_unit_id = 'national' AND event_date >= ? ORDER BY event_date LIMIT 20",
        )
        .bind(Date.now())
        .all(),
    ]);
    const localized = localizedContent(content.results, url.searchParams.get("language"));
    return NextResponse.json(
      { demo: true, content: localized.items, contentLanguage: localized.language, events: events.results },
      { headers: responseHeaders },
    );
  }

  const user = await getChatGPTUser();
  if (!user)
    return NextResponse.json({ error: "Kyçu për të vazhduar." }, { status: 401, headers: responseHeaders });
  const userId = user.userId;
  const adminAccess = getAdminAccess(user);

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
      where.push("actor_user_id = ?");
      bindings.push(userId);
    }
    const query = (url.searchParams.get("query") || "").trim().slice(0, 80);
    if (query) {
      where.push(
        "(instr(lower(action), lower(?)) > 0 OR instr(lower(target_type), lower(?)) > 0 OR instr(lower(target_id), lower(?)) > 0)",
      );
      bindings.push(query, query, query);
    }
    const cursor = paginationCursor(url.searchParams.get("cursor"));
    if (cursor) {
      where.push("(created_at < ? OR (created_at = ? AND id < ?))");
      bindings.push(cursor.timestamp, cursor.timestamp, cursor.id);
    }
    const rows = await db
      .prepare(
        `SELECT id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at FROM demo_audit_logs ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC, id DESC LIMIT 51`,
      )
      .bind(...bindings)
      .all<{ id: string; created_at: number }>();
    const entries = rows.results.slice(0, 50),
      last = entries.at(-1);
    return NextResponse.json(
      {
        entries,
        nextCursor: rows.results.length > 50 && last ? `${last.created_at}:${last.id}` : null,
        scope: role === "auditor" ? "all" : "own",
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
      const votingCenters = centerScope(role, adminAccess.centerIds);
      const pollScopeSql = votingCenters.length
        ? ` AND json_extract(p.audience_rule_json, '$.centerId') IN (${votingCenters.map(() => "?").join(",")})`
        : "";
      const resultRule =
        role === "auditor"
          ? "p.closes_at <= ?"
          : "((p.result_visibility = 'after_close' AND p.closes_at <= ?) OR (p.result_visibility = 'after_audit' AND p.results_released_at IS NOT NULL))";
      const [polls, pollOptions, pollVotes] = await Promise.all([
        db
          .prepare(
            `SELECT p.id, p.title, p.description, p.audience_rule_json, p.ballot_type, p.result_visibility,
          CASE WHEN p.status = 'open' AND p.closes_at <= ? THEN 'closed' ELSE p.status END AS status,
          p.opens_at, p.closes_at, p.results_released_at, p.created_at,
          CASE WHEN p.creator_user_id = ? THEN 1 ELSE 0 END AS created_by_current_user
          FROM demo_polls p WHERE 1 = 1${pollScopeSql} ORDER BY p.created_at DESC LIMIT 100`,
          )
          .bind(Date.now(), userId, ...votingCenters)
          .all(),
        db
          .prepare(
            `SELECT o.id, o.poll_id, o.label, o.position FROM demo_poll_options o
          JOIN demo_polls p ON p.id = o.poll_id WHERE 1 = 1${pollScopeSql} ORDER BY o.poll_id, o.position`,
          )
          .bind(...votingCenters)
          .all(),
        db
          .prepare(
            `SELECT v.poll_id, v.option_id, COUNT(*) AS vote_count
          FROM demo_poll_votes v JOIN demo_polls p ON p.id = v.poll_id
          WHERE ${resultRule}${pollScopeSql}
          GROUP BY v.poll_id, v.option_id`,
          )
          .bind(Date.now(), ...votingCenters)
          .all(),
      ]);
      return NextResponse.json(
        { demo: true, polls: polls.results, pollOptions: pollOptions.results, pollVotes: pollVotes.results },
        { headers: responseHeaders },
      );
    }

    const [polls, pollOptions, pollVotes] = await Promise.all([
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
        .bind(Date.now(), Date.now(), userId, userId)
        .all(),
      db
        .prepare(
          `SELECT o.id, o.poll_id, o.label, o.position FROM demo_poll_options o
        JOIN demo_poll_eligibility e ON e.poll_id = o.poll_id AND e.user_id = ?
        ORDER BY o.poll_id, o.position`,
        )
        .bind(userId)
        .all(),
      db
        .prepare(
          `SELECT v.poll_id, v.option_id, COUNT(*) AS vote_count
        FROM demo_poll_votes v JOIN demo_polls p ON p.id = v.poll_id
        JOIN demo_poll_eligibility e ON e.poll_id = p.id AND e.user_id = ?
        WHERE (p.result_visibility = 'after_close' AND p.closes_at <= ?)
           OR (p.result_visibility = 'after_audit' AND p.results_released_at IS NOT NULL)
        GROUP BY v.poll_id, v.option_id`,
        )
        .bind(userId, Date.now())
        .all(),
    ]);
    return NextResponse.json(
      { demo: true, polls: polls.results, pollOptions: pollOptions.results, pollVotes: pollVotes.results },
      { headers: responseHeaders },
    );
  }

  if (scope === "cms") {
    const role = requestedAdminRole(url.searchParams.get("adminRole"));
    const readError = adminReadDenied(role, adminAccess.roles, ["coordinator", "auditor"]);
    if (readError) return readError;
    const scopedCenters = role ? centerScope(role, adminAccess.centerIds) : [];
    const allowedUnits = unitsForScope(scopedCenters);
    const scopeIds =
      role === "coordinator" && scopedCenters.length ? allowedUnits.map((unit) => unit.id) : [];
    if (scopedCenters.length && !scopeIds.length)
      return NextResponse.json(
        { error: "Qendra administrative nuk është e konfiguruar." },
        { status: 403, headers: responseHeaders },
      );
    const contentItems = scopeIds.length
      ? await db
          .prepare(
            `SELECT id, title, language, surface, body, target_unit_id, status, version, updated_at
          FROM demo_content_items WHERE target_unit_id IN (${scopeIds.map(() => "?").join(",")})
          ORDER BY updated_at DESC, title LIMIT 100`,
          )
          .bind(...scopeIds)
          .all()
      : await db
          .prepare(
            "SELECT id, title, language, surface, body, target_unit_id, status, version, updated_at FROM demo_content_items ORDER BY updated_at DESC, title LIMIT 100",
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
    const scopedCenters = centerScope(role, adminAccess.centerIds);
    const canSeeMembership = role === "coordinator" || role === "auditor";
    const canSeeFinance = role === "finance" || role === "auditor";
    const canSeePrivacy = role === "privacy" || role === "auditor";
    const canSeeOperations = role === "coordinator" || role === "auditor";
    const limit = boundedInteger(url.searchParams.get("limit"), 25, 100);
    const memberLimit = boundedInteger(url.searchParams.get("memberLimit"), 25, 100);
    const status = url.searchParams.get("applicationStatus") ?? "all";
    const search = (url.searchParams.get("query") ?? "")
      .trim()
      .replace(/[^a-zA-Z0-9-]/g, "")
      .slice(0, 50)
      .toUpperCase();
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
    if (search) {
      where.push("a.reference_number GLOB ?");
      bindings.push(`${search}*`);
    }
    if (cursor) {
      where.push("(a.submitted_at < ? OR (a.submitted_at = ? AND a.id < ?))");
      bindings.push(cursor.timestamp, cursor.timestamp, cursor.id);
    }
    const applicationQuery = `SELECT a.id, a.reference_number, a.status, a.assigned_center_id, a.assigned_point_id, a.submitted_at,
      p.first_name, p.last_name, p.municipality, p.phone, p.personal_number_masked
      FROM demo_membership_applications a
      LEFT JOIN demo_application_profiles p ON p.application_id = a.id
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY a.submitted_at DESC, a.id DESC LIMIT ?`;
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
      memberWhere.push(
        "(m.membership_number GLOB ? OR m.first_name LIKE ? COLLATE NOCASE OR m.last_name LIKE ? COLLATE NOCASE)",
      );
      memberBindings.push(`${memberSearch.toUpperCase()}*`, `${memberSearch}%`, `${memberSearch}%`);
    }
    if (memberCursor) {
      memberWhere.push("(m.updated_at < ? OR (m.updated_at = ? AND m.id < ?))");
      memberBindings.push(memberCursor.timestamp, memberCursor.timestamp, memberCursor.id);
    }
    const memberQuery = `SELECT m.id, m.application_id, m.membership_number, m.first_name, m.last_name,
      m.local_center_id, m.local_point_id, m.status, m.joined_at, m.updated_at, a.reference_number AS application_reference
      FROM demo_members m LEFT JOIN demo_membership_applications a ON a.id = m.application_id
      ${memberWhere.length ? `WHERE ${memberWhere.join(" AND ")}` : ""}
      ORDER BY m.updated_at DESC, m.id DESC LIMIT ?`;
    const noRows = () => Promise.resolve({ results: [] as Record<string, unknown>[] });
    const centerPlaceholders = scopedCenters.map(() => "?").join(",");
    const applicationCountsQuery = scopedCenters.length
      ? db
          .prepare(
            `SELECT status, COUNT(*) AS record_count FROM demo_membership_applications WHERE assigned_center_id IN (${centerPlaceholders}) GROUP BY status`,
          )
          .bind(...scopedCenters)
          .all()
      : db
          .prepare(
            "SELECT status, COUNT(*) AS record_count FROM demo_membership_applications GROUP BY status",
          )
          .all();
    const suggestionsQuery = scopedCenters.length
      ? db
          .prepare(
            `SELECT id, category, title, body_encrypted AS description, status, private_submission, created_at, updated_at FROM demo_suggestions WHERE local_center_id IN (${centerPlaceholders}) ORDER BY updated_at DESC LIMIT 50`,
          )
          .bind(...scopedCenters)
          .all()
      : db
          .prepare(
            "SELECT id, category, title, body_encrypted AS description, status, private_submission, created_at, updated_at FROM demo_suggestions ORDER BY updated_at DESC LIMIT 50",
          )
          .all();
    const activationQuery = scopedCenters.length
      ? db
          .prepare(
            `SELECT ar.id, ar.reference_number, ar.member_number, ar.claim_email, ar.user_id, ar.status, ar.review_reason, ar.created_at, ar.updated_at,
          m.first_name, m.last_name, m.local_center_id
          FROM demo_activation_requests ar JOIN demo_members m ON m.membership_number = ar.member_number
          WHERE m.local_center_id IN (${centerPlaceholders}) ORDER BY ar.created_at DESC LIMIT 50`,
          )
          .bind(...scopedCenters)
          .all()
      : db
          .prepare(
            `SELECT ar.id, ar.reference_number, ar.member_number, ar.claim_email, ar.user_id, ar.status, ar.review_reason, ar.created_at, ar.updated_at,
          m.first_name, m.last_name, m.local_center_id
          FROM demo_activation_requests ar JOIN demo_members m ON m.membership_number = ar.member_number
          ORDER BY ar.created_at DESC LIMIT 50`,
          )
          .all();
    const auditQuery =
      role === "auditor"
        ? db
            .prepare(
              "SELECT id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at FROM demo_audit_logs ORDER BY created_at DESC, id DESC LIMIT 50",
            )
            .all()
        : db
            .prepare(
              "SELECT id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at FROM demo_audit_logs WHERE actor_user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50",
            )
            .bind(userId)
            .all();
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
          .first()
      : db
          .prepare(
            "SELECT application_total, application_pending, demo_member_total, last_event_at, updated_at FROM demo_population_counters WHERE id = 'population-national'",
          )
          .first();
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
          .all()
      : db
          .prepare(
            `SELECT u.id, u.parent_id, u.unit_type, u.name, u.municipality, u.demo_only, u.status, u.sort_order,
          CASE WHEN u.unit_type = 'center' THEN (SELECT COUNT(*) FROM demo_members m WHERE m.local_center_id = u.id AND m.status = 'active')
               WHEN u.unit_type = 'point' THEN (SELECT COUNT(*) FROM demo_members m WHERE m.local_point_id = u.id AND m.status = 'active')
               ELSE (SELECT COUNT(*) FROM demo_members m WHERE m.status = 'active') END AS member_count,
          CASE WHEN u.unit_type = 'center' THEN (SELECT COUNT(*) FROM demo_membership_applications a WHERE a.assigned_center_id = u.id AND a.status IN ('submitted','local_review','under_local_review','additional_information_requested'))
               WHEN u.unit_type = 'point' THEN (SELECT COUNT(*) FROM demo_membership_applications a WHERE a.assigned_point_id = u.id AND a.status IN ('submitted','local_review','under_local_review','additional_information_requested'))
               ELSE (SELECT COUNT(*) FROM demo_membership_applications a WHERE a.status IN ('submitted','local_review','under_local_review','additional_information_requested')) END AS pending_count
        FROM demo_organization_units u ORDER BY u.sort_order`,
          )
          .all();
    const scopedEventQuery = scopedCenters.length
      ? db
          .prepare(
            `SELECT id, title, description, location, event_date, visibility, capacity, target_unit_id, status, created_at, updated_at
        FROM demo_admin_events WHERE target_unit_id IN (${scopedCenters.map(() => "?").join(",")})
          OR target_unit_id IN (SELECT id FROM demo_organization_units WHERE parent_id IN (${scopedCenters.map(() => "?").join(",")}))
        ORDER BY event_date LIMIT 50`,
          )
          .bind(...scopedCenters, ...scopedCenters)
          .all()
      : db
          .prepare(
            "SELECT id, title, description, location, event_date, visibility, capacity, target_unit_id, status, created_at, updated_at FROM demo_admin_events ORDER BY event_date LIMIT 50",
          )
          .all();
    const scopedCampaignQuery = scopedCenters.length
      ? db
          .prepare(
            `SELECT id, channel, language, title, body, target_unit_id, recipient_count, status, created_at
        FROM demo_campaign_tests WHERE target_unit_id IN (${scopedCenters.map(() => "?").join(",")})
          OR target_unit_id IN (SELECT id FROM demo_organization_units WHERE parent_id IN (${scopedCenters.map(() => "?").join(",")}))
        ORDER BY created_at DESC LIMIT 20`,
          )
          .bind(...scopedCenters, ...scopedCenters)
          .all()
      : db
          .prepare(
            "SELECT id, channel, language, title, body, target_unit_id, recipient_count, status, created_at FROM demo_campaign_tests ORDER BY created_at DESC LIMIT 20",
          )
          .all();
    const [
      applications,
      members,
      applicationCounts,
      suggestions,
      contributions,
      audits,
      privacyRequests,
      adminEvents,
      campaignTests,
      capacity,
      population,
      dataOperations,
      activationRequests,
      financeSummary,
      organizationUnits,
    ] = await Promise.all([
      canSeeMembership
        ? db
            .prepare(applicationQuery)
            .bind(...bindings, limit + 1)
            .all<Record<string, unknown>>()
        : noRows(),
      canSeeMembership
        ? db
            .prepare(memberQuery)
            .bind(...memberBindings, memberLimit + 1)
            .all<Record<string, unknown>>()
        : noRows(),
      canSeeMembership ? applicationCountsQuery : noRows(),
      canSeeMembership ? suggestionsQuery : noRows(),
      canSeeFinance
        ? db
            .prepare(
              "SELECT id, transaction_reference, amount_cents, payment_type, status, created_at FROM demo_contributions ORDER BY created_at DESC LIMIT 50",
            )
            .all()
        : noRows(),
      auditQuery,
      canSeePrivacy
        ? db
            .prepare(
              "SELECT r.id, r.reference_number, r.request_type, r.status, r.owner_role, r.due_at, r.created_at, r.updated_at, d.details FROM demo_privacy_requests r LEFT JOIN demo_privacy_request_details d ON d.request_id = r.id ORDER BY created_at DESC LIMIT 50",
            )
            .all()
        : noRows(),
      canSeeOperations ? scopedEventQuery : noRows(),
      canSeeOperations ? scopedCampaignQuery : noRows(),
      canSeeOperations
        ? db
            .prepare(
              "SELECT target_population, import_batch_size, peak_ballot_sessions, design_status, assumptions_json, updated_at FROM demo_capacity_configuration WHERE id = 'capacity-national'",
            )
            .first()
        : null,
      canSeeOperations ? populationQuery : null,
      canSeeOperations
        ? db
            .prepare(
              "SELECT id, operation_type, status, source_label, target_rows, batch_size, processed_rows, failed_rows, dry_run, requested_by_role, created_at, updated_at, completed_at FROM demo_data_operations ORDER BY created_at DESC LIMIT 20",
            )
            .all()
        : noRows(),
      canSeeOperations ? activationQuery : noRows(),
      canSeeFinance
        ? db
            .prepare(
              "SELECT COUNT(*) AS record_count, COALESCE(SUM(amount_cents), 0) AS amount_cents FROM demo_contributions",
            )
            .first()
        : null,
      canSeeOperations ? organizationQuery : noRows(),
    ]);
    const page = applications.results.slice(0, limit);
    const last = page.at(-1) as { id?: string; submitted_at?: number } | undefined;
    const nextCursor =
      applications.results.length > limit && last?.id && last.submitted_at
        ? `${last.submitted_at}:${last.id}`
        : null;
    const memberPageRows = members.results.slice(0, memberLimit);
    const lastMember = memberPageRows.at(-1) as { id?: string; updated_at?: number } | undefined;
    const nextMemberCursor =
      members.results.length > memberLimit && lastMember?.id && lastMember.updated_at
        ? `${lastMember.updated_at}:${lastMember.id}`
        : null;
    return NextResponse.json(
      {
        demo: true,
        applications: page,
        applicationPage: { limit, nextCursor, hasMore: Boolean(nextCursor), query: search, status },
        members: memberPageRows,
        memberPage: {
          limit: memberLimit,
          nextCursor: nextMemberCursor,
          hasMore: Boolean(nextMemberCursor),
          query: memberSearch,
          status: memberStatus,
        },
        applicationCounts: applicationCounts.results,
        suggestions: suggestions.results,
        contributions: contributions.results,
        audits: audits.results,
        privacyRequests: privacyRequests.results,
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
  const [
    account,
    linkedMember,
    history,
    suggestions,
    rsvps,
    contributions,
    contributionSummary,
    preferences,
    notifications,
    volunteerInterests,
    privacyRequests,
    events,
    content,
  ] = await Promise.all([
    db
      .prepare(
        `SELECT a.id, a.reference_number, a.status, a.assigned_center_id, a.assigned_point_id, a.submitted_at, a.updated_at,
      p.first_name, p.last_name, p.birth_date, p.municipality, p.country, p.phone, p.preferred_language
      FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id = p.application_id
      WHERE p.auth_user_id = ? LIMIT 1`,
      )
      .bind(userId)
      .first(),
    db
      .prepare(
        `SELECT m.id, m.membership_number AS reference_number, m.status, m.local_center_id AS assigned_center_id, m.local_point_id AS assigned_point_id,
      m.joined_at AS submitted_at, m.updated_at, m.first_name, m.last_name,
      '' AS birth_date, REPLACE(REPLACE(m.local_center_id, 'center-', ''), '-', ' ') AS municipality,
      'Kosovë' AS country, '' AS phone, 'Shqip' AS preferred_language
      FROM demo_member_account_links l JOIN demo_members m ON m.id = l.member_id
      WHERE l.user_id = ? AND l.status = 'active' LIMIT 1`,
      )
      .bind(userId)
      .first(),
    db
      .prepare(
        `SELECT h.id, h.from_status, h.to_status, h.public_reason, h.created_at
      FROM demo_application_status_history h JOIN demo_application_profiles p ON p.application_id = h.application_id
      WHERE p.auth_user_id = ? ORDER BY h.created_at DESC LIMIT 20`,
      )
      .bind(userId)
      .all(),
    db
      .prepare(
        "SELECT id, category, title, body_encrypted AS description, status, private_submission, created_at, updated_at FROM demo_suggestions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
      )
      .bind(userId)
      .all(),
    db
      .prepare(
        "SELECT id, event_id, status, updated_at FROM demo_rsvps WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50",
      )
      .bind(userId)
      .all(),
    db
      .prepare(
        "SELECT id, transaction_reference, amount_cents, payment_type, status, created_at FROM demo_contributions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
      )
      .bind(userId)
      .all(),
    db
      .prepare(
        "SELECT COALESCE(SUM(amount_cents), 0) AS annual_total_cents FROM demo_contributions WHERE user_id = ? AND created_at >= ? AND created_at < ?",
      )
      .bind(
        userId,
        Date.UTC(new Date().getUTCFullYear(), 0, 1),
        Date.UTC(new Date().getUTCFullYear() + 1, 0, 1),
      )
      .first(),
    db
      .prepare("SELECT channels_json, mfa_enabled, updated_at FROM demo_member_preferences WHERE user_id = ?")
      .bind(userId)
      .first(),
    db
      .prepare(
        "SELECT id, notification_type, title, body, target_unit_id, created_at, read_at FROM demo_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100",
      )
      .bind(userId)
      .all(),
    db
      .prepare(
        "SELECT id, opportunity_id, status, updated_at FROM demo_volunteer_interests WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50",
      )
      .bind(userId)
      .all(),
    db
      .prepare(
        "SELECT r.id, r.reference_number, r.request_type, r.status, r.owner_role, r.due_at, r.created_at, r.updated_at, d.details FROM demo_privacy_requests r LEFT JOIN demo_privacy_request_details d ON d.request_id = r.id WHERE r.user_id = ? ORDER BY r.created_at DESC LIMIT 50",
      )
      .bind(userId)
      .all(),
    db
      .prepare(
        "SELECT id, title, description, location, event_date, visibility, capacity, target_unit_id FROM demo_admin_events WHERE status = 'published' AND visibility IN ('public', 'members') AND event_date >= ? ORDER BY event_date LIMIT 50",
      )
      .bind(Date.now())
      .all(),
    db
      .prepare(
        `SELECT v.content_id AS id, v.title, v.language, v.surface, v.body, v.target_unit_id, v.version, v.created_at AS updated_at
      FROM demo_content_versions v JOIN (
        SELECT content_id, MAX(version) AS version FROM demo_content_versions WHERE status = 'published' GROUP BY content_id
      ) latest ON latest.content_id = v.content_id AND latest.version = v.version
      WHERE v.surface IN ('public', 'member', 'resources') ORDER BY v.created_at DESC LIMIT 100`,
      )
      .all(),
  ]);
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
      annualContributionTotalCents: Number(
        (contributionSummary as { annual_total_cents?: number } | null)?.annual_total_cents ?? 0,
      ),
      preferences: pref
        ? {
            channels: JSON.parse(pref.channels_json || "{}"),
            mfaEnabled: false,
            mfaConfigured: false,
            updatedAt: pref.updated_at,
          }
        : null,
      notifications: notifications.results,
      volunteerInterests: hasActiveMembership ? volunteerInterests.results : [],
      privacyRequests: privacyRequests.results,
      events: visibleEvents,
      content: hasActiveMembership ? localized.items : [],
    },
    { headers: responseHeaders },
  );
}

export async function POST(request: Request) {
  let body: DemoAction;
  try {
    body = (await request.json()) as DemoAction;
  } catch {
    return NextResponse.json(
      { error: "Kërkesa nuk përmban JSON të vlefshëm." },
      { status: 400, headers: responseHeaders },
    );
  }
  if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.action !== "string") {
    return NextResponse.json(
      { error: "Kërkesa duhet të përmbajë një veprim të vlefshëm." },
      { status: 400, headers: responseHeaders },
    );
  }
  const user = await getChatGPTUser();
  if (!user)
    return NextResponse.json({ error: "Kyçu për të vazhduar." }, { status: 401, headers: responseHeaders });
  const adminAccess = getAdminAccess(user);
  if (adminPermissions[body.action] && !adminAccess.roles.length) {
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
  const scopedCenters = adminRole ? centerScope(adminRole, adminAccess.centerIds) : [];
  const recordAudit = (
    action: string,
    targetType: string,
    targetId: string,
    metadata: Record<string, unknown> = {},
  ) => audit(action, targetType, targetId, metadata, userId);
  const activeMembership = () =>
    db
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
      .first<{ center_id: string | null; point_id: string | null }>();

  if (body.action === "submit_application") {
    const consentChecks = {
      demo_terms: body.termsAccepted === true,
      fictional_data_declaration: body.declarationAccepted === true,
      political_data_demo: body.politicalDataConsent === true || body.consent === true,
      demo_code_of_conduct: body.codeAccepted === true,
    };
    if (Object.values(consentChecks).some((accepted) => !accepted)) {
      return NextResponse.json(
        { error: "Konfirmo veçmas kushtet, deklaratën, pëlqimin politik dhe kodin e sjelljes." },
        { status: 422, headers: responseHeaders },
      );
    }
    const firstName = String(body.firstName ?? "")
      .trim()
      .slice(0, 80);
    const lastName = String(body.lastName ?? "")
      .trim()
      .slice(0, 80);
    const birthDate = String(body.birthDate ?? "").trim();
    const municipality = String(body.municipality ?? "")
      .trim()
      .slice(0, 80);
    const address = String(body.address ?? "")
      .trim()
      .slice(0, 160);
    const country = String(body.country ?? "Kosovë")
      .trim()
      .slice(0, 80);
    const phone = String(body.phone ?? "")
      .trim()
      .slice(0, 40);
    const preferredLanguage = String(body.language ?? "Shqip")
      .trim()
      .slice(0, 30);
    const personalNumber = String(body.personalNumber ?? "").trim();
    if (
      firstName.length < 2 ||
      lastName.length < 2 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) ||
      !municipality
    ) {
      return NextResponse.json(
        { error: "Plotëso emrin, mbiemrin, datëlindjen dhe komunën." },
        { status: 422, headers: responseHeaders },
      );
    }
    const dateError = birthDateError(birthDate);
    if (dateError) {
      return NextResponse.json(
        { error: "Shkruaj një datëlindje kalendarike të vlefshme dhe jo në të ardhmen." },
        { status: 422, headers: responseHeaders },
      );
    }
    if (personalNumber && !/^(TEST|VV-QA|VV-DEMO)-[A-Z0-9-]{4,20}$/i.test(personalNumber)) {
      return NextResponse.json(
        { error: "Për QA përdor vetëm identifikues që fillon me TEST- ose VV-QA-." },
        { status: 422, headers: responseHeaders },
      );
    }
    const existing = await db
      .prepare(
        `SELECT a.id, a.reference_number, a.status
      FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id = p.application_id
      WHERE p.auth_user_id = ? LIMIT 1`,
      )
      .bind(userId)
      .first<{ id: string; reference_number: string; status: string }>();
    if (existing) {
      return NextResponse.json(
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
    }
    const id = safeId("app"),
      ref = reference("VV-QA");
    const optionalChannels = Array.isArray(body.channels)
      ? body.channels.map(String).filter((channel) => ["email", "sms", "phone", "push"].includes(channel))
      : [];
    const contribution = Number(body.contribution ?? 0);
    if (!Number.isFinite(contribution) || contribution < 0 || contribution > 2000)
      return NextResponse.json(
        { error: "Kontributi QA duhet të jetë ndërmjet €0 dhe €2,000." },
        { status: 422, headers: responseHeaders },
      );
    const cadence = body.cadence === "monthly" ? "monthly" : "one_time";
    const consentHashes = Object.fromEntries(
      await Promise.all(
        Object.entries(REQUIRED_CONSENTS).map(async ([purpose, text]) => [purpose, await sha256Hex(text)]),
      ),
    );
    const center = centerForMunicipality(municipality);
    const centerId = String(body.centerId ?? center?.id ?? "");
    const pointId = String(body.pointId ?? "");
    const point = organizationUnit(pointId);
    if (!center || centerId !== center.id)
      return NextResponse.json(
        { error: "Komuna dhe Qendra e zgjedhur nuk përputhen." },
        { status: 422, headers: responseHeaders },
      );
    if (!point || point.type !== "point" || point.parentId !== centerId)
      return NextResponse.json(
        { error: "Zgjidh një Pikë brenda Qendrës së zgjedhur." },
        { status: 422, headers: responseHeaders },
      );
    const maskedPersonalNumber = personalNumber ? `••••${personalNumber.slice(-4).toUpperCase()}` : null;
    await db.batch([
      db
        .prepare(
          `INSERT INTO demo_membership_applications (id, reference_number, status, assigned_center_id, assigned_point_id, safe_demo_payload, submitted_at, created_at, updated_at)
        VALUES (?, ?, 'submitted', ?, ?, ?, ?, ?, ?)`,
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
        ),
      db
        .prepare(
          `INSERT INTO demo_application_profiles
        (application_id, auth_user_id, first_name, last_name, birth_date, municipality, address, country, phone, preferred_language, personal_number_masked, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        ),
      db
        .prepare(
          `INSERT INTO demo_application_status_history
        (id, application_id, from_status, to_status, public_reason, actor_user_id, created_at)
        VALUES (?, ?, NULL, 'submitted', 'Aplikimi QA u dorëzua për shqyrtim njerëzor.', ?, ?)`,
        )
        .bind(safeId("history"), id, userId, now),
      db
        .prepare(
          `INSERT INTO demo_member_preferences (user_id, channels_json, mfa_enabled, created_at, updated_at)
        VALUES (?, ?, 0, ?, ?) ON CONFLICT(user_id) DO UPDATE SET channels_json = excluded.channels_json, updated_at = excluded.updated_at`,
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
        ),
      db
        .prepare(
          `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, created_at, read_at)
        VALUES (?, ?, 'Anëtarësim', 'Aplikimi u dorëzua', ?, ?, NULL)`,
        )
        .bind(
          safeId("notification"),
          userId,
          `Referenca ${ref} është në pritje të shqyrtimit njerëzor.`,
          now,
        ),
      db
        .prepare(
          "UPDATE demo_population_counters SET application_total = application_total + 1, application_pending = application_pending + 1, last_event_at = ?, updated_at = ? WHERE id = 'population-national'",
        )
        .bind(now, now),
      ...Object.keys(REQUIRED_CONSENTS).map((purpose) =>
        db
          .prepare(
            `INSERT INTO demo_consent_records
        (id, application_id, purpose, granted, consent_version, text_hash, verification_method, recorded_at)
        VALUES (?, ?, ?, 1, 'demo-2026.08', ?, 'authenticated-account-checkbox', ?)`,
          )
          .bind(safeId("consent"), id, purpose, String(consentHashes[purpose]), now),
      ),
      ...["email", "sms", "phone", "push"].map((channel) =>
        db
          .prepare(
            `INSERT INTO demo_consent_records
        (id, application_id, purpose, granted, consent_version, text_hash, verification_method, recorded_at)
        VALUES (?, ?, ?, ?, 'demo-2026.08', ?, 'authenticated-account-checkbox', ?)`,
          )
          .bind(
            safeId("consent"),
            id,
            `optional_${channel}`,
            optionalChannels.includes(channel) ? 1 : 0,
            String(consentHashes.demo_terms),
            now,
          ),
      ),
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        VALUES (?, ?, 'application.submitted', 'membership_application', ?, ?, ?)`,
        )
        .bind(
          safeId("audit"),
          userId,
          id,
          JSON.stringify({ reference: ref, centerId, pointId, demoOnly: true }),
          now,
        ),
    ]);
    return NextResponse.json(
      { ok: true, demo: true, id, reference: ref, status: "submitted" },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "activate_membership") {
    const memberNumber = String(body.memberNumber ?? "").trim(),
      email = String(body.email ?? "")
        .trim()
        .toLowerCase();
    if (
      !(memberNumber.startsWith("VV-QA-") || memberNumber.startsWith("VV-DEMO-")) ||
      !/@(demo\.)?example\.com$/iu.test(email)
    )
      return NextResponse.json(
        { error: "Përdor numër VV-QA dhe email testimi që mbaron me @example.com." },
        { status: 422, headers: responseHeaders },
      );
    const member = await db
      .prepare(
        "SELECT id, status FROM demo_members WHERE membership_number = ? AND activation_email = ? LIMIT 1",
      )
      .bind(memberNumber, email)
      .first<{ id: string; status: string }>();
    if (!member)
      return NextResponse.json(
        { error: "Numri QA nuk u gjet në regjistrin e anëtarëve." },
        { status: 404, headers: responseHeaders },
      );
    if (member.status !== "active")
      return NextResponse.json(
        { error: "Ky rekord nuk është aktiv dhe kërkon shqyrtim të veçantë." },
        { status: 409, headers: responseHeaders },
      );
    const linked = await db
      .prepare("SELECT id FROM demo_member_account_links WHERE member_id = ? OR user_id = ? LIMIT 1")
      .bind(member.id, userId)
      .first();
    if (linked)
      return NextResponse.json(
        { error: "Ky anëtar ose kjo llogari është lidhur tashmë." },
        { status: 409, headers: responseHeaders },
      );
    const pending = await db
      .prepare(
        "SELECT id, reference_number, status FROM demo_activation_requests WHERE user_id = ? AND member_number = ? AND status = 'human_review' ORDER BY created_at DESC LIMIT 1",
      )
      .bind(userId, memberNumber)
      .first<{ id: string; reference_number: string; status: string }>();
    if (pending)
      return NextResponse.json(
        {
          ok: true,
          demo: true,
          id: pending.id,
          reference: pending.reference_number,
          status: pending.status,
          existing: true,
        },
        { headers: responseHeaders },
      );
    const id = safeId("activation"),
      ref = reference("ACT-QA");
    await db.batch([
      db
        .prepare(
          "INSERT INTO demo_activation_requests (id, reference_number, member_number, email_domain, claim_email, user_id, status, created_at, updated_at) VALUES (?, ?, ?, '.example.com', ?, ?, 'human_review', ?, ?)",
        )
        .bind(id, ref, memberNumber, email, userId, now, now),
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        VALUES (?, ?, 'activation.requested', 'activation_request', ?, ?, ?)`,
        )
        .bind(safeId("audit"), userId, id, JSON.stringify({ humanReview: true }), now),
    ]);
    return NextResponse.json(
      { ok: true, demo: true, id, reference: ref, status: "human_review" },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "submit_suggestion") {
    const title = String(body.title ?? "").trim(),
      category = String(body.category ?? "Tjetër");
    if (!title)
      return NextResponse.json(
        { error: "Titulli është i nevojshëm." },
        { status: 422, headers: responseHeaders },
      );
    if (body.description !== undefined && typeof body.description !== "string")
      return NextResponse.json(
        { error: "Përshkrimi i idesë duhet të jetë tekst." },
        { status: 422, headers: responseHeaders },
      );
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 2000) : "";
    if (body.description !== undefined && !description)
      return NextResponse.json(
        { error: "Përshkrimi i idesë nuk mund të jetë bosh." },
        { status: 422, headers: responseHeaders },
      );
    const membership = await activeMembership();
    if (!membership)
      return NextResponse.json(
        { error: "Vetëm anëtarët aktivë mund të dërgojnë ide nga portali." },
        { status: 403, headers: responseHeaders },
      );
    const id = safeId("idea");
    await db
      .prepare(
        `INSERT INTO demo_suggestions (id, user_id, local_center_id, category, title, body_encrypted, status, private_submission, anonymized_publication_consent, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?, ?)`,
      )
      .bind(
        id,
        userId,
        membership.center_id,
        category,
        title.slice(0, 120),
        description || "[DEMO CONTENT REDACTED]",
        body.isPrivate === false ? 0 : 1,
        body.publishAnonymously === true ? 1 : 0,
        now,
        now,
      )
      .run();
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
    const eventId = String(body.eventId ?? "").trim(),
      requestedStatus = String(body.status ?? "");
    if (!eventId || !["going", "cancelled"].includes(requestedStatus))
      return NextResponse.json(
        { error: "Zgjidh një ngjarje dhe status RSVP të vlefshëm." },
        { status: 422, headers: responseHeaders },
      );
    const id = safeId("rsvp");
    const event = await db
      .prepare(
        `SELECT id, capacity, visibility, event_date, target_unit_id FROM demo_admin_events
      WHERE id = ? AND status = 'published' AND visibility IN ('public', 'members')`,
      )
      .bind(eventId)
      .first<{
        id: string;
        capacity: number;
        visibility: string;
        event_date: number;
        target_unit_id: string;
      }>();
    if (!event)
      return NextResponse.json(
        { error: "Ngjarja nuk ekziston ose nuk është e publikuar për anëtarët." },
        { status: 404, headers: responseHeaders },
      );
    if (event.event_date <= now)
      return NextResponse.json(
        { error: "Regjistrimi për këtë ngjarje ka përfunduar." },
        { status: 409, headers: responseHeaders },
      );
    const membership = await activeMembership();
    if (event.visibility === "members" && !membership)
      return NextResponse.json(
        { error: "Kjo ngjarje është vetëm për anëtarë aktivë." },
        { status: 403, headers: responseHeaders },
      );
    if (
      event.target_unit_id !== "national" &&
      event.target_unit_id !== membership?.center_id &&
      event.target_unit_id !== membership?.point_id
    )
      return NextResponse.json(
        { error: "Kjo ngjarje nuk i përket Qendrës ose Pikës tënde." },
        { status: 403, headers: responseHeaders },
      );
    const current = await db
      .prepare("SELECT id, status FROM demo_rsvps WHERE event_id = ? AND user_id = ?")
      .bind(eventId, userId)
      .first<{ id: string; status: string }>();
    if (requestedStatus === "going" && current?.status === "going")
      return NextResponse.json(
        { ok: true, demo: true, eventId, status: "going", existing: true },
        { headers: responseHeaders },
      );
    let status = requestedStatus;
    if (requestedStatus === "cancelled") {
      await db.batch([
        db
          .prepare(
            `INSERT INTO demo_rsvps (id, event_id, user_id, status, created_at, updated_at) VALUES (?, ?, ?, 'cancelled', ?, ?)
          ON CONFLICT(event_id, user_id) DO UPDATE SET status = 'cancelled', updated_at = excluded.updated_at`,
          )
          .bind(id, eventId, userId, now, now),
        db
          .prepare(
            `UPDATE demo_rsvps SET status = 'going', updated_at = ? WHERE id = (
          SELECT id FROM demo_rsvps WHERE event_id = ? AND status = 'waitlist' ORDER BY created_at, id LIMIT 1
        ) AND (SELECT COUNT(*) FROM demo_rsvps WHERE event_id = ? AND status = 'going') < ?`,
          )
          .bind(now, eventId, eventId, event.capacity),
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
        await db
          .prepare(
            `INSERT INTO demo_rsvps (id, event_id, user_id, status, created_at, updated_at) VALUES (?, ?, ?, 'waitlist', ?, ?)
          ON CONFLICT(event_id, user_id) DO UPDATE SET status = 'waitlist', updated_at = excluded.updated_at`,
          )
          .bind(id, eventId, userId, now, now)
          .run();
      } else status = "going";
    }
    await recordAudit("event.rsvp_changed", "event", eventId, { status, demoOnly: true });
    return NextResponse.json({ ok: true, demo: true, eventId, status }, { headers: responseHeaders });
  }

  if (body.action === "volunteer_interest") {
    const opportunityId = String(body.opportunityId ?? "");
    if (!opportunityId)
      return NextResponse.json({ error: "Zgjidh një mundësi." }, { status: 422, headers: responseHeaders });
    if (!(await activeMembership()))
      return NextResponse.json(
        { error: "Vetëm anëtarët aktivë mund të regjistrojnë interes vullnetar." },
        { status: 403, headers: responseHeaders },
      );
    await db
      .prepare(
        `INSERT INTO demo_volunteer_interests (id, opportunity_id, user_id, status, created_at, updated_at) VALUES (?, ?, ?, 'interested', ?, ?)
      ON CONFLICT(opportunity_id, user_id) DO UPDATE SET status = 'interested', updated_at = excluded.updated_at`,
      )
      .bind(safeId("volunteer"), opportunityId, userId, now, now)
      .run();
    await recordAudit("volunteer.interest_registered", "opportunity", opportunityId, { demoOnly: true });
    return NextResponse.json(
      { ok: true, demo: true, opportunityId, status: "interested" },
      { headers: responseHeaders },
    );
  }

  if (body.action === "simulate_contribution") {
    const amountInput = Number(body.amount ?? 0);
    if (!Number.isFinite(amountInput))
      return NextResponse.json(
        { error: "Shkruaj një shumë numerike të vlefshme." },
        { status: 422, headers: responseHeaders },
      );
    const amount = Math.round(amountInput * 100);
    if (amount < 100 || amount > 200000)
      return NextResponse.json(
        { error: "Shuma QA duhet të jetë ndërmjet €1 dhe €2,000." },
        { status: 422, headers: responseHeaders },
      );
    const id = safeId("contribution"),
      txRef = reference("QA-TX");
    const yearStart = Date.UTC(new Date(now).getUTCFullYear(), 0, 1),
      nextYear = Date.UTC(new Date(now).getUTCFullYear() + 1, 0, 1);
    const inserted = await db
      .prepare(
        `INSERT INTO demo_contributions
      (id, user_id, transaction_reference, provider_reference, amount_cents, currency, payment_type, accounting_classification, status, contributor_identified, received_at, created_at, updated_at)
      SELECT ?, ?, ?, 'QA-NO-PAYMENT', ?, 'EUR', ?, 'voluntary_contribution', 'simulated', 1, NULL, ?, ?
      WHERE ? + COALESCE((SELECT SUM(amount_cents) FROM demo_contributions WHERE user_id = ? AND created_at >= ? AND created_at < ?), 0) <= 200000`,
      )
      .bind(
        id,
        userId,
        txRef,
        amount,
        body.cadence === "monthly" ? "recurring" : "one_time",
        now,
        now,
        amount,
        userId,
        yearStart,
        nextYear,
      )
      .run();
    if (!inserted.meta.changes)
      return NextResponse.json(
        { error: "Ky kontribut do ta kalonte kufirin vjetor QA prej €2,000." },
        { status: 409, headers: responseHeaders },
      );
    await recordAudit("contribution.simulated", "contribution", id, {
      amountCents: amount,
      paymentMoved: false,
    });
    return NextResponse.json(
      { ok: true, demo: true, id, reference: txRef, status: "simulated", paymentMoved: false },
      { status: 201, headers: responseHeaders },
    );
  }

  if (body.action === "update_preferences") {
    const channels = cleanChannels(body.channels);
    if (!channels)
      return NextResponse.json(
        {
          error: "Preferencat duhet të përmbajnë saktësisht email, sms, phone dhe push me vlera true/false.",
        },
        { status: 422, headers: responseHeaders },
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
    const notificationId = body.notificationId ? String(body.notificationId) : "";
    if (notificationId)
      await db
        .prepare("UPDATE demo_notifications SET read_at = ? WHERE id = ? AND user_id = ?")
        .bind(now, notificationId, userId)
        .run();
    else
      await db
        .prepare("UPDATE demo_notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL")
        .bind(now, userId)
        .run();
    await recordAudit("notifications.read", "notification", notificationId || "all", { demoOnly: true });
    return NextResponse.json({ ok: true, demo: true }, { headers: responseHeaders });
  }

  if (body.action === "create_privacy_request") {
    const requestType = ["export", "correction", "withdrawal", "contact"].includes(String(body.requestType))
      ? String(body.requestType)
      : "contact";
    const id = safeId("privacy"),
      ref = reference("PRIV-QA");
    const details = typeof body.details === "string" ? body.details.trim() : "";
    if ((["correction", "contact"].includes(requestType) && details.length < 10) || details.length > 2000)
      return NextResponse.json(
        { error: "Përshkruaj kërkesën me 10–2,000 karaktere. Përdor vetëm të dhëna testimi." },
        { status: 422, headers: responseHeaders },
      );
    await db.batch([
      db
        .prepare(
          "INSERT INTO demo_privacy_requests (id, reference_number, user_id, request_type, status, owner_role, due_at, created_at, updated_at) VALUES (?, ?, ?, ?, 'open', 'privacy', ?, ?, ?)",
        )
        .bind(id, ref, userId, requestType, now + 30 * 86400000, now, now),
      db
        .prepare("INSERT INTO demo_privacy_request_details (request_id, details) VALUES (?, ?)")
        .bind(id, details),
    ]);
    await recordAudit("privacy.request_created", "privacy_request", id, { requestType, reference: ref });
    return NextResponse.json(
      { ok: true, demo: true, id, reference: ref, requestType, status: "open" },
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
    const applicationId = String(body.applicationId ?? ""),
      status = String(body.status ?? "");
    if (!applicationId || !allowed.includes(status))
      return NextResponse.json({ error: "Veprim i pavlefshëm." }, { status: 422, headers: responseHeaders });
    const scopeSql = scopedCenters.length
      ? ` AND a.assigned_center_id IN (${scopedCenters.map(() => "?").join(",")})`
      : "";
    const previous = await db
      .prepare(
        `SELECT a.status, a.reference_number, a.assigned_center_id, a.assigned_point_id,
      p.auth_user_id, p.first_name, p.last_name
      FROM demo_membership_applications a LEFT JOIN demo_application_profiles p ON p.application_id = a.id
      WHERE a.id = ?${scopeSql}`,
      )
      .bind(applicationId, ...scopedCenters)
      .first<{
        status: string;
        reference_number: string;
        assigned_center_id?: string | null;
        assigned_point_id?: string | null;
        auth_user_id?: string | null;
        first_name?: string | null;
        last_name?: string | null;
      }>();
    if (!previous)
      return NextResponse.json(
        { error: "Aplikimi nuk u gjet brenda fushës së autorizuar." },
        { status: 404, headers: responseHeaders },
      );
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
    };
    if (!(transitions[previous.status] ?? []).includes(status))
      return NextResponse.json(
        { error: `Kalimi nga ${previous.status} në ${status} nuk lejohet.` },
        { status: 409, headers: responseHeaders },
      );
    const publicReason = String(body.reason ?? "")
      .trim()
      .slice(0, 240);
    if (publicReason.length < 8)
      return NextResponse.json(
        { error: "Shkruaj një arsye publike prej së paku 8 shenjash." },
        { status: 422, headers: responseHeaders },
      );
    const decisionToken = crypto.randomUUID();
    const claim = await db
      .prepare(
        "UPDATE demo_membership_applications SET status = ?, decision_token = ?, updated_at = ? WHERE id = ? AND status = ?",
      )
      .bind(status, decisionToken, now, applicationId, previous.status)
      .run();
    if (!claim.meta.changes)
      return NextResponse.json(
        { error: "Aplikimi u ndryshua nga një shqyrtues tjetër. Rifresko të dhënat." },
        { status: 409, headers: responseHeaders },
      );
    const followUps = [
      db
        .prepare(
          `INSERT INTO demo_application_status_history
        (id, application_id, from_status, to_status, public_reason, actor_user_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(safeId("history"), applicationId, previous?.status ?? null, status, publicReason, userId, now),
    ];
    if (previous?.auth_user_id) {
      followUps.push(
        db
          .prepare(
            `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, created_at, read_at)
        VALUES (?, ?, 'Anëtarësim', 'Statusi i aplikimit u përditësua', ?, ?, NULL)`,
          )
          .bind(safeId("notification"), previous.auth_user_id, publicReason, now),
      );
    }
    if (status === "approved" && previous) {
      const memberNumber = `VV-QA-M-${previous.reference_number.replace(/-/g, "").slice(-8)}`;
      followUps.push(
        db
          .prepare(
            `INSERT INTO demo_members
        (id, application_id, membership_number, first_name, last_name, local_center_id, local_point_id, status, joined_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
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
          ),
      );
    } else if (previous?.status === "approved") {
      const memberStatus = status === "suspended" ? "suspended" : "inactive";
      followUps.push(
        db
          .prepare("UPDATE demo_members SET status = ?, updated_at = ? WHERE application_id = ?")
          .bind(memberStatus, now, applicationId),
      );
    }
    followUps.push(
      db
        .prepare(
          `UPDATE demo_population_counters SET
      application_pending = (SELECT COUNT(*) FROM demo_membership_applications WHERE status IN ('submitted', 'local_review', 'under_local_review', 'additional_information_requested')),
      demo_member_total = (SELECT COUNT(*) FROM demo_members WHERE status != 'inactive'),
      last_event_at = ?, updated_at = ? WHERE id = 'population-national'`,
        )
        .bind(now, now),
    );
    followUps.push(
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
      VALUES (?, ?, 'application.reviewed', 'membership_application', ?, ?, ?)`,
        )
        .bind(
          safeId("audit"),
          userId,
          applicationId,
          JSON.stringify({
            status,
            publicReason,
            humanDecision: true,
            role: adminRole,
            scope: scopedCenters,
          }),
          now,
        ),
    );
    try {
      await db.batch(followUps);
    } catch (error) {
      await db
        .prepare(
          "UPDATE demo_membership_applications SET status = ?, decision_token = NULL, updated_at = ? WHERE id = ? AND decision_token = ?",
        )
        .bind(previous.status, Date.now(), applicationId, decisionToken)
        .run();
      throw error;
    }
    return NextResponse.json(
      { ok: true, demo: true, id: applicationId, status },
      { headers: responseHeaders },
    );
  }

  if (body.action === "review_activation") {
    const requestId = String(body.requestId ?? "");
    const status = body.status === "verified" ? "verified" : body.status === "rejected" ? "rejected" : "";
    const reason = String(body.reason ?? "")
      .trim()
      .slice(0, 240);
    if (!requestId || !status || reason.length < 8)
      return NextResponse.json(
        { error: "Zgjidh vendimin dhe shkruaj një arsye prej së paku 8 shenjash." },
        { status: 422, headers: responseHeaders },
      );
    const scopeSql = scopedCenters.length
      ? ` AND m.local_center_id IN (${scopedCenters.map(() => "?").join(",")})`
      : "";
    const activation = await db
      .prepare(
        `SELECT ar.id, ar.user_id, ar.member_number, ar.status, m.id AS member_id, m.local_center_id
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
        local_center_id: string | null;
      }>();
    if (!activation)
      return NextResponse.json(
        { error: "Kërkesa nuk u gjet brenda fushës së autorizuar." },
        { status: 404, headers: responseHeaders },
      );
    if (activation.status !== "human_review")
      return NextResponse.json(
        { ok: true, demo: true, id: requestId, status: activation.status, existing: true },
        { headers: responseHeaders },
      );
    if (status === "verified" && !activation.user_id)
      return NextResponse.json(
        { error: "Rekordi i vjetër nuk ka pronar dhe nuk mund të lidhet automatikisht." },
        { status: 409, headers: responseHeaders },
      );
    const reviewToken = crypto.randomUUID();
    const claim = await db
      .prepare(
        "UPDATE demo_activation_requests SET status = ?, review_reason = ?, review_token = ?, updated_at = ? WHERE id = ? AND status = 'human_review'",
      )
      .bind(status, reason, reviewToken, now, requestId)
      .run();
    if (!claim.meta.changes)
      return NextResponse.json(
        { error: "Kërkesa u vendos nga një shqyrtues tjetër. Rifresko të dhënat." },
        { status: 409, headers: responseHeaders },
      );
    const statements = [
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        VALUES (?, ?, 'activation.reviewed', 'activation_request', ?, ?, ?)`,
        )
        .bind(
          safeId("audit"),
          userId,
          requestId,
          JSON.stringify({ status, role: adminRole, scope: scopedCenters }),
          now,
        ),
    ];
    if (activation.user_id) {
      statements.push(
        db
          .prepare(
            `INSERT INTO demo_notifications (id, user_id, notification_type, title, body, created_at, read_at)
        VALUES (?, ?, 'Anëtarësim', 'Verifikimi i llogarisë u përditësua', ?, ?, NULL)`,
          )
          .bind(safeId("notification"), activation.user_id, reason, now),
      );
      if (status === "verified") {
        statements.push(
          db
            .prepare(
              `INSERT INTO demo_member_account_links
          (id, member_id, user_id, activation_request_id, status, linked_at, updated_at)
          VALUES (?, ?, ?, ?, 'active', ?, ?)`,
            )
            .bind(safeId("member-link"), activation.member_id, activation.user_id, requestId, now, now),
        );
      }
    }
    try {
      await db.batch(statements);
    } catch (error) {
      await db
        .prepare(
          "UPDATE demo_activation_requests SET status = 'human_review', review_reason = NULL, review_token = NULL, updated_at = ? WHERE id = ? AND review_token = ?",
        )
        .bind(Date.now(), requestId, reviewToken)
        .run();
      throw error;
    }
    return NextResponse.json({ ok: true, demo: true, id: requestId, status }, { headers: responseHeaders });
  }

  if (body.action === "create_poll") {
    const title = String(body.title ?? "").trim(),
      options = Array.isArray(body.options)
        ? body.options
            .map(String)
            .map((option) => option.trim())
            .filter(Boolean)
            .slice(0, 8)
        : [];
    if (!title || options.length < 2)
      return NextResponse.json(
        { error: "Votimi kërkon pyetje dhe së paku dy alternativa." },
        { status: 422, headers: responseHeaders },
      );
    const id = safeId("poll"),
      durationDays = [3, 7, 14].includes(Number(body.durationDays)) ? Number(body.durationDays) : 7;
    const ballotType = String(body.ballotType ?? ""),
      resultVisibility = String(body.resultVisibility ?? ""),
      audience = String(body.audience ?? "");
    if (!["secret", "identified"].includes(ballotType))
      return NextResponse.json(
        { error: "Lloji i ballotës duhet të jetë secret ose identified." },
        { status: 422, headers: responseHeaders },
      );
    if (!["after_close", "after_audit"].includes(resultVisibility))
      return NextResponse.json(
        { error: "Rregulli i rezultateve duhet të jetë after_close ose after_audit." },
        { status: 422, headers: responseHeaders },
      );
    if (!["center", "all_active"].includes(audience))
      return NextResponse.json(
        { error: "Audienca duhet të jetë center ose all_active." },
        { status: 422, headers: responseHeaders },
      );
    const closesAt = now + durationDays * 86400000;
    if (audience === "all_active" && scopedCenters.length)
      return NextResponse.json(
        { error: "Ky rol koordinatori është i kufizuar te qendra dhe nuk mund të hapë votim kombëtar." },
        { status: 403, headers: responseHeaders },
      );
    const centerId = audience === "center" ? (scopedCenters[0] ?? "center-prishtina") : null;
    const eligibleUsersSql = `SELECT p.auth_user_id AS user_id FROM demo_application_profiles p
      JOIN demo_membership_applications a ON a.id = p.application_id
      WHERE a.status = 'approved'${centerId ? " AND a.assigned_center_id = ?" : ""}
      UNION
      SELECT l.user_id AS user_id FROM demo_member_account_links l
      JOIN demo_members m ON m.id = l.member_id
      WHERE l.status = 'active' AND m.status = 'active'${centerId ? " AND m.local_center_id = ?" : ""}`;
    const eligibleBindings = centerId ? [centerId, centerId] : [];
    const eligibilityCount = await db
      .prepare(`SELECT COUNT(*) AS count FROM (${eligibleUsersSql}) eligible`)
      .bind(...eligibleBindings)
      .first<{ count: number }>();
    if (Number(eligibilityCount?.count ?? 0) > 5000)
      return NextResponse.json(
        {
          error:
            "Audienca kalon kufirin sinkron prej 5,000. Krijo snapshot-in përmes worker-it me pako para hapjes.",
        },
        { status: 503, headers: responseHeaders },
      );
    await db.batch([
      db
        .prepare(
          `INSERT INTO demo_polls (id, title, description, audience_rule_json, ballot_type, result_visibility, allow_abstain, status, opens_at, closes_at, creator_user_id, created_at, updated_at)
        VALUES (?, ?, 'Konsultim QA; jo zgjedhje statutore.', ?, ?, ?, 1, 'open', ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          title.slice(0, 180),
          JSON.stringify({ audience, centerId, eligibilityFrozenAt: now }),
          ballotType,
          resultVisibility,
          now,
          closesAt,
          userId,
          now,
          now,
        ),
      ...options.map((option, index) =>
        db
          .prepare("INSERT INTO demo_poll_options (id, poll_id, label, position) VALUES (?, ?, ?, ?)")
          .bind(safeId("option"), id, option.slice(0, 120), index + 1),
      ),
      db
        .prepare(
          `INSERT OR IGNORE INTO demo_poll_eligibility (id, poll_id, user_id, eligible_at)
        SELECT ? || '-' || eligible.user_id, ?, eligible.user_id, ? FROM (${eligibleUsersSql}) eligible`,
        )
        .bind(`eligibility-${id}`, id, now, ...eligibleBindings),
      db
        .prepare(
          `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
        VALUES (?, ?, 'poll.created', 'poll', ?, ?, ?)`,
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
            eligibilityCount: Number(eligibilityCount?.count ?? 0),
            eligibilityFrozenAt: now,
            statutoryElection: false,
            role: adminRole,
          }),
          now,
        ),
    ]);
    return NextResponse.json(
      {
        ok: true,
        demo: true,
        id,
        status: "open",
        closesAt,
        audience,
        resultVisibility,
        eligibilityCount: Number(eligibilityCount?.count ?? 0),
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
    const pollId = String(body.pollId ?? ""),
      optionId = String(body.optionId ?? "");
    if (!pollId || !optionId)
      return NextResponse.json(
        { error: "Zgjidh një alternativë." },
        { status: 422, headers: responseHeaders },
      );
    const poll = await db
      .prepare("SELECT id, ballot_type, status, opens_at, closes_at FROM demo_polls WHERE id = ?")
      .bind(pollId)
      .first<{ id: string; ballot_type: string; status: string; opens_at: number; closes_at: number }>();
    if (!poll || poll.status !== "open" || poll.opens_at > now || poll.closes_at < now)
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
    const receipt = reference("RECEIPT"),
      ballotProof = reference("BALLOT-PROOF"),
      consumptionToken = crypto.randomUUID();
    const results = await db.batch([
      db
        .prepare(
          `UPDATE demo_poll_eligibility SET consumed_at = ?, consumption_token = ?
        WHERE poll_id = ? AND user_id = ? AND consumed_at IS NULL AND (
          EXISTS (SELECT 1 FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id = p.application_id
            WHERE p.auth_user_id = ? AND a.status = 'approved')
          OR EXISTS (SELECT 1 FROM demo_member_account_links l JOIN demo_members m ON m.id = l.member_id
            WHERE l.user_id = ? AND l.status = 'active' AND m.status = 'active')
        )`,
        )
        .bind(now, consumptionToken, pollId, userId, userId, userId),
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
          now,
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

  if (body.action === "release_poll_results") {
    const pollId = String(body.pollId ?? "").trim();
    if (!pollId)
      return NextResponse.json(
        { error: "Zgjidh votimin që do të lirohet." },
        { status: 422, headers: responseHeaders },
      );
    const result = await db
      .prepare(
        "UPDATE demo_polls SET results_released_at = ?, updated_at = ? WHERE id = ? AND result_visibility = 'after_audit' AND closes_at <= ? AND results_released_at IS NULL AND creator_user_id IS NOT NULL AND creator_user_id != ?",
      )
      .bind(now, now, pollId, now, userId)
      .run();
    if (!result.meta.changes) {
      const existing = await db
        .prepare(
          "SELECT results_released_at FROM demo_polls WHERE id = ? AND result_visibility = 'after_audit' AND closes_at <= ? AND results_released_at IS NOT NULL AND creator_user_id IS NOT NULL AND creator_user_id != ?",
        )
        .bind(pollId, now, userId)
        .first<{ results_released_at: number }>();
      if (existing)
        return NextResponse.json(
          { ok: true, demo: true, pollId, releasedAt: existing.results_released_at, existing: true },
          { headers: responseHeaders },
        );
      return NextResponse.json(
        {
          error:
            "Votimi nuk u gjet, nuk është mbyllur, nuk kërkon audit ose është krijuar nga e njëjta llogari.",
        },
        { status: 409, headers: responseHeaders },
      );
    }
    await recordAudit("poll.results_released", "poll", pollId, {
      role: adminRole,
      secondPersonApproval: true,
      distinctApprover: true,
    });
    return NextResponse.json({ ok: true, demo: true, pollId, releasedAt: now }, { headers: responseHeaders });
  }

  if (body.action === "create_content_draft") {
    const title = String(body.title ?? "").trim();
    if (!title)
      return NextResponse.json(
        { error: "Titulli i përmbajtjes është i nevojshëm." },
        { status: 422, headers: responseHeaders },
      );
    const contentBody = String(body.content ?? "")
      .trim()
      .slice(0, 4000);
    if (contentBody.length < 10)
      return NextResponse.json(
        { error: "Shkruaj së paku 10 shenja për përmbajtjen." },
        { status: 422, headers: responseHeaders },
      );
    const language = ["sq", "sr", "en"].includes(String(body.language)) ? String(body.language) : "sq";
    const surface = ["public", "member", "resources"].includes(String(body.surface))
        ? String(body.surface)
        : "resources",
      id = safeId("content");
    const targetUnitId = String(body.targetUnitId ?? scopedCenters[0] ?? "national");
    if (!unitAllowedForScope(targetUnitId, scopedCenters))
      return NextResponse.json(
        { error: "Njësia e përmbajtjes është jashtë fushës së autorizuar." },
        { status: 403, headers: responseHeaders },
      );
    await db.batch([
      db
        .prepare(
          "INSERT INTO demo_content_items (id, title, language, surface, body, target_unit_id, status, version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'draft', 1, ?, ?)",
        )
        .bind(id, title.slice(0, 160), language, surface, contentBody, targetUnitId, now, now),
      db
        .prepare(
          "INSERT INTO demo_content_versions (id, content_id, version, title, language, surface, body, target_unit_id, status, created_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?, 'draft', ?)",
        )
        .bind(
          safeId("content-version"),
          id,
          title.slice(0, 160),
          language,
          surface,
          contentBody,
          targetUnitId,
          now,
        ),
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
          title: title.slice(0, 160),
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
    const contentId = String(body.contentId ?? "");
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
    if (!current)
      return NextResponse.json(
        { error: "Përmbajtja nuk u gjet." },
        { status: 404, headers: responseHeaders },
      );
    if (!unitAllowedForScope(current.target_unit_id, scopedCenters))
      return NextResponse.json(
        { error: "Përmbajtja është jashtë fushës së autorizuar." },
        { status: 403, headers: responseHeaders },
      );
    const title = String(body.title ?? current.title)
        .trim()
        .slice(0, 160),
      contentBody = String(body.content ?? current.body)
        .trim()
        .slice(0, 4000);
    if (!title || contentBody.length < 10)
      return NextResponse.json(
        { error: "Versioni kërkon titull dhe së paku 10 shenja përmbajtje." },
        { status: 422, headers: responseHeaders },
      );
    if (body.language !== undefined && !["sq", "sr", "en"].includes(String(body.language)))
      return NextResponse.json(
        { error: "Gjuha e versionit duhet të jetë sq, sr ose en." },
        { status: 422, headers: responseHeaders },
      );
    const language = body.language === undefined ? current.language : String(body.language);
    const surface = ["public", "member", "resources"].includes(String(body.surface))
      ? String(body.surface)
      : current.surface;
    const version = current.version + 1;
    await db.batch([
      db
        .prepare(
          "UPDATE demo_content_items SET title = ?, language = ?, surface = ?, body = ?, status = 'draft', version = ?, updated_at = ? WHERE id = ?",
        )
        .bind(title, language, surface, contentBody, version, now, contentId),
      db
        .prepare(
          "INSERT INTO demo_content_versions (id, content_id, version, title, language, surface, body, target_unit_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)",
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
        ),
    ]);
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
    const contentId = String(body.contentId ?? "");
    const current = await db
      .prepare("SELECT version, target_unit_id FROM demo_content_items WHERE id = ?")
      .bind(contentId)
      .first<{ version: number; target_unit_id: string }>();
    if (!current)
      return NextResponse.json(
        { error: "Përmbajtja nuk u gjet." },
        { status: 404, headers: responseHeaders },
      );
    if (!unitAllowedForScope(current.target_unit_id, scopedCenters))
      return NextResponse.json(
        { error: "Përmbajtja është jashtë fushës së autorizuar." },
        { status: 403, headers: responseHeaders },
      );
    await db.batch([
      db
        .prepare("UPDATE demo_content_items SET status = 'published', updated_at = ? WHERE id = ?")
        .bind(now, contentId),
      db
        .prepare("UPDATE demo_content_versions SET status = 'published' WHERE content_id = ? AND version = ?")
        .bind(contentId, current.version),
    ]);
    await recordAudit("cms.content_published", "content_item", contentId, {
      version: current.version,
      role: adminRole,
    });
    return NextResponse.json(
      { ok: true, demo: true, id: contentId, status: "published" },
      { headers: responseHeaders },
    );
  }

  if (body.action === "create_event") {
    const title = String(body.title ?? "").trim(),
      capacityInput = Number(body.capacity ?? 100);
    if (!title)
      return NextResponse.json(
        { error: "Titulli i ngjarjes është i nevojshëm." },
        { status: 422, headers: responseHeaders },
      );
    if (!Number.isFinite(capacityInput) || capacityInput < 1 || capacityInput > 10000)
      return NextResponse.json(
        { error: "Kapaciteti duhet të jetë ndërmjet 1 dhe 10,000." },
        { status: 422, headers: responseHeaders },
      );
    const capacity = Math.round(capacityInput);
    const visibility = String(body.visibility ?? "");
    if (!["public", "members"].includes(visibility))
      return NextResponse.json(
        {
          error:
            "Dukshmëria duhet të jetë public ose members. Ngjarjet private kërkojnë modul ftese që nuk është aktiv në QA.",
        },
        { status: 422, headers: responseHeaders },
      );
    const id = safeId("event"),
      eventDate = Number(body.eventDate ?? now + 7 * 86400000);
    if (!Number.isFinite(eventDate) || eventDate <= now)
      return NextResponse.json(
        { error: "Zgjidh një datë të ardhshme për ngjarjen." },
        { status: 422, headers: responseHeaders },
      );
    const description = String(body.description ?? "Ngjarje QA e publikuar nga administrata.")
      .trim()
      .slice(0, 500);
    const location = String(body.location ?? "Prishtinë")
      .trim()
      .slice(0, 120);
    const targetUnitId = String(body.targetUnitId ?? "national");
    if (!unitAllowedForScope(targetUnitId, scopedCenters))
      return NextResponse.json(
        { error: "Njësia organizative nuk ekziston ose është jashtë fushës së këtij roli." },
        { status: 403, headers: responseHeaders },
      );
    await db
      .prepare(
        "INSERT INTO demo_admin_events (id, title, event_date, visibility, capacity, description, location, target_unit_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)",
      )
      .bind(
        id,
        title.slice(0, 160),
        eventDate,
        visibility,
        capacity,
        description,
        location,
        targetUnitId,
        now,
        now,
      )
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

  if (body.action === "publish_event") {
    const eventId = String(body.eventId ?? "");
    const event = await db
      .prepare("SELECT target_unit_id FROM demo_admin_events WHERE id = ? AND status = 'draft'")
      .bind(eventId)
      .first<{ target_unit_id: string }>();
    if (!event || !unitAllowedForScope(event.target_unit_id, scopedCenters))
      return NextResponse.json(
        { error: "Drafti nuk u gjet brenda fushës së autorizuar." },
        { status: 404, headers: responseHeaders },
      );
    const result = await db
      .prepare(
        "UPDATE demo_admin_events SET status = 'published', updated_at = ? WHERE id = ? AND status = 'draft' AND visibility IN ('public', 'members')",
      )
      .bind(now, eventId)
      .run();
    if (!result.meta.changes)
      return NextResponse.json(
        { error: "Drafti i ngjarjes nuk u gjet ose është publikuar tashmë." },
        { status: 409, headers: responseHeaders },
      );
    await recordAudit("event.published", "event", eventId, { role: adminRole });
    return NextResponse.json(
      { ok: true, demo: true, id: eventId, status: "published" },
      { headers: responseHeaders },
    );
  }

  if (body.action === "test_campaign") {
    const title = String(body.title ?? "").trim();
    if (!title)
      return NextResponse.json(
        { error: "Titulli është i nevojshëm." },
        { status: 422, headers: responseHeaders },
      );
    const messageBody = String(body.message ?? "")
      .trim()
      .slice(0, 800);
    if (messageBody.length < 10)
      return NextResponse.json(
        { error: "Mesazhi duhet të ketë së paku 10 shenja." },
        { status: 422, headers: responseHeaders },
      );
    const id = safeId("campaign"),
      channel = ["inapp", "email", "sms", "push"].includes(String(body.channel))
        ? String(body.channel)
        : "inapp",
      language = ["sq", "sr", "en"].includes(String(body.language)) ? String(body.language) : "sq";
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
    await db.batch([
      db
        .prepare(
          "INSERT INTO demo_campaign_tests (id, channel, language, title, body, target_unit_id, recipient_count, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          id,
          channel,
          language,
          title.slice(0, 160),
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
              .bind(safeId("notification"), recipientId, title.slice(0, 160), messageBody, targetUnitId, now),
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
    const suggestionId = String(body.suggestionId ?? "");
    const scopeSql = scopedCenters.length
      ? ` AND local_center_id IN (${scopedCenters.map(() => "?").join(",")})`
      : "";
    const result = await db
      .prepare(`UPDATE demo_suggestions SET status = 'assigned', updated_at = ? WHERE id = ?${scopeSql}`)
      .bind(now, suggestionId, ...scopedCenters)
      .run();
    if (!result.meta.changes)
      return NextResponse.json({ error: "Ideja nuk u gjet." }, { status: 404, headers: responseHeaders });
    await recordAudit("suggestion.assigned", "suggestion", suggestionId, {
      role: adminRole,
      scope: scopedCenters,
    });
    return NextResponse.json(
      { ok: true, demo: true, id: suggestionId, status: "assigned" },
      { headers: responseHeaders },
    );
  }

  if (body.action === "create_population_plan") {
    const configuration = await db
      .prepare("SELECT target_population FROM demo_capacity_configuration WHERE id = 'capacity-national'")
      .first<{ target_population: number }>();
    const maximum = configuration?.target_population ?? 400000;
    const targetRows = Math.round(Number(body.targetRows ?? maximum));
    const batchSize = Math.round(Number(body.batchSize ?? 5000));
    if (!Number.isFinite(targetRows) || targetRows < 1000 || targetRows > maximum)
      return NextResponse.json(
        { error: `Plani duhet të ketë ndërmjet 1,000 dhe ${maximum.toLocaleString("en-US")} rreshta.` },
        { status: 422, headers: responseHeaders },
      );
    if (![500, 1000, 2500, 5000].includes(batchSize))
      return NextResponse.json(
        { error: "Madhësia e pakos duhet të jetë 500, 1,000, 2,500 ose 5,000." },
        { status: 422, headers: responseHeaders },
      );
    const id = safeId("data-plan");
    const sourceLabel =
      String(body.sourceLabel ?? "Plan sintetik i kapacitetit")
        .trim()
        .slice(0, 100) || "Plan sintetik i kapacitetit";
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
    const requestId = String(body.requestId ?? "").trim(),
      status = String(body.status ?? "");
    if (!requestId || !["open", "in_progress", "completed", "restricted"].includes(status))
      return NextResponse.json(
        { error: "Zgjidh kërkesën dhe një status të vlefshëm privatësie." },
        { status: 422, headers: responseHeaders },
      );
    const current = await db
      .prepare("SELECT status FROM demo_privacy_requests WHERE id = ?")
      .bind(requestId)
      .first<{ status: string }>();
    if (!current)
      return NextResponse.json({ error: "Kërkesa nuk u gjet." }, { status: 404, headers: responseHeaders });
    if (current.status === status)
      return NextResponse.json(
        { ok: true, demo: true, id: requestId, status, existing: true },
        { headers: responseHeaders },
      );
    const transitions: Record<string, string[]> = {
      open: ["in_progress", "completed", "restricted"],
      in_progress: ["completed", "restricted"],
      restricted: ["in_progress", "completed"],
      completed: [],
    };
    if (!(transitions[current.status] ?? []).includes(status))
      return NextResponse.json(
        { error: `Kalimi nga ${current.status} në ${status} nuk lejohet.` },
        { status: 409, headers: responseHeaders },
      );
    const result = await db
      .prepare("UPDATE demo_privacy_requests SET status = ?, updated_at = ? WHERE id = ? AND status = ?")
      .bind(status, now, requestId, current.status)
      .run();
    if (!result.meta.changes)
      return NextResponse.json(
        { error: "Kërkesa u ndryshua nga një përdorues tjetër. Rifresko të dhënat." },
        { status: 409, headers: responseHeaders },
      );
    await recordAudit("privacy.request_updated", "privacy_request", requestId, {
      fromStatus: current.status,
      status,
      role: adminRole,
    });
    return NextResponse.json({ ok: true, demo: true, id: requestId, status }, { headers: responseHeaders });
  }

  if (body.action === "generate_export") {
    const exportType = String(body.exportType ?? "");
    if (!["accounting", "legal", "settlements"].includes(exportType))
      return NextResponse.json(
        { error: "Lloji i eksportit duhet të jetë accounting, legal ose settlements." },
        { status: 422, headers: responseHeaders },
      );
    const summary = await db
      .prepare("SELECT COUNT(*) AS record_count FROM demo_contributions")
      .first<{ record_count: number }>();
    const recordCount = Number(summary?.record_count ?? 0);
    if (recordCount > 10000)
      return NextResponse.json(
        {
          error:
            "Eksporti kalon 10,000 rreshta dhe kërkon gjeneruesin asinkron të prodhimit; asnjë skedar i pjesshëm nuk u krijua.",
        },
        { status: 503, headers: responseHeaders },
      );
    const rows = await db
      .prepare(
        "SELECT transaction_reference, amount_cents, payment_type, status, created_at FROM demo_contributions ORDER BY created_at DESC",
      )
      .all<Record<string, unknown>>();
    const csv = [
      "reference,amount_eur,type,status,created_at",
      ...rows.results.map((row) =>
        [
          row.transaction_reference,
          (Number(row.amount_cents) / 100).toFixed(2),
          row.payment_type,
          row.status,
          new Date(Number(row.created_at)).toISOString(),
        ].join(","),
      ),
    ].join("\n");
    const exportId = safeId("export");
    const filename = `${exportType}-qa-${exportId}.csv`;
    const sha256 = await sha256Hex("\uFEFF" + csv);
    await recordAudit("finance.export_generated", "export", exportId, {
      exportType,
      filename,
      sha256,
      rowCount: rows.results.length,
      complete: rows.results.length === recordCount,
      role: adminRole,
    });
    return NextResponse.json(
      {
        ok: true,
        demo: true,
        exportId,
        filename,
        sha256,
        content: csv,
        rowCount: rows.results.length,
        complete: rows.results.length === recordCount,
      },
      { headers: responseHeaders },
    );
  }

  return NextResponse.json({ error: "Veprim i panjohur." }, { status: 400, headers: responseHeaders });
}
