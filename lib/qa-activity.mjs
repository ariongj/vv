// Deliberately fictional, additive QA fixtures. No passwords, real identities or providers.
export const ACTIVITY_PACK = "qa-activity-v27";
const DAY = 86400000;
const BASE = Date.UTC(2026, 8, 13, 16);
const fixture = (kind, n) => `${ACTIVITY_PACK}-${kind}-${n}`;

// Fictional people get a first name and a surname from these fixed lists, combined without numbers, and the
// surname carries the marker that says they are test data. Every name passes the person-name rule a form applies.
const FIRST_NAMES = [
  "Arbër",
  "Blerta",
  "Dardan",
  "Elira",
  "Fisnik",
  "Gresa",
  "Ilir",
  "Jehona",
  "Kushtrim",
  "Lirie",
  "Mentor",
  "Njomza",
];
const SURNAMES = ["Bajrami", "Dushku", "Kryeziu", "Mehmeti", "Shala", "Tafa"];
export const QA_PERSON_MARKER = "Fiktiv QA";
/** The name of the pack's fictional person at this position: distinct for every one of the pack's people. */
export function qaPersonName(index) {
  return {
    firstName: FIRST_NAMES[index % FIRST_NAMES.length],
    lastName: `${SURNAMES[Math.floor(index / FIRST_NAMES.length) % SURNAMES.length]} - ${QA_PERSON_MARKER}`,
  };
}
const PACK_PEOPLE = 72;

/**
 * Databases filled by an earlier version of the pack call its people "Testues 001" and so on. Their rows are
 * found by the pack's application ids and renamed, profile and member alike, only while they still carry the
 * numbered name: a name someone has since edited stays as it is, and running this again changes nothing.
 */
export async function renameNumberedQaPeople(db) {
  const statements = [];
  for (let i = 0; i < PACK_PEOPLE; i++) {
    const n = String(i + 1).padStart(3, "0"),
      app = fixture("application", n),
      { firstName, lastName } = qaPersonName(i);
    for (const table of ["demo_application_profiles", "demo_members"])
      statements.push(
        db
          .prepare(
            `UPDATE ${table} SET first_name = ?, last_name = ? WHERE application_id = ? AND first_name = ? AND last_name = ?`,
          )
          // The earlier pack's surname as it was written then, whatever the marker says now.
          .bind(firstName, lastName, app, `Testues ${n}`, "Fiktiv QA"),
      );
  }
  for (let i = 0; i < statements.length; i += 60) await db.batch(statements.slice(i, i + 60));
}

