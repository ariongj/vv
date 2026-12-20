import { env } from "cloudflare:workers";
import { adminSessionPrefix } from "./admin-credential";
import { DEMO_CENTERS, DEMO_ORGANIZATION_UNITS } from "./organization";
import { renameNumberedQaPeople, seedQaActivity } from "./qa-activity.mjs";

export const DEMO_USER_ID = "demo-member-001";

const DEMO_SCHEMA_STATE_ID = "demo-schema";
// Runtime compatibility gate for the demo only. Bump with schema changes; production
// deployments should still run explicit, reviewed migrations before serving traffic.
const DEMO_SCHEMA_VERSION = 14;
const DEMO_MIGRATION_LEASE_MS = 30_000;
const DEMO_MIGRATION_POLL_MS = 250;
const DEMO_MIGRATION_MAX_POLLS = 140;

type DemoSchemaState = {
  version: number;
  status: string;
  owner_token: string | null;
  lease_expires_at: number | null;
};

let demoInitialization: Promise<Awaited<ReturnType<typeof initializeDemoTables>>> | null = null;

export function ensureDemoTables() {
  if (!demoInitialization) {
    demoInitialization = initializeDemoTables()
      .then(async (db) => {
        await seedQaActivity(db, DEMO_CENTERS);
        await seedPublicSite(db);
        await endAdminSessionsOfOtherCredentials(db);
        return db;
      })
      .catch((error) => {
        demoInitialization = null;
        throw error;
      });
  }
  return demoInitialization;
}

/**
 * Marks, in the audit log, that the fictional items of the public site are in this database in their
 * current wording. A new mark gives the current wording to the items nobody has changed since.
 */
export const PUBLIC_SITE_PACK = "public-site-v32";
const SAMPLE_TEXT = "Tekst shembull me të dhëna fiktive.";
const NOT_A_REAL_EVENT = "Aktivitet fiktiv për testim; nuk është ftesë për ngjarje reale.";

/** Fictional public notices of the national level: organisational, about this platform, plainly sample text. */
const PUBLIC_SITE_NOTICES = [
  {
    id: "public-notice-shqyrtimi",
    daysAgo: 3,
    title: "Si e shqyrton Qendra aplikimin",
    body: `Pasi e dorëzon aplikimin, ekipi i Qendrës së komunës tënde e lexon dhe, kur duhet, të kërkon sqarime në portal.

Vendimin e merr një person i autorizuar dhe e shoqëron me arsyen e shkruar. Statusin dhe përgjigjen i gjen te aplikimi dhe në portal.

${SAMPLE_TEXT}`,
  },
  {
    id: "public-notice-takimet-informuese",
    daysAgo: 10,
    title: "Takime informuese për anëtarët e rinj",
    body: `Niveli kombëtar mban takime të shkurtra për ata që sapo kanë aplikuar ose janë pranuar, në sallat e Qendrave.

Në takim shpjegohet si përdoret portali, si regjistrohesh në një ngjarje dhe si paraqet një ide. Datat dhe vendet i gjen te Ngjarjet.

${SAMPLE_TEXT}`,
  },
  {
    id: "public-notice-vullnetarizmi",
    daysAgo: 21,
    title: "Interesi për vullnetarizëm shënohet në portal",
    body: `Anëtarët e shënojnë interesin për vullnetarizëm te portali, në pjesën Vullnetarizmi. Mundësitë atje janë shembuj të konceptit, të njëjtat për të gjithë; ruhet vetëm interesi, dhe anëtari mund ta tërheqë në çdo kohë.

Ekipi i Qendrës mund t'u dërgojë anëtarëve një njoftim në portal kur ka nevojë për ndihmë në organizimin e ngjarjeve.

${SAMPLE_TEXT}`,
  },
  {
    id: "public-notice-privatesia",
    daysAgo: 34,
    title: "Të dhënat e tua në portal",
    body: `Te Profili dhe privatësia sheh të dhënat që ruhen për ty dhe zgjedh kanalet ku pranon njoftime.

Te Kërkesat e mia mund të kërkosh një kopje ose korrigjim të të dhënave; kërkesën e trajton ekipi i privatësisë. Aty e ndjek secilën kërkesë: statusin, afatin e përgjigjes dhe përgjigjen e ekipit.

${SAMPLE_TEXT}`,
  },
] as const;

/**
 * Fictional upcoming public events of the national level, each held in the hall of a Centre in a Kosovo
 * municipality. The national level organises them; a Centre's own meetings are only in the portal.
 */
const PUBLIC_SITE_EVENTS = [
  {
    id: "public-event-takim-informues",
    inDays: 6,
    hourUtc: 16,
    title: "Takim informues për anëtarët e rinj",
    location: "Prishtinë · Salla e Qendrës",
    capacity: 60,
    description: `Prezantim i shkurtër i portalit: si ndiqet aplikimi, si regjistrohesh në ngjarje dhe si paraqet një ide. ${NOT_A_REAL_EVENT}`,
  },
  {
    id: "public-event-dita-e-vullnetareve",
    inDays: 13,
    hourUtc: 9,
    title: "Dita e vullnetarëve",
    location: "Prizren · Salla e Qendrës",
    capacity: 40,
    description: `Takim i hapur për ata që duan të ndihmojnë në organizimin e ngjarjeve: si punohet në ekip dhe si shënohet interesi për vullnetarizëm në portal. ${NOT_A_REAL_EVENT}`,
  },
  {
    id: "public-event-takim-i-hapur",
    inDays: 22,
    hourUtc: 16,
    title: "Takim i hapur kombëtar në Gjilan",
    location: "Gjilan · Salla e Qendrës",
    capacity: 80,
    description: `Niveli kombëtar fton anëtarët dhe të interesuarit në sallën e Qendrës Gjilan për të treguar si shqyrtohen aplikimet dhe si paraqiten idetë. ${NOT_A_REAL_EVENT}`,
  },
  {
    id: "public-event-takim-informues-ferizaj",
    inDays: 40,
    hourUtc: 16,
    title: "Takim informues për anëtarët e rinj",
    location: "Ferizaj · Salla e Qendrës",
    capacity: 50,
    description: `Prezantim i shkurtër i portalit dhe i mënyrës si punon Qendra me anëtarët e rinj. ${NOT_A_REAL_EVENT}`,
  },
] as const;

/**
 * Adds the fictional public notices and events the public site shows, once per database: on a new one
 * and on one filled before the public site existed. Dates count from the moment they are added. The
 * rows have fixed ids and are inserted only when missing. A database that has them from an earlier pack
 * gets the current wording on the items nobody has touched since, so a coordinator's later edit,
 * unpublishing or cancellation stays as it is.
 */
export async function seedPublicSite(db: typeof env.DB) {
  if (await db.prepare("SELECT id FROM demo_audit_logs WHERE id = ?").bind(PUBLIC_SITE_PACK).first()) return;
  const now = Date.now();
  const day = 86_400_000;
  const statements: ReturnType<typeof db.prepare>[] = [];
  for (const notice of PUBLIC_SITE_NOTICES) {
    const written = now - notice.daysAgo * day;
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO demo_content_items
        (id, title, language, status, surface, body, target_unit_id, version, created_at, updated_at)
        VALUES (?, ?, 'sq', 'published', 'public', ?, 'national', 1, ?, ?)`,
        )
        .bind(notice.id, notice.title, notice.body, written, written),
      db
        .prepare(
          `INSERT OR IGNORE INTO demo_content_versions
        (id, content_id, version, title, language, surface, body, target_unit_id, status, created_at)
        VALUES (?, ?, 1, ?, 'sq', 'public', ?, 'national', 'published', ?)`,
        )
        .bind(`${notice.id}-v1`, notice.id, notice.title, notice.body, written),
    );
  }
  for (const event of PUBLIC_SITE_EVENTS) {
    // A whole hour of the day, so the page shows a time someone would set rather than the moment of the seed.
    const start = Math.floor((now + event.inDays * day) / day) * day + event.hourUtc * 3_600_000;
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO demo_admin_events
        (id, title, event_date, visibility, capacity, description, location, target_unit_id, status, created_at, updated_at)
        VALUES (?, ?, ?, 'public', ?, ?, ?, 'national', 'published', ?, ?)`,
        )
        .bind(event.id, event.title, start, event.capacity, event.description, event.location, now, now),
    );
  }
  // A coordinator's edit, new draft, publication, withdrawal or cancellation moves updated_at away from
  // created_at, which the seed writes equal; only items still as seeded take the current wording.
  for (const notice of PUBLIC_SITE_NOTICES)
    statements.push(
      db
        .prepare(
          `UPDATE demo_content_versions SET title = ?, body = ? WHERE id = ? AND content_id = ? AND EXISTS (
          SELECT 1 FROM demo_content_items i WHERE i.id = ? AND i.version = 1 AND i.updated_at = i.created_at)`,
        )
        .bind(notice.title, notice.body, `${notice.id}-v1`, notice.id, notice.id),
      db
        .prepare(
          "UPDATE demo_content_items SET title = ?, body = ? WHERE id = ? AND version = 1 AND updated_at = created_at",
        )
        .bind(notice.title, notice.body, notice.id),
    );
  for (const event of PUBLIC_SITE_EVENTS)
    statements.push(
      db
        .prepare(
          "UPDATE demo_admin_events SET title = ?, description = ? WHERE id = ? AND updated_at = created_at",
        )
        .bind(event.title, event.description, event.id),
    );
  // The earlier seeded forum is public too, and had no description to show on the events page.
  statements.push(
    db
      .prepare(
        "UPDATE demo_admin_events SET description = ? WHERE id = 'event-admin-forum' AND description = ''",
      )
      .bind(`Takim i hapur për pyetje rreth platformës dhe aplikimit. ${NOT_A_REAL_EVENT}`),
  );
  statements.push(
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
      VALUES (?, ?, 'qa.fixture_pack_installed', 'qa_fixture_pack', ?, ?, ?)`,
      )
      .bind(
        PUBLIC_SITE_PACK,
        PUBLIC_SITE_PACK,
        PUBLIC_SITE_PACK,
        JSON.stringify({
          demoOnly: true,
          synthetic: true,
          notices: PUBLIC_SITE_NOTICES.length,
          events: PUBLIC_SITE_EVENTS.length,
        }),
        now,
      ),
  );
  // One batch, so the marker is written only together with the items it stands for.
  await db.batch(statements);
}

/**
 * Runs once per process, so at startup on the Node runtime: administrator
 * sessions opened under another administrator credential are revoked, and a
 * password set back to an earlier value cannot revive them.
 */
export async function endAdminSessionsOfOtherCredentials(db: typeof env.DB) {
  const prefix = await adminSessionPrefix();
  if (!prefix) return;
  const now = Date.now();
  await db
    .prepare(
      `UPDATE demo_auth_sessions SET revoked_at = ?, updated_at = ?
      WHERE auth_method = 'hostinger-admin' AND revoked_at IS NULL AND substr(id, 1, ?) != ?`,
    )
    .bind(now, now, prefix.length, prefix)
    .run();
}

async function initializeDemoTables() {
  const db = env.DB;
  const migrationOwner = crypto.randomUUID();
  const migrationGate = await enterDemoMigrationGate(db, migrationOwner);
  if (migrationGate === "ready") return db;

  try {
    await runDemoMigration(db, migrationOwner);
    return db;
  } catch (error) {
    await releaseFailedDemoMigration(db, migrationOwner);
    throw error;
  }
}

async function runDemoMigration(db: typeof env.DB, migrationOwner: string) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_membership_applications (
      id TEXT PRIMARY KEY, reference_number TEXT NOT NULL UNIQUE, status TEXT NOT NULL,
      assigned_center_id TEXT, assigned_point_id TEXT, safe_demo_payload TEXT NOT NULL, submitted_at INTEGER,
      decision_token TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_application_profiles (
      application_id TEXT PRIMARY KEY, auth_user_id TEXT NOT NULL UNIQUE,
      first_name TEXT NOT NULL, last_name TEXT NOT NULL, birth_date TEXT NOT NULL,
      municipality TEXT NOT NULL, address TEXT NOT NULL, country TEXT NOT NULL,
      phone TEXT NOT NULL, preferred_language TEXT NOT NULL, personal_number_masked TEXT,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_application_status_history (
      id TEXT PRIMARY KEY, application_id TEXT NOT NULL, from_status TEXT,
      to_status TEXT NOT NULL, public_reason TEXT, actor_user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_members (
      id TEXT PRIMARY KEY, application_id TEXT UNIQUE, membership_number TEXT NOT NULL UNIQUE,
      first_name TEXT NOT NULL, last_name TEXT NOT NULL, local_center_id TEXT, local_point_id TEXT, activation_email TEXT,
      status TEXT NOT NULL, joined_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_consent_records (
      id TEXT PRIMARY KEY, application_id TEXT, purpose TEXT NOT NULL, granted INTEGER NOT NULL,
      consent_version TEXT NOT NULL, text_hash TEXT NOT NULL, verification_method TEXT NOT NULL,
      recorded_at INTEGER NOT NULL, withdrawn_at INTEGER
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_suggestions (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, local_center_id TEXT, category TEXT NOT NULL,
      title TEXT NOT NULL, body_encrypted TEXT NOT NULL, status TEXT NOT NULL,
      private_submission INTEGER NOT NULL, anonymized_publication_consent INTEGER NOT NULL,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_rsvps (
      id TEXT PRIMARY KEY, event_id TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
      UNIQUE(event_id, user_id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_activation_requests (
      id TEXT PRIMARY KEY, reference_number TEXT NOT NULL UNIQUE, member_number TEXT NOT NULL,
      email_domain TEXT NOT NULL, claim_email TEXT, user_id TEXT, status TEXT NOT NULL, review_reason TEXT, review_token TEXT,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_member_account_links (
      id TEXT PRIMARY KEY, member_id TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL UNIQUE,
      activation_request_id TEXT NOT NULL UNIQUE, status TEXT NOT NULL,
      linked_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_contributions (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, transaction_reference TEXT NOT NULL UNIQUE,
      provider_reference TEXT, amount_cents INTEGER NOT NULL, currency TEXT NOT NULL,
      payment_type TEXT NOT NULL, accounting_classification TEXT NOT NULL, status TEXT NOT NULL,
      contributor_identified INTEGER NOT NULL, received_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_polls (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, audience_rule_json TEXT NOT NULL,
      ballot_type TEXT NOT NULL, result_visibility TEXT NOT NULL, allow_abstain INTEGER NOT NULL,
      status TEXT NOT NULL, opens_at INTEGER NOT NULL, closes_at INTEGER NOT NULL, results_released_at INTEGER, creator_user_id TEXT,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_poll_options (
      id TEXT PRIMARY KEY, poll_id TEXT NOT NULL, label TEXT NOT NULL, position INTEGER NOT NULL,
      UNIQUE(poll_id, position)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_poll_eligibility (
      id TEXT PRIMARY KEY, poll_id TEXT NOT NULL, user_id TEXT NOT NULL, eligible_at INTEGER NOT NULL, consumed_at INTEGER,
      consumption_token TEXT,
      UNIQUE(poll_id, user_id)
    )`),
    // Stored by its random identifier, so the table keeps no trace of the
    // order in which ballots arrived (see the ballot rebuild further down).
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_poll_votes (
      id TEXT PRIMARY KEY, poll_id TEXT NOT NULL, option_id TEXT NOT NULL, ballot_receipt_hash TEXT NOT NULL UNIQUE,
      voter_user_id TEXT, cast_at INTEGER NOT NULL
    ) WITHOUT ROWID`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_poll_receipts (
      id TEXT PRIMARY KEY, poll_id TEXT NOT NULL, user_id TEXT NOT NULL, receipt_code TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL, UNIQUE(poll_id, user_id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_content_items (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, language TEXT NOT NULL, status TEXT NOT NULL,
      surface TEXT NOT NULL DEFAULT 'resources', body TEXT NOT NULL DEFAULT '',
      target_unit_id TEXT NOT NULL DEFAULT 'national',
      version INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_content_versions (
      id TEXT PRIMARY KEY, content_id TEXT NOT NULL, version INTEGER NOT NULL,
      title TEXT NOT NULL, language TEXT NOT NULL, surface TEXT NOT NULL, body TEXT NOT NULL,
      target_unit_id TEXT NOT NULL DEFAULT 'national',
      status TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(content_id, version)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_member_preferences (
      user_id TEXT PRIMARY KEY, channels_json TEXT NOT NULL, mfa_enabled INTEGER NOT NULL,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_notifications (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, notification_type TEXT NOT NULL, title TEXT NOT NULL,
      body TEXT NOT NULL, target_unit_id TEXT, created_at INTEGER NOT NULL, read_at INTEGER
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_volunteer_interests (
      id TEXT PRIMARY KEY, opportunity_id TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE(opportunity_id, user_id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_privacy_requests (
      id TEXT PRIMARY KEY, reference_number TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL, request_type TEXT NOT NULL,
      status TEXT NOT NULL, owner_role TEXT NOT NULL, due_at INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_admin_events (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, event_date INTEGER NOT NULL, visibility TEXT NOT NULL,
      capacity INTEGER NOT NULL, description TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT 'Prishtinë',
      target_unit_id TEXT NOT NULL DEFAULT 'national', status TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_campaign_tests (
      id TEXT PRIMARY KEY, channel TEXT NOT NULL, language TEXT NOT NULL, title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '', target_unit_id TEXT NOT NULL DEFAULT 'national',
      recipient_count INTEGER NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_organization_units (
      id TEXT PRIMARY KEY, parent_id TEXT, unit_type TEXT NOT NULL, name TEXT NOT NULL,
      municipality TEXT, demo_only INTEGER NOT NULL, status TEXT NOT NULL,
      sort_order INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_audit_logs (
      id TEXT PRIMARY KEY, actor_user_id TEXT, action TEXT NOT NULL, target_type TEXT NOT NULL,
      target_id TEXT NOT NULL, safe_metadata_json TEXT NOT NULL, created_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_capacity_configuration (
      id TEXT PRIMARY KEY, target_population INTEGER NOT NULL, import_batch_size INTEGER NOT NULL,
      peak_ballot_sessions INTEGER NOT NULL, design_status TEXT NOT NULL,
      assumptions_json TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_population_counters (
      id TEXT PRIMARY KEY, application_total INTEGER NOT NULL, application_pending INTEGER NOT NULL,
      demo_member_total INTEGER NOT NULL, last_event_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_data_operations (
      id TEXT PRIMARY KEY, operation_type TEXT NOT NULL, status TEXT NOT NULL, source_label TEXT NOT NULL,
      target_rows INTEGER NOT NULL, batch_size INTEGER NOT NULL, processed_rows INTEGER NOT NULL,
      failed_rows INTEGER NOT NULL, dry_run INTEGER NOT NULL, requested_by_role TEXT NOT NULL,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, completed_at INTEGER
    )`),
    // What the privacy team did with a request: answers sent to the member,
    // internal notes, status changes with their reason, corrections and copies.
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_privacy_request_notes (
      id TEXT PRIMARY KEY, request_id TEXT NOT NULL, author_user_id TEXT NOT NULL, kind TEXT NOT NULL,
      from_status TEXT, to_status TEXT, body TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
    )`),
    // The staff accounts that acted in the console, so the audit can name who did what.
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_staff_directory (
      user_id TEXT PRIMARY KEY, email TEXT NOT NULL, display_name TEXT NOT NULL, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_auth_accounts (
      id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      display_name TEXT NOT NULL, password_hash TEXT NOT NULL, password_salt TEXT NOT NULL,
      password_iterations INTEGER NOT NULL, account_role TEXT NOT NULL DEFAULT 'member',
      status TEXT NOT NULL DEFAULT 'active', failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
      last_login_at INTEGER
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_auth_rate_limits (
      auth_key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, window_started_at INTEGER NOT NULL,
      blocked_until INTEGER, updated_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_auth_sessions (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, auth_method TEXT NOT NULL,
      expires_at INTEGER NOT NULL, revoked_at INTEGER, created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_applications_status_submitted ON demo_membership_applications(status, submitted_at DESC, id DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_applications_submitted ON demo_membership_applications(submitted_at DESC, id DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_applications_center_status_submitted ON demo_membership_applications(assigned_center_id, status, submitted_at DESC)",
    ),
    db.prepare(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_demo_application_profiles_auth_user ON demo_application_profiles(auth_user_id)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_application_history_application_created ON demo_application_status_history(application_id, created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_members_status_updated ON demo_members(status, updated_at DESC, id DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_members_center_status_updated ON demo_members(local_center_id, status, updated_at DESC, id DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_members_updated ON demo_members(updated_at DESC, id DESC)",
    ),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_demo_members_number ON demo_members(membership_number)"),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_members_first_name ON demo_members(first_name COLLATE NOCASE)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_members_last_name ON demo_members(last_name COLLATE NOCASE)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_activations_created ON demo_activation_requests(created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_account_links_user ON demo_member_account_links(user_id, status)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_suggestions_user_created ON demo_suggestions(user_id, created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_suggestions_status_updated ON demo_suggestions(status, updated_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_suggestions_center_updated ON demo_suggestions(local_center_id, updated_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_rsvps_user_updated ON demo_rsvps(user_id, updated_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_rsvps_event_status_created ON demo_rsvps(event_id, status, created_at, id)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_contributions_user_created ON demo_contributions(user_id, created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_polls_status_window ON demo_polls(status, opens_at, closes_at)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_poll_options_poll_position ON demo_poll_options(poll_id, position)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_poll_votes_poll_option ON demo_poll_votes(poll_id, option_id)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_content_status_updated ON demo_content_items(status, updated_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_notifications_user_read_created ON demo_notifications(user_id, read_at, created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_privacy_status_due ON demo_privacy_requests(status, due_at)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_data_operations_status_updated ON demo_data_operations(status, updated_at DESC)",
    ),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_demo_audit_created ON demo_audit_logs(created_at DESC)"),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_audit_target_created ON demo_audit_logs(target_type, target_id, created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_audit_actor_created ON demo_audit_logs(actor_user_id, created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_auth_accounts_status_created ON demo_auth_accounts(status, created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_auth_accounts_created ON demo_auth_accounts(created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_auth_rate_limits_updated ON demo_auth_rate_limits(updated_at)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_auth_sessions_user_expires ON demo_auth_sessions(user_id, expires_at DESC)",
    ),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_demo_auth_sessions_expires ON demo_auth_sessions(expires_at)"),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_privacy_notes_request_created ON demo_privacy_request_notes(request_id, created_at)",
    ),
    db.prepare("PRAGMA optimize"),
  ]);
  await renewDemoMigrationLease(db, migrationOwner);
  await applyRuntimeMigrations(db);
  await renewDemoMigrationLease(db, migrationOwner);
  const now = Date.now();
  // Seeded demo events display a wall-clock start; anchor them at 16:00 UTC
  // (18:00 in Kosovo during summer time) instead of leaking the arbitrary
  // moment when the seed ran. Matches the runtime migration for existing rows.
  const seedEventTime = Math.floor((now + 23 * 86400000) / 86400000) * 86400000 + 57_600_000;
  await db.batch([
    ...DEMO_ORGANIZATION_UNITS.map((unit) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO demo_organization_units
      (id, parent_id, unit_type, name, municipality, demo_only, status, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        )
        .bind(
          unit.id,
          unit.parentId,
          unit.type,
          unit.name,
          unit.municipality,
          unit.demoOnly ? 1 : 0,
          unit.order,
          now,
          now,
        ),
    ),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_membership_applications
      (id, reference_number, status, assigned_center_id, assigned_point_id, safe_demo_payload, submitted_at, created_at, updated_at)
      VALUES ('seed-app-1', 'VV-QA-2026-A81F', 'submitted', 'center-prishtina', 'point-prishtina-dardani', '{"municipality":"Prishtinë","demoOnly":true}', ?, ?, ?)`,
      )
      .bind(now - 5400000, now - 5400000, now - 5400000),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_membership_applications
      (id, reference_number, status, assigned_center_id, assigned_point_id, safe_demo_payload, submitted_at, created_at, updated_at)
      VALUES ('seed-app-2', 'VV-QA-2026-B17C', 'local_review', 'center-prishtina', 'point-prishtina-kodra-e-trimave', '{"municipality":"Prishtinë","demoOnly":true}', ?, ?, ?)`,
      )
      .bind(now - 86400000, now - 86400000, now - 86400000),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_membership_applications
      (id, reference_number, status, assigned_center_id, assigned_point_id, safe_demo_payload, submitted_at, created_at, updated_at)
      VALUES ('seed-app-3', 'VV-QA-2026-C02D', 'additional_information_requested', 'center-fushe-kosove', 'point-fushe-kosove-bresje', '{"municipality":"Fushë Kosovë","demoOnly":true}', ?, ?, ?)`,
      )
      .bind(now - 172800000, now - 172800000, now - 172800000),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_members
      (id, application_id, membership_number, first_name, last_name, local_center_id, local_point_id, activation_email, status, joined_at, updated_at)
      VALUES ('member-seed-1', NULL, 'VV-QA-02481', 'Arta', 'Berisha', 'center-prishtina', 'point-prishtina-dardani', 'arta.berisha@demo.example.com', 'active', ?, ?)`,
      )
      .bind(now - 15552000000, now - 86400000),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_members
      (id, application_id, membership_number, first_name, last_name, local_center_id, local_point_id, activation_email, status, joined_at, updated_at)
      VALUES ('member-seed-2', NULL, 'VV-QA-01730', 'Besnik', 'Rexha', 'center-prishtina', 'point-prishtina-kodra-e-trimave', 'besnik.rexha@demo.example.com', 'active', ?, ?)`,
      )
      .bind(now - 31104000000, now - 172800000),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_members
      (id, application_id, membership_number, first_name, last_name, local_center_id, local_point_id, activation_email, status, joined_at, updated_at)
      VALUES ('member-seed-3', NULL, 'VV-QA-00914', 'Lira', 'Dervishi', 'center-prishtina', 'point-prishtina-hajvali', 'lira.dervishi@demo.example.com', 'suspended', ?, ?)`,
      )
      .bind(now - 46656000000, now - 259200000),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_polls (id, title, description, audience_rule_json, ballot_type, result_visibility, allow_abstain, status, opens_at, closes_at, creator_user_id, created_at, updated_at)
      VALUES ('poll-civic-priority', 'Cili prioritet duhet të trajtohet në konsultimin e radhës?', 'Votim QA për të provuar një konsultim të brendshëm. Nuk është zgjedhje statutore.', '{"audience":"center","centerId":"center-prishtina"}', 'secret', 'after_close', 1, 'open', ?, ?, 'seed-admin', ?, ?)`,
      )
      .bind(now - 86400000, now + 604800000, now, now),
    db.prepare(
      "INSERT OR IGNORE INTO demo_poll_options (id, poll_id, label, position) VALUES ('poll-option-1', 'poll-civic-priority', 'Qasshmëria në ngjarje', 1)",
    ),
    db.prepare(
      "INSERT OR IGNORE INTO demo_poll_options (id, poll_id, label, position) VALUES ('poll-option-2', 'poll-civic-priority', 'Konsultimet digjitale', 2)",
    ),
    db.prepare(
      "INSERT OR IGNORE INTO demo_poll_options (id, poll_id, label, position) VALUES ('poll-option-3', 'poll-civic-priority', 'Aktivitetet e qendrave lokale', 3)",
    ),
    db.prepare(
      "INSERT OR IGNORE INTO demo_poll_options (id, poll_id, label, position) VALUES ('poll-option-4', 'poll-civic-priority', 'Abstenoj', 4)",
    ),
    db
      .prepare(
        "INSERT OR IGNORE INTO demo_poll_eligibility (id, poll_id, user_id, eligible_at) VALUES ('eligibility-demo-member', 'poll-civic-priority', ?, ?)",
      )
      .bind(DEMO_USER_ID, now),
    db
      .prepare(
        "INSERT OR IGNORE INTO demo_content_items (id, title, language, status, version, created_at, updated_at) VALUES ('content-membership-page', 'Faqja e anëtarësimit', 'sq', 'published', 3, ?, ?)",
      )
      .bind(now, now),
    db
      .prepare(
        "INSERT OR IGNORE INTO demo_content_items (id, title, language, status, version, created_at, updated_at) VALUES ('content-privacy-notice', 'Njoftimi i privatësisë', 'sq', 'draft', 2, ?, ?)",
      )
      .bind(now, now),
    db
      .prepare(
        "INSERT OR IGNORE INTO demo_content_items (id, title, language, status, version, created_at, updated_at) VALUES ('content-contribution-faq', 'FAQ — kontributet vullnetare', 'sq', 'draft', 1, ?, ?)",
      )
      .bind(now, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_suggestions
      (id, user_id, local_center_id, category, title, body_encrypted, status, private_submission, anonymized_publication_consent, created_at, updated_at)
      VALUES ('suggestion-demo-1', ?, 'center-prishtina', 'Shërbime lokale', 'Orar i unifikuar për konsultimet lokale', '[DEMO CONTENT REDACTED]', 'in_review', 1, 0, ?, ?)`,
      )
      .bind(DEMO_USER_ID, now - 172800000, now - 86400000),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_suggestions
      (id, user_id, local_center_id, category, title, body_encrypted, status, private_submission, anonymized_publication_consent, created_at, updated_at)
      VALUES ('suggestion-demo-2', ?, 'center-prishtina', 'Ngjarje', 'Qasje më e mirë për persona me aftësi të kufizuara', '[DEMO CONTENT REDACTED]', 'answered', 0, 1, ?, ?)`,
      )
      .bind(DEMO_USER_ID, now - 1209600000, now - 1036800000),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_contributions
      (id, user_id, transaction_reference, provider_reference, amount_cents, currency, payment_type, accounting_classification, status, contributor_identified, received_at, created_at, updated_at)
      VALUES ('contribution-demo-1', ?, 'QA-2026-0081', 'QA-NO-PAYMENT', 1200, 'EUR', 'recurring', 'voluntary_contribution', 'simulated', 1, NULL, ?, ?)`,
      )
      .bind(DEMO_USER_ID, now - 1296000000, now - 1296000000),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_contributions
      (id, user_id, transaction_reference, provider_reference, amount_cents, currency, payment_type, accounting_classification, status, contributor_identified, received_at, created_at, updated_at)
      VALUES ('contribution-demo-2', ?, 'QA-2026-0069', 'QA-NO-PAYMENT', 1200, 'EUR', 'recurring', 'voluntary_contribution', 'simulated', 1, NULL, ?, ?)`,
      )
      .bind(DEMO_USER_ID, now - 3888000000, now - 3888000000),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_member_preferences (user_id, channels_json, mfa_enabled, created_at, updated_at)
      VALUES (?, '{"email":true,"sms":false,"phone":false,"push":true}', 0, ?, ?)`,
      )
      .bind(DEMO_USER_ID, now, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_notifications (id, user_id, notification_type, title, body, target_unit_id, created_at, read_at)
      VALUES ('notification-center-meeting', ?, 'Qendra', 'Takimi mujor i anëtarëve', 'Rendi i ditës është publikuar në hapësirën e ngjarjes.', 'center-prishtina', ?, NULL)`,
      )
      .bind(DEMO_USER_ID, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_notifications (id, user_id, notification_type, title, body, target_unit_id, created_at, read_at)
      VALUES ('notification-privacy-sms', ?, 'Privatësi', 'Pëlqimi yt për SMS mbetet i çaktivizuar', 'Asnjë mesazh SMS politik nuk do të dërgohet pa aktivizimin tënd.', 'national', ?, ?)`,
      )
      .bind(DEMO_USER_ID, now - 86400000, now - 43200000),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_admin_events (id, title, event_date, visibility, capacity, target_unit_id, status, created_at, updated_at)
      VALUES ('event-admin-forum', 'Forum i hapur me qytetarë', ?, 'public', 100, 'national', 'published', ?, ?)`,
      )
      .bind(seedEventTime, now, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_privacy_requests
      (id, reference_number, user_id, request_type, status, owner_role, due_at, created_at, updated_at)
      VALUES ('privacy-demo-1', 'PRIV-QA-2026-0814', ?, 'export', 'open', 'privacy', ?, ?, ?)`,
      )
      .bind(DEMO_USER_ID, now + 86400000, now - 3600000, now - 3600000),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_capacity_configuration
      (id, target_population, import_batch_size, peak_ballot_sessions, design_status, assumptions_json, created_at, updated_at)
      VALUES ('capacity-national', 400000, 5000, 50000, 'engineering_target',
      '{"verifiedPopulation":false,"purpose":"capacity_planning","keysetPagination":true,"eligibilitySnapshots":true}', ?, ?)`,
      )
      .bind(now, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_population_counters
      (id, application_total, application_pending, demo_member_total, last_event_at, updated_at)
      VALUES ('population-national',
      (SELECT COUNT(*) FROM demo_membership_applications),
      (SELECT COUNT(*) FROM demo_membership_applications WHERE status IN ('submitted', 'local_review', 'under_local_review', 'additional_information_requested')),
      3, ?, ?)`,
      )
      .bind(now, now),
  ]);
  await renewDemoMigrationLease(db, migrationOwner);
  await db.batch([
    db.prepare(`UPDATE demo_membership_applications SET assigned_point_id = CASE assigned_center_id
      WHEN 'center-prishtina' THEN 'point-prishtina-dardani' WHEN 'center-prizren' THEN 'point-prizren-qender'
      WHEN 'center-gjilan' THEN 'point-gjilan-qender' WHEN 'center-ferizaj' THEN 'point-ferizaj-qender'
      WHEN 'center-peje' THEN 'point-peje-qender' WHEN 'center-gjakove' THEN 'point-gjakove-qender'
      WHEN 'center-mitrovice' THEN 'point-mitrovice-qender' WHEN 'center-fushe-kosove' THEN 'point-fushe-kosove-qender'
      ELSE assigned_point_id END WHERE assigned_point_id IS NULL`),
    db.prepare(`UPDATE demo_members SET local_point_id = CASE local_center_id
      WHEN 'center-prishtina' THEN 'point-prishtina-dardani' WHEN 'center-prizren' THEN 'point-prizren-qender'
      WHEN 'center-gjilan' THEN 'point-gjilan-qender' WHEN 'center-ferizaj' THEN 'point-ferizaj-qender'
      WHEN 'center-peje' THEN 'point-peje-qender' WHEN 'center-gjakove' THEN 'point-gjakove-qender'
      WHEN 'center-mitrovice' THEN 'point-mitrovice-qender' WHEN 'center-fushe-kosove' THEN 'point-fushe-kosove-qender'
      ELSE local_point_id END WHERE local_point_id IS NULL`),
    db.prepare("UPDATE demo_notifications SET target_unit_id = 'national' WHERE target_unit_id IS NULL"),
    db.prepare(`INSERT OR IGNORE INTO demo_members
      (id, application_id, membership_number, first_name, last_name, local_center_id, local_point_id, status, joined_at, updated_at)
      SELECT 'member-' || a.id, a.id,
        'VV-QA-M-' || substr(replace(a.reference_number, '-', ''), -8),
        COALESCE(p.first_name, 'Anëtar'), COALESCE(p.last_name, 'QA'),
        a.assigned_center_id, a.assigned_point_id, 'active', a.updated_at, a.updated_at
      FROM demo_membership_applications a
      LEFT JOIN demo_application_profiles p ON p.application_id = a.id
      WHERE a.status = 'approved'`),
    db
      .prepare(
        `UPDATE demo_population_counters SET
      application_total = (SELECT COUNT(*) FROM demo_membership_applications),
      application_pending = (SELECT COUNT(*) FROM demo_membership_applications WHERE status IN ('submitted', 'local_review', 'under_local_review', 'additional_information_requested')),
      demo_member_total = (SELECT COUNT(*) FROM demo_members WHERE status != 'inactive'),
      updated_at = ? WHERE id = 'population-national'`,
      )
      .bind(now),
    db.prepare(`INSERT OR IGNORE INTO demo_content_versions
      (id, content_id, version, title, language, surface, body, status, created_at)
      SELECT 'legacy-version-' || id || '-' || version, id, version, title, language, surface,
        CASE WHEN length(trim(body)) >= 10 THEN body ELSE 'Përmbajtje QA e migruar për verifikimin e rrjedhës së CMS-it.' END,
        status, updated_at FROM demo_content_items`),
  ]);
  await completeDemoMigration(db, migrationOwner);
}

async function enterDemoMigrationGate(db: typeof env.DB, ownerToken: string): Promise<"owner" | "ready"> {
  const now = Date.now();
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS demo_schema_state (
      id TEXT PRIMARY KEY, version INTEGER NOT NULL, status TEXT NOT NULL,
      owner_token TEXT, lease_expires_at INTEGER, updated_at INTEGER NOT NULL
    )`),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_schema_state
      (id, version, status, owner_token, lease_expires_at, updated_at)
      VALUES (?, 0, 'ready', NULL, NULL, ?)`,
      )
      .bind(DEMO_SCHEMA_STATE_ID, now),
  ]);

  for (let poll = 0; poll < DEMO_MIGRATION_MAX_POLLS; poll += 1) {
    const state = await db
      .prepare(
        `SELECT version, status, owner_token, lease_expires_at
      FROM demo_schema_state WHERE id = ?`,
      )
      .bind(DEMO_SCHEMA_STATE_ID)
      .first<DemoSchemaState>();
    if (state && state.version >= DEMO_SCHEMA_VERSION) return "ready";

    const checkedAt = Date.now();
    const leaseExpired = !state?.lease_expires_at || state.lease_expires_at <= checkedAt;
    if (!state || state.status !== "migrating" || leaseExpired) {
      const claim = await db
        .prepare(
          `UPDATE demo_schema_state SET
          status = 'migrating', owner_token = ?, lease_expires_at = ?, updated_at = ?
        WHERE id = ? AND version < ?
          AND (status != 'migrating' OR lease_expires_at IS NULL OR lease_expires_at <= ?)`,
        )
        .bind(
          ownerToken,
          checkedAt + DEMO_MIGRATION_LEASE_MS,
          checkedAt,
          DEMO_SCHEMA_STATE_ID,
          DEMO_SCHEMA_VERSION,
          checkedAt,
        )
        .run();
      if (claim.meta.changes) return "owner";
    }

    await wait(DEMO_MIGRATION_POLL_MS);
  }

  throw new Error("Demo database migration is still running. Retry the request shortly.");
}

async function renewDemoMigrationLease(db: typeof env.DB, ownerToken: string) {
  const now = Date.now();
  const renewal = await db
    .prepare(
      `UPDATE demo_schema_state SET lease_expires_at = ?, updated_at = ?
    WHERE id = ? AND version < ? AND status = 'migrating' AND owner_token = ?`,
    )
    .bind(now + DEMO_MIGRATION_LEASE_MS, now, DEMO_SCHEMA_STATE_ID, DEMO_SCHEMA_VERSION, ownerToken)
    .run();
  if (renewal.meta.changes) return;

  const state = await db
    .prepare("SELECT version FROM demo_schema_state WHERE id = ?")
    .bind(DEMO_SCHEMA_STATE_ID)
    .first<{ version: number }>();
  if (!state || state.version < DEMO_SCHEMA_VERSION) {
    throw new Error("Demo database migration ownership was lost before completion.");
  }
}

async function completeDemoMigration(db: typeof env.DB, ownerToken: string) {
  const now = Date.now();
  const completion = await db
    .prepare(
      `UPDATE demo_schema_state SET
      version = ?, status = 'ready', owner_token = NULL, lease_expires_at = NULL, updated_at = ?
    WHERE id = ? AND version < ? AND status = 'migrating' AND owner_token = ?`,
    )
    .bind(DEMO_SCHEMA_VERSION, now, DEMO_SCHEMA_STATE_ID, DEMO_SCHEMA_VERSION, ownerToken)
    .run();
  if (completion.meta.changes) return;

  const state = await db
    .prepare("SELECT version FROM demo_schema_state WHERE id = ?")
    .bind(DEMO_SCHEMA_STATE_ID)
    .first<{ version: number }>();
  if (!state || state.version < DEMO_SCHEMA_VERSION) {
    throw new Error("Demo database migration could not be marked complete.");
  }
}

async function releaseFailedDemoMigration(db: typeof env.DB, ownerToken: string) {
  try {
    await db
      .prepare(
        `UPDATE demo_schema_state SET
        status = 'ready', owner_token = NULL, lease_expires_at = NULL, updated_at = ?
      WHERE id = ? AND version < ? AND owner_token = ?`,
      )
      .bind(Date.now(), DEMO_SCHEMA_STATE_ID, DEMO_SCHEMA_VERSION, ownerToken)
      .run();
  } catch {
    // Preserve the original migration failure. A stale lease can be reclaimed safely.
  }
}

function wait(durationMs: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, durationMs));
}

export function safeId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

/** Long random token for values nobody reads or types, such as ballot proofs. */
export function reference(prefix: string) {
  return `${prefix}-${new Date().getUTCFullYear()}-${crypto.randomUUID().replace(/-/g, "").toUpperCase()}`;
}

// Human-facing references are short enough to read aloud and copy by hand. The
// alphabet leaves out the characters people confuse (0 and O, 1, I and L).
const REFERENCE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const REFERENCE_GROUP_LENGTH = 4;

export function referenceCode(groups = 2) {
  const length = groups * REFERENCE_GROUP_LENGTH;
  // Bytes at or above the largest multiple of the alphabet size are discarded,
  // so every character is equally likely.
  const unbiased = 256 - (256 % REFERENCE_ALPHABET.length);
  let characters = "";
  while (characters.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (byte < unbiased && characters.length < length)
        characters += REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length];
    }
  }
  return (characters.match(new RegExp(`.{${REFERENCE_GROUP_LENGTH}}`, "g")) ?? [characters]).join("-");
}

const REFERENCE_COLUMNS = {
  demo_membership_applications: "reference_number",
  demo_activation_requests: "reference_number",
  demo_privacy_requests: "reference_number",
  demo_contributions: "transaction_reference",
  demo_poll_receipts: "receipt_code",
  demo_members: "membership_number",
} as const;

/**
 * Short reference, such as APL-QA-7K3M-9XQ2 for an application, that is not yet used in its table.
 * The column's UNIQUE constraint remains the final guard against a race.
 */
export async function uniqueReference(
  prefix: string,
  table: keyof typeof REFERENCE_COLUMNS,
  options: { groups?: number; preferred?: string } = {},
) {
  const db = await ensureDemoTables();
  const column = REFERENCE_COLUMNS[table];
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidate =
      attempt === 0 && options.preferred
        ? options.preferred
        : `${prefix}-${referenceCode(options.groups ?? 2)}`;
    const taken = await db
      .prepare(`SELECT 1 AS taken FROM ${table} WHERE ${column} = ? LIMIT 1`)
      .bind(candidate)
      .first();
    if (!taken) return candidate;
  }
  throw new Error("No free reference could be generated.");
}

async function applyRuntimeMigrations(db: typeof env.DB) {
  const addMissingColumns = async (table: string, columns: Record<string, string>) => {
    const info = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
    const existing = new Set(info.results.map((column) => column.name));
    for (const [name, definition] of Object.entries(columns)) {
      if (existing.has(name)) continue;
      try {
        await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`).run();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!/duplicate column name/i.test(message)) throw error;
      }
    }
  };

  await addMissingColumns("demo_membership_applications", {
    decision_token: "TEXT",
    assigned_point_id: "TEXT",
  });
  await addMissingColumns("demo_members", { activation_email: "TEXT", local_point_id: "TEXT" });
  await addMissingColumns("demo_activation_requests", {
    user_id: "TEXT",
    claim_email: "TEXT",
    review_reason: "TEXT",
    review_token: "TEXT",
  });
  await addMissingColumns("demo_polls", { results_released_at: "INTEGER", creator_user_id: "TEXT" });
  await addMissingColumns("demo_poll_eligibility", { consumption_token: "TEXT" });
  await addMissingColumns("demo_poll_votes", { voter_user_id: "TEXT" });
  await detachSecretBallotsFromVoters(db);
  await addMissingColumns("demo_content_items", {
    surface: "TEXT NOT NULL DEFAULT 'resources'",
    body: "TEXT NOT NULL DEFAULT ''",
    target_unit_id: "TEXT NOT NULL DEFAULT 'national'",
  });
  await addMissingColumns("demo_content_versions", { target_unit_id: "TEXT NOT NULL DEFAULT 'national'" });
  // What a notice is about (an event, a poll, an idea or a privacy request), so it can open that item.
  await addMissingColumns("demo_notifications", {
    target_unit_id: "TEXT",
    target_type: "TEXT",
    target_id: "TEXT",
  });
  // The reply the coordinator wrote when an idea was answered or closed; the member reads it.
  await addMissingColumns("demo_suggestions", { response_text: "TEXT", responded_at: "INTEGER" });
  await addMissingColumns("demo_admin_events", {
    description: "TEXT NOT NULL DEFAULT ''",
    location: "TEXT NOT NULL DEFAULT 'Prishtinë'",
    target_unit_id: "TEXT NOT NULL DEFAULT 'national'",
    // Why an event was cancelled, as its registrants were told; written only by the cancellation.
    cancel_reason: "TEXT",
  });
  await addMissingColumns("demo_campaign_tests", {
    body: "TEXT NOT NULL DEFAULT ''",
    target_unit_id: "TEXT NOT NULL DEFAULT 'national'",
  });
  const migrationTime = Date.now();
  await db.batch([
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_activations_user_created ON demo_activation_requests(user_id, created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_poll_eligibility_user_poll ON demo_poll_eligibility(user_id, poll_id)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_events_status_visibility_date ON demo_admin_events(status, visibility, event_date)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_content_surface_status_updated ON demo_content_items(surface, status, updated_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_content_target_status_updated ON demo_content_items(target_unit_id, status, updated_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_members_center_status_updated ON demo_members(local_center_id, status, updated_at DESC, id DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_members_point_status_updated ON demo_members(local_point_id, status, updated_at DESC, id DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_applications_point_status_submitted ON demo_membership_applications(assigned_point_id, status, submitted_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_events_target_status_date ON demo_admin_events(target_unit_id, status, event_date)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_org_parent_order ON demo_organization_units(parent_id, sort_order)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_suggestions_center_updated ON demo_suggestions(local_center_id, updated_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_rsvps_event_status_created ON demo_rsvps(event_id, status, created_at, id)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_audit_actor_created ON demo_audit_logs(actor_user_id, created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_auth_accounts_status_created ON demo_auth_accounts(status, created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_auth_accounts_created ON demo_auth_accounts(created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_auth_rate_limits_updated ON demo_auth_rate_limits(updated_at)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_auth_sessions_user_expires ON demo_auth_sessions(user_id, expires_at DESC)",
    ),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_demo_auth_sessions_expires ON demo_auth_sessions(expires_at)"),
    // Paths the API reads on every portal or console load.
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_notifications_user_created ON demo_notifications(user_id, created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_privacy_user_created ON demo_privacy_requests(user_id, created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_privacy_created ON demo_privacy_requests(created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_volunteer_user_updated ON demo_volunteer_interests(user_id, updated_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_contributions_created ON demo_contributions(created_at DESC)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_activations_member_status ON demo_activation_requests(member_number, status)",
    ),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_content_versions_status_content ON demo_content_versions(status, content_id, version DESC)",
    ),
    db.prepare(`UPDATE demo_content_versions SET target_unit_id = COALESCE(
      (SELECT target_unit_id FROM demo_content_items i WHERE i.id = demo_content_versions.content_id),
      target_unit_id, 'national')`),
    // Early demo ballots reused the member receipt as the ballot proof. Rekey only
    // those secret votes so the receipt table can no longer reveal their choice.
    db.prepare(`UPDATE demo_poll_votes SET
        ballot_receipt_hash = 'LEGACY-REKEYED-' || id, voter_user_id = NULL
      WHERE EXISTS (
        SELECT 1 FROM demo_polls p
        JOIN demo_poll_receipts r ON r.poll_id = demo_poll_votes.poll_id
        WHERE p.id = demo_poll_votes.poll_id AND p.ballot_type = 'secret'
          AND r.receipt_code = demo_poll_votes.ballot_receipt_hash
      )`),
    // A missing legacy creator cannot satisfy the two-person release rule. Archive
    // and close the poll, then use a non-login sentinel so an auditor must still
    // explicitly release its results; no results are silently published.
    db
      .prepare(
        `UPDATE demo_polls SET
        status = 'archived',
        closes_at = CASE WHEN closes_at > ? THEN ? ELSE closes_at END,
        creator_user_id = 'legacy-unattributed-' || id,
        updated_at = ?
      WHERE id != 'poll-civic-priority' AND result_visibility = 'after_audit'
        AND results_released_at IS NULL AND creator_user_id IS NULL`,
      )
      .bind(migrationTime, migrationTime, migrationTime),
    db.prepare(
      "UPDATE demo_members SET activation_email = 'arta.berisha@demo.example.com' WHERE id = 'member-seed-1' AND activation_email IS NULL",
    ),
    db.prepare(
      "UPDATE demo_members SET activation_email = 'besnik.rexha@demo.example.com' WHERE id = 'member-seed-2' AND activation_email IS NULL",
    ),
    db.prepare(
      "UPDATE demo_members SET activation_email = 'lira.dervishi@demo.example.com' WHERE id = 'member-seed-3' AND activation_email IS NULL",
    ),
    db.prepare(
      `UPDATE demo_polls SET audience_rule_json = '{"audience":"center","centerId":"center-prishtina"}', creator_user_id = COALESCE(creator_user_id, 'seed-admin') WHERE id = 'poll-civic-priority'`,
    ),
    db.prepare(
      "UPDATE demo_membership_applications SET reference_number = replace(reference_number, 'VV-DEMO-', 'VV-QA-') WHERE reference_number LIKE 'VV-DEMO-%'",
    ),
    db.prepare(
      "UPDATE demo_members SET membership_number = replace(membership_number, 'VV-DEMO-', 'VV-QA-') WHERE membership_number LIKE 'VV-DEMO-%'",
    ),
    db.prepare(
      "UPDATE demo_activation_requests SET reference_number = replace(reference_number, 'ACT-DEMO-', 'ACT-QA-') WHERE reference_number LIKE 'ACT-DEMO-%'",
    ),
    db.prepare(
      "UPDATE demo_privacy_requests SET reference_number = replace(reference_number, 'PRIV-DEMO-', 'PRIV-QA-') WHERE reference_number LIKE 'PRIV-DEMO-%'",
    ),
    db.prepare(
      "UPDATE demo_polls SET description = 'Votim QA për të provuar një konsultim të brendshëm. Nuk është zgjedhje statutore.' WHERE id = 'poll-civic-priority'",
    ),
    db.prepare(
      "UPDATE demo_contributions SET transaction_reference = replace(transaction_reference, 'DEMO-', 'QA-'), provider_reference = CASE WHEN provider_reference = 'DEMO-NO-PAYMENT' THEN 'QA-NO-PAYMENT' ELSE provider_reference END WHERE transaction_reference LIKE 'DEMO-%' OR provider_reference = 'DEMO-NO-PAYMENT'",
    ),
    // The seeded public forum inherited the wall-clock moment when the seed ran.
    // Re-anchor it to 16:00 UTC (18:00 in Kosovo during summer time) on its day;
    // idempotent, and only touches the known seed record.
    db.prepare(
      "UPDATE demo_admin_events SET event_date = (event_date / 86400000) * 86400000 + 57600000 WHERE id = 'event-admin-forum' AND event_date % 86400000 != 57600000",
    ),
  ]);
  // The fictional people of an earlier activity pack carried numbered names; they get the pack's names now.
  await renameNumberedQaPeople(db);
}

// A secret ballot must not be traceable to its voter by anyone who can read
// the database. Three traces existed: the ballot carried the same millisecond
// as the voter's eligibility, receipt and audit entry; the table kept ballots
// in arrival order; and fixture ballots shared a counter with their receipts.
// The rebuild stores ballots by a fresh random identifier and proof, drops the
// time of secret ballots (the poll's opening time stands in for it) and keeps
// identified ballots as they are. It runs once: afterwards the table is
// declared WITHOUT ROWID. No snapshot is taken first, because a copy of the
// old table would preserve exactly the link being removed.
async function detachSecretBallotsFromVoters(db: typeof env.DB) {
  const table = await db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'demo_poll_votes'")
    .first<{ sql: string }>();
  if (!table || /WITHOUT\s+ROWID/i.test(table.sql)) return;
  await db.batch([
    db.prepare("DROP TABLE IF EXISTS demo_poll_votes_rebuilt"),
    db.prepare(`CREATE TABLE demo_poll_votes_rebuilt (
      id TEXT PRIMARY KEY, poll_id TEXT NOT NULL, option_id TEXT NOT NULL, ballot_receipt_hash TEXT NOT NULL UNIQUE,
      voter_user_id TEXT, cast_at INTEGER NOT NULL
    ) WITHOUT ROWID`),
    db.prepare(`INSERT INTO demo_poll_votes_rebuilt (id, poll_id, option_id, ballot_receipt_hash, voter_user_id, cast_at)
      SELECT
        CASE WHEN p.ballot_type = 'identified' THEN v.id ELSE 'ballot-' || lower(hex(randomblob(16))) END,
        v.poll_id, v.option_id,
        CASE WHEN p.ballot_type = 'identified' THEN v.ballot_receipt_hash ELSE 'BALLOT-PROOF-' || upper(hex(randomblob(16))) END,
        CASE WHEN p.ballot_type = 'identified' THEN v.voter_user_id ELSE NULL END,
        CASE WHEN p.ballot_type = 'identified' THEN v.cast_at ELSE COALESCE(p.opens_at, 0) END
      FROM demo_poll_votes v LEFT JOIN demo_polls p ON p.id = v.poll_id`),
    db.prepare("DROP TABLE demo_poll_votes"),
    db.prepare("ALTER TABLE demo_poll_votes_rebuilt RENAME TO demo_poll_votes"),
    db.prepare(
      "CREATE INDEX IF NOT EXISTS idx_demo_poll_votes_poll_option ON demo_poll_votes(poll_id, option_id)",
    ),
  ]);
}

export async function audit(
  action: string,
  targetType: string,
  targetId: string,
  metadata: Record<string, unknown> = {},
  actorUserId = DEMO_USER_ID,
) {
  const db = await ensureDemoTables();
  await db
    .prepare(
      `INSERT INTO demo_audit_logs (id, actor_user_id, action, target_type, target_id, safe_metadata_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(safeId("audit"), actorUserId, action, targetType, targetId, JSON.stringify(metadata), Date.now())
    .run();
}