export async function seedQaActivity(db, centers) {
  if (await db.prepare("SELECT id FROM demo_audit_logs WHERE id = ?").bind(ACTIVITY_PACK).first()) return;
  const statements = [];
  const add = (sql, ...values) => statements.push(db.prepare(sql).bind(...values));
  const insert = (table, row) =>
    add(
      `INSERT OR IGNORE INTO ${table} (${Object.keys(row).join(",")}) VALUES (${Object.keys(row)
        .map(() => "?")
        .join(",")})`,
      ...Object.values(row),
    );
  const people = [];
  // 72 applications, including 48 approved fictional profiles and 24 review cases.
  for (let i = 0; i < PACK_PEOPLE; i++) {
    const center = centers[i % centers.length],
      point = center.points[Math.floor(i / centers.length) % center.points.length];
    const n = String(i + 1).padStart(3, "0"),
      user = fixture("person", n),
      app = fixture("application", n),
      { firstName, lastName } = qaPersonName(i);
    const status =
      i < 48 ? "approved" : ["submitted", "local_review", "additional_information_requested"][i % 3];
    const created = BASE - (40 - (i % 28)) * DAY,
      updated = created + DAY;
    insert("demo_membership_applications", {
      id: app,
      reference_number: `VV-QA-V27-${n}`,
      status,
      assigned_center_id: center.id,
      assigned_point_id: point.id,
      safe_demo_payload: JSON.stringify({
        demoOnly: true,
        fixturePack: ACTIVITY_PACK,
        municipality: center.municipality,
        voluntaryContribution: 0,
      }),
      submitted_at: created,
      created_at: created,
      updated_at: updated,
    });
    insert("demo_application_profiles", {
      application_id: app,
      auth_user_id: user,
      first_name: firstName,
      last_name: lastName,
      birth_date: "1995-01-15",
      municipality: center.municipality,
      address: "Adresë fiktive për testim",
      country: "Kosovë",
      phone: "",
      preferred_language: "Shqip",
      personal_number_masked: null,
      created_at: created,
      updated_at: updated,
    });
    insert("demo_application_status_history", {
      id: fixture("history", n),
      application_id: app,
      from_status: null,
      to_status: status,
      public_reason: "Skenar fiktiv për demonstrimin e rrjedhës së shqyrtimit.",
      actor_user_id: ACTIVITY_PACK,
      created_at: updated,
    });
    if (status === "approved") {
      people.push({ user, center, point, index: i });
      insert("demo_members", {
        id: fixture("member", n),
        application_id: app,
        membership_number: `VV-QA-V27-M${n}`,
        first_name: firstName,
        last_name: lastName,
        local_center_id: center.id,
        local_point_id: point.id,
        activation_email: null,
        status: "active",
        joined_at: updated,
        updated_at: updated,
      });
      insert("demo_member_preferences", {
        user_id: user,
        channels_json: '{"email":false,"sms":false,"phone":false,"push":false}',
        mfa_enabled: 0,
        created_at: created,
        updated_at: updated,
      });
    }
  }
  const events = [];
  const themes = [
    [
      "Takimi mujor i Qendrës",
      "Rendi i ditës: përmbledhje e kërkesave, kalendari i takimeve dhe ndarja e detyrave të testimit.",
    ],
    [
      "Punëtori për përdorimin e portalit",
      "Ushtrim me llogari QA: aplikimi, njoftimet, regjistrimi në ngjarje dhe kërkesa për korrigjim.",
    ],
    [
      "Mbledhja e koordinatorëve të Pikave",
      "Rishikim i orareve, sallave dhe nevojave të qasshmërisë. Procesverbali përgatitet pas takimit.",
    ],
  ];
  for (let i = 0; i < 16; i++) {
    const center = centers[i % centers.length],
      kind = i % 3,
      draft = i >= 14,
      past = i >= 10 && i < 14;
    const id = fixture("event", i + 1),
      time = BASE + (past ? -(i - 8) : i + 2) * DAY;
    const target = i < 2 ? "national" : i % 4 === 3 ? center.points[0].id : center.id;
    const visibility = i < 2 ? "public" : "members";
    insert("demo_admin_events", {
      id,
      title: `[QA] ${themes[kind][0]} · ${center.municipality}`,
      description: `AKTIVITET FIKTIV PËR TESTIM. ${themes[kind][1]} Nuk është ftesë për ngjarje reale.`,
      location: `Salla QA · ${center.municipality} (vend fiktiv)`,
      event_date: time,
      visibility,
      capacity: 30 + i * 5,
      target_unit_id: target,
      status: draft ? "draft" : "published",
      created_at: BASE - 20 * DAY + i * 3600000,
      updated_at: BASE - 4 * DAY + i * 3600000,
    });
    events.push({ id, target, draft });
    if (!draft)
      people
        .filter((p) => target === "national" || target === p.center.id || target === p.point.id)
        .slice(0, i < 2 ? 22 : 5)
        .forEach((p, j) =>
          insert("demo_rsvps", {
            id: fixture("rsvp", `${i}-${j}`),
            event_id: id,
            user_id: p.user,
            status: j === 4 ? "cancelled" : "going",
            created_at: BASE - 3 * DAY + j * 60000,
            updated_at: BASE - 2 * DAY + j * 60000,
          }),
        );
  }
  const pollSpecs = [
    ["Cili orar përshtatet për takimet QA?", null, ["Pas orës 17:00", "Të shtunën paradite", "Takim online"]],
    ["Cilën pjesë të portalit ta testojmë më tej?", centers[0].id, ["Aplikimin", "Ngjarjet", "Njoftimet"]],
    ["Formati i punëtorisë së radhës", centers[1].id, ["Në sallë", "Online", "Format i kombinuar"]],
    ["Vlerësimi i udhëzuesit të përdorimit", null, ["I qartë", "Kërkon shembuj", "Kërkon rishkrim"]],
    ["Përgatitja e sallës për punëtori", centers[0].id, ["Projektor", "Materiale të shtypura", "Të dyja"]],
    ["Tema e sesionit orientues", centers[2].id, ["Profili", "Privatësia", "Kalendari"]],
  ];
  pollSpecs.forEach(([title, center, options], i) => {
    const id = fixture("poll", i + 1),
      closed = i === 3 || i === 4,
      draft = i === 5;
    const opens = BASE - (closed ? 20 : 1) * DAY,
      closes = BASE + (closed ? -5 : 30 + i) * DAY;
    insert("demo_polls", {
      id,
      title: `[QA] ${title}`,
      description:
        "Konsultim fiktiv për demonstrim. Përgjigjet e shembullit janë sintetike, jo qëndrime apo vota reale të anëtarëve.",
      audience_rule_json: JSON.stringify({
        audience: center ? "center" : "all_active",
        centerId: center,
        eligibilityFrozenAt: BASE,
        fixturePack: ACTIVITY_PACK,
      }),
      ballot_type: "secret",
      result_visibility: "after_close",
      allow_abstain: 1,
      status: draft ? "draft" : closed ? "closed" : "open",
      opens_at: opens,
      closes_at: closes,
      creator_user_id: ACTIVITY_PACK,
      created_at: BASE - (10 - i) * DAY,
      updated_at: BASE,
    });
    [...options, "Abstenoj"].forEach((label, j) =>
      insert("demo_poll_options", {
        id: fixture("option", `${i + 1}-${j + 1}`),
        poll_id: id,
        label,
        position: j + 1,
      }),
    );
    if (draft) return;
    // Synthetic ballots are numbered per option, never per voter, and carry the
    // poll's opening time: like real secret ballots they cannot be matched to
    // an eligibility or receipt row.
    const ballotsPerOption = options.map(() => 0);
    people
      .filter((p) => !center || p.center.id === center)
      .forEach((p, j) => {
        const voted = closed && j % 5 !== 0;
        insert("demo_poll_eligibility", {
          id: fixture("eligible", `${i}-${p.index}`),
          poll_id: id,
          user_id: p.user,
          eligible_at: opens,
          consumed_at: voted ? closes - DAY : null,
        });
        if (voted) {
          const choice = j % options.length,
            ballot = `${i}-${choice + 1}-${(ballotsPerOption[choice] += 1)}`;
          insert("demo_poll_votes", {
            id: fixture("ballot", ballot),
            poll_id: id,
            option_id: fixture("option", `${i + 1}-${choice + 1}`),
            ballot_receipt_hash: fixture("synthetic-proof", ballot),
            voter_user_id: null,
            cast_at: opens,
          });
          insert("demo_poll_receipts", {
            id: fixture("receipt", `${i}-${j}`),
            poll_id: id,
            user_id: p.user,
            receipt_code: `QA-FIKTIVE-V27-${i}-${j}`,
            created_at: closes - DAY,
          });
        }
      });
    // Freeze only already-active test users into new open polls, as normal creation does.
    // No invented votes, account elevation or retroactive closed-poll eligibility for them.
    if (!closed)
      add(
        `INSERT OR IGNORE INTO demo_poll_eligibility (id,poll_id,user_id,eligible_at)
      SELECT ? || user_id, ?, user_id, ? FROM (
        SELECT p.auth_user_id AS user_id FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id=p.application_id
        WHERE a.status='approved' AND (? IS NULL OR a.assigned_center_id=?)
        UNION SELECT l.user_id FROM demo_member_account_links l JOIN demo_members m ON m.id=l.member_id
        WHERE l.status='active' AND m.status='active' AND (? IS NULL OR m.local_center_id=?)
      )`,
        fixture("live-eligibility", i) + "-",
        id,
        BASE,
        center,
        center,
        center,
        center,
      );
  });
  for (let i = 0; i < 12; i++) {
    const center = centers[i % centers.length],
      id = fixture("content", i + 1),
      published = i < 10;
    const title = `[QA] ${i < 2 ? "Udhëzuesi për testuesit" : i % 2 ? "Shënime nga mbledhja" : "Përgatitja e punëtorisë"} · ${center.municipality}`;
    const body =
      i < 2
        ? "Material fiktiv: provo hyrjen, aplikimin dhe regjistrimin në një ngjarje. Mos përdor të dhëna reale. Problemin shënoje me hapat dhe rezultatin e pritur."
        : "Procesverbal fiktiv: ekipi përgatit listën e detyrave, kontrollon qasshmërinë e sallës dhe ndan udhëzuesin e përdorimit. Datat dhe vendet janë vetëm për demonstrim.";
    const row = {
      title,
      language: "sq",
      surface: "member",
      body,
      target_unit_id: i < 2 ? "national" : center.id,
      status: published ? "published" : "draft",
    };
    insert("demo_content_items", {
      id,
      ...row,
      version: 1,
      created_at: BASE - (12 - i) * DAY,
      updated_at: BASE - (12 - i) * DAY,
    });
    insert("demo_content_versions", {
      id: fixture("version", i + 1),
      content_id: id,
      version: 1,
      ...row,
      created_at: BASE - (12 - i) * DAY,
    });
  }
  people.slice(0, 20).forEach((p, i) => {
    insert("demo_suggestions", {
      id: fixture("idea", i + 1),
      user_id: p.user,
      local_center_id: p.center.id,
      category: i % 2 ? "Ngjarje" : "Portali",
      title: `[QA] ${i % 2 ? "Udhëzime për pjesëmarrjen në takim" : "Njoftim më i qartë për statusin"} · ${p.center.municipality}`,
      body_encrypted:
        "Përmbajtje fiktive: sugjerohet udhëzues i shkurtër me shembuj dhe një pikë kontakti brenda portalit.",
      status: ["submitted", "in_review", "answered"][i % 3],
      private_submission: 1,
      anonymized_publication_consent: 0,
      created_at: BASE - (18 - (i % 12)) * DAY,
      updated_at: BASE - (7 - (i % 6)) * DAY,
    });
    insert("demo_contributions", {
      id: fixture("contribution", i + 1),
      user_id: p.user,
      transaction_reference: `QA-V27-FIKTIVE-${i + 1}`,
      provider_reference: "QA-NO-PAYMENT",
      amount_cents: [500, 1200, 2000][i % 3],
      currency: "EUR",
      payment_type: "one_time",
      accounting_classification: "voluntary_contribution",
      status: "simulated",
      contributor_identified: 1,
      received_at: null,
      created_at: BASE - (20 - i) * DAY,
      updated_at: BASE - (20 - i) * DAY,
    });
  });
  // Eight in-portal communications, with counts derived from actual inserted recipients.
  centers.forEach((center, i) => {
    const campaign = fixture("campaign", i + 1),
      title = `[QA] Kalendari dhe punëtoria · ${center.municipality}`;
    const body =
      "Njoftim fiktiv për testim: hap Ngjarjet për takimin e Qendrës dhe materialet në përmbledhjen e portalit. Ky mesazh nuk njofton aktivitet real.";
    add(
      `INSERT OR IGNORE INTO demo_notifications (id,user_id,notification_type,title,body,target_unit_id,created_at,read_at)
      SELECT ? || user_id,user_id,'Njoftim QA',?,?,?, ?,NULL FROM (
        SELECT p.auth_user_id AS user_id FROM demo_application_profiles p JOIN demo_membership_applications a ON a.id=p.application_id WHERE a.status='approved' AND a.assigned_center_id=?
        UNION SELECT l.user_id FROM demo_member_account_links l JOIN demo_members m ON m.id=l.member_id WHERE l.status='active' AND m.status='active' AND m.local_center_id=?
      )`,
      campaign + "-",
      title,
      body,
      center.id,
      BASE,
      center.id,
      center.id,
    );
    add(
      `INSERT OR IGNORE INTO demo_campaign_tests (id,channel,language,title,body,target_unit_id,recipient_count,status,created_at)
      SELECT ?,'inapp','sq',?,?,?,COUNT(*),'portal_delivered',? FROM demo_notifications WHERE id LIKE ?`,
      campaign,
      title,
      body,
      center.id,
      BASE,
      campaign + "-%",
    );
  });
  insert("demo_audit_logs", {
    id: fixture("audit", "history"),
    actor_user_id: ACTIVITY_PACK,
    action: "qa.synthetic_history",
    target_type: "qa_fixture_pack",
    target_id: ACTIVITY_PACK,
    safe_metadata_json: JSON.stringify({
      demoOnly: true,
      synthetic: true,
      note: "Historical activity is illustrative, not real member actions.",
    }),
    created_at: BASE,
  });
  // Bounded batches are restart-safe. Existing fixture edits are never overwritten.
  for (let i = 0; i < statements.length; i += 60) await db.batch(statements.slice(i, i + 60));
  await db.batch([
    db
      .prepare(
        `UPDATE demo_population_counters SET application_total=(SELECT COUNT(*) FROM demo_membership_applications),application_pending=(SELECT COUNT(*) FROM demo_membership_applications WHERE status IN ('submitted','local_review','under_local_review','additional_information_requested')),demo_member_total=(SELECT COUNT(*) FROM demo_members WHERE status!='inactive'),updated_at=? WHERE id='population-national'`,
      )
      .bind(Date.now()),
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_audit_logs (id,actor_user_id,action,target_type,target_id,safe_metadata_json,created_at) VALUES (?,?,'qa.fixture_pack_installed','qa_fixture_pack',?,?,?)`,
      )
      .bind(
        ACTIVITY_PACK,
        ACTIVITY_PACK,
        ACTIVITY_PACK,
        JSON.stringify({
          demoOnly: true,
          synthetic: true,
          applications: 72,
          members: 48,
          events: 16,
          polls: 6,
          content: 12,
          suggestions: 20,
          contributions: 20,
          externalMessages: 0,
        }),
        Date.now(),
      ),
  ]);
}
