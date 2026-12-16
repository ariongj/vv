import assert from "node:assert/strict";
import test from "node:test";
import { startPublicSite, temporaryDatabasePath } from "./support/data-layer.mjs";

const SAMPLE_TEXT = "Tekst shembull me të dhëna fiktive.";

const scalar = async (db, sql, ...bindings) => {
  const row = await db
    .prepare(sql)
    .bind(...bindings)
    .first();
  return row ? Object.values(row)[0] : undefined;
};

/** A content item with one version, written the way the console writes it. */
async function addContent(
  db,
  id,
  { status = "published", surface = "public", target = "national", language = "sq", at = Date.now() } = {},
) {
  await db.batch([
    db
      .prepare(
        `INSERT INTO demo_content_items (id, title, language, status, surface, body, target_unit_id, version, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'Përmbajtje provuese e mjaftueshme.', ?, 1, ?, ?)`,
      )
      .bind(id, `Titull ${id}`, language, status, surface, target, at, at),
    db
      .prepare(
        `INSERT INTO demo_content_versions (id, content_id, version, title, language, surface, body, target_unit_id, status, created_at)
        VALUES (?, ?, 1, ?, ?, ?, 'Përmbajtje provuese e mjaftueshme.', ?, ?, ?)`,
      )
      .bind(`${id}-v1`, id, `Titull ${id}`, language, surface, target, status, at),
  ]);
}

test("the public pages find fictional notices and future events on a new database", async () => {
  const file = await temporaryDatabasePath("public-site");
  const layer = await startPublicSite(file);
  try {
    const { site, db } = layer;
    const events = await site.publicEvents();
    const seeded = events.filter((event) => event.id.startsWith("public-event-"));
    assert.ok(seeded.length > 0, "the public site has upcoming events of its own");
    for (const event of events) {
      assert.ok(event.event_date > Date.now(), `${event.id} lies ahead`);
      assert.equal(event.target_unit_id, "national");
      assert.ok(event.capacity > 0 && event.location && event.description, event.id);
      assert.match(event.description, /fiktiv/, `${event.id} says it is not a real event`);
    }
    // The public page lists only national events, so none of them reads as a Centre's own meeting.
    for (const event of seeded)
      assert.doesNotMatch(`${event.title} ${event.description}`, /^Qendra |në Qendrën /);
    assert.deepEqual(
      events.map((event) => event.event_date),
      events.map((event) => event.event_date).sort((a, b) => a - b),
      "soonest first",
    );

    const notices = await site.publicNotices();
    assert.deepEqual(notices.language, { requested: "sq", resolved: "sq", fallback: false });
    const ours = notices.items.filter((notice) => notice.id.startsWith("public-notice-"));
    assert.ok(ours.length > 0, "the public site has notices of its own");
    for (const notice of ours) {
      assert.equal(notice.language, "sq");
      assert.equal(notice.surface, "public");
      assert.ok(notice.body.endsWith(SAMPLE_TEXT), `${notice.id} says it is sample text`);
      // Only what the portal does: it shows no sessions or history of changes, and no team writes to
      // volunteers in particular.
      assert.doesNotMatch(notice.body, /seanc|historinë e ndryshimeve|i shkruan brenda portalit/, notice.id);
    }
    assert.deepEqual(
      notices.items.map((notice) => notice.updated_at),
      notices.items.map((notice) => notice.updated_at).sort((a, b) => b - a),
      "newest first",
    );
    assert.deepEqual(await site.publicNotice(ours[0].id), ours[0]);
    // A language without notices falls back to Albanian and says so, as the API always did.
    assert.equal((await site.publicNotices("sr")).language.fallback, true);

    // Drafts, withdrawn notices, member content and a Centre's own public content stay off the public pages.
    await addContent(db, "content-draft", { status: "draft" });
    await addContent(db, "content-withdrawn", { status: "withdrawn" });
    await addContent(db, "content-members", { surface: "member" });
    await addContent(db, "content-centre", { target: "center-prishtina" });
    await addContent(db, "content-live");
    const listed = (await site.publicNotices()).items.map((notice) => notice.id);
    assert.ok(listed.includes("content-live"));
    for (const id of ["content-draft", "content-withdrawn", "content-members", "content-centre"]) {
      assert.ok(!listed.includes(id), id);
      assert.equal(await site.publicNotice(id), null, id);
    }
    for (const id of ["nope", "", "a b", "x".repeat(121), "<b>x</b>"])
      assert.equal(await site.publicNotice(id), null, JSON.stringify(id));
    // A new draft of a published notice leaves the published version on the page.
    await db
      .prepare(
        `INSERT INTO demo_content_versions (id, content_id, version, title, language, surface, body, target_unit_id, status, created_at)
        VALUES ('content-live-v2', 'content-live', 2, 'Draft i ri', 'sq', 'public', 'Tekst i ri i padorëzuar.', 'national', 'draft', ?)`,
      )
      .bind(Date.now())
      .run();
    assert.equal((await site.publicNotice("content-live")).version, 1);

    // Events for members only, of a Centre, in the past or not published stay off the public pages.
    const later = Date.now() + 5 * 86_400_000;
    for (const [id, visibility, target, status, date] of [
      ["event-members", "members", "national", "published", later],
      ["event-centre", "public", "center-prishtina", "published", later],
      ["event-past", "public", "national", "published", Date.now() - 86_400_000],
      ["event-draft", "public", "national", "draft", later],
      ["event-cancelled", "public", "national", "cancelled", later],
    ])
      await db
        .prepare(
          `INSERT INTO demo_admin_events (id, title, event_date, visibility, capacity, description, location, target_unit_id, status, created_at, updated_at)
          VALUES (?, ?, ?, ?, 10, 'Përshkrim', 'Prishtinë', ?, ?, 0, 0)`,
        )
        .bind(id, id, date, visibility, target, status)
        .run();
    const shown = (await site.publicEvents()).map((event) => event.id);
    for (const id of ["event-members", "event-centre", "event-past", "event-draft", "event-cancelled"])
      assert.ok(!shown.includes(id), id);
  } finally {
    layer.db.close();
  }
});

test("a database filled before the public site gets its items once, on its next start", async () => {
  const file = await temporaryDatabasePath("public-site-upgrade");
  const first = await startPublicSite(file);
  const pack = first.PUBLIC_SITE_PACK;
  const packRows = async (db) => ({
    notices: await scalar(
      db,
      "SELECT COUNT(*) FROM demo_content_versions WHERE content_id LIKE 'public-notice-%'",
    ),
    events: await scalar(db, "SELECT COUNT(*) FROM demo_admin_events WHERE id LIKE 'public-event-%'"),
    marker: await scalar(db, "SELECT COUNT(*) FROM demo_audit_logs WHERE id = ?", pack),
  });
  let installed;
  try {
    await first.ensureDemoTables();
    installed = await packRows(first.db);
    assert.ok(installed.notices > 0 && installed.events > 0);
    assert.equal(installed.marker, 1);
    // The database as an earlier version left it: the same schema, none of the public site's items.
    await first.db.batch([
      first.db.prepare("DELETE FROM demo_content_items WHERE id LIKE 'public-notice-%'"),
      first.db.prepare("DELETE FROM demo_content_versions WHERE content_id LIKE 'public-notice-%'"),
      first.db.prepare("DELETE FROM demo_admin_events WHERE id LIKE 'public-event-%'"),
      first.db.prepare("DELETE FROM demo_audit_logs WHERE id = ?").bind(pack),
    ]);
  } finally {
    first.db.close();
  }

  const second = await startPublicSite(file);
  try {
    assert.ok((await second.site.publicEvents()).some((event) => event.id.startsWith("public-event-")));
    assert.deepEqual(await packRows(second.db), installed);
    // A coordinator's later change to a seeded item stays as it is.
    await second.db
      .prepare("UPDATE demo_admin_events SET status = 'cancelled' WHERE id = 'public-event-takim-i-hapur'")
      .run();
  } finally {
    second.db.close();
  }

  const third = await startPublicSite(file);
  try {
    await third.ensureDemoTables();
    assert.deepEqual(await packRows(third.db), installed);
    assert.equal(
      await scalar(third.db, "SELECT status FROM demo_admin_events WHERE id = 'public-event-takim-i-hapur'"),
      "cancelled",
    );
    assert.ok(
      !(await third.site.publicEvents()).some((event) => event.id === "public-event-takim-i-hapur"),
      "a cancelled event leaves the public page",
    );
  } finally {
    third.db.close();
  }
});

test("the notices page lists every published public notice, in any language, beyond the API's page", async () => {
  const file = await temporaryDatabasePath("public-site-notices");
  const layer = await startPublicSite(file);
  try {
    const { site, db } = layer;
    await layer.ensureDemoTables();
    const start = Date.now() - 60 * 60_000;
    // A notice in English and more Albanian ones than the language-matched API answers with at once.
    await addContent(db, "content-english", { language: "en", at: start });
    for (let minute = 1; minute <= 24; minute++)
      await addContent(db, `content-sq-${minute}`, { at: start + minute * 60_000 });
    const all = await site.publicNoticeList();
    assert.equal(all.more, false);
    const ids = all.items.map((notice) => notice.id);
    for (const id of ["content-english", "public-notice-privatesia"]) assert.ok(ids.includes(id), id);
    for (let minute = 1; minute <= 24; minute++) assert.ok(ids.includes(`content-sq-${minute}`), minute);
    assert.equal(all.items.find((notice) => notice.id === "content-english").language, "en");
    assert.deepEqual(
      all.items.map((notice) => notice.updated_at),
      all.items.map((notice) => notice.updated_at).sort((a, b) => b - a),
      "newest first",
    );
    // The API still answers in one language, a page at a time.
    const api = await site.publicNotices();
    assert.ok(api.items.length < all.items.length);
    assert.ok(api.items.every((notice) => notice.language === "sq"));
    // A shorter list says that older notices exist beyond it.
    const short = await site.publicNoticeList(3);
    assert.deepEqual(
      short.items.map((notice) => notice.id),
      ids.slice(0, 3),
    );
    assert.equal(short.more, true);
  } finally {
    layer.db.close();
  }
});

test("a database seeded by an earlier pack takes the current wording where nobody changed it", async () => {
  const file = await temporaryDatabasePath("public-site-wording");
  const first = await startPublicSite(file);
  const pack = first.PUBLIC_SITE_PACK;
  const eventTitle = (db, id) => scalar(db, "SELECT title FROM demo_admin_events WHERE id = ?", id);
  let current;
  try {
    await first.ensureDemoTables();
    current = {
      notice: await first.site.publicNotice("public-notice-vullnetarizmi"),
      event: await eventTitle(first.db, "public-event-takim-i-hapur"),
    };
    const db = first.db;
    await db.batch([
      // The wording of an earlier pack, on items nobody has touched since.
      db.prepare(
        "UPDATE demo_content_items SET body = 'Tekst i vjetër.' WHERE id = 'public-notice-vullnetarizmi'",
      ),
      db.prepare(
        "UPDATE demo_content_versions SET body = 'Tekst i vjetër.' WHERE content_id = 'public-notice-vullnetarizmi'",
      ),
      db.prepare(
        "UPDATE demo_admin_events SET title = 'Titull i vjetër' WHERE id = 'public-event-takim-i-hapur'",
      ),
      // Items a coordinator changed since: every change moves updated_at.
      db.prepare(
        "UPDATE demo_content_items SET body = 'Teksti i koordinatorit.', updated_at = updated_at + 1 WHERE id = 'public-notice-privatesia'",
      ),
      db.prepare(
        "UPDATE demo_content_versions SET body = 'Teksti i koordinatorit.' WHERE content_id = 'public-notice-privatesia'",
      ),
      db.prepare(
        "UPDATE demo_admin_events SET title = 'Titulli i koordinatorit', updated_at = updated_at + 1 WHERE id = 'public-event-dita-e-vullnetareve'",
      ),
      // The marker of the current pack is not there yet.
      db.prepare("DELETE FROM demo_audit_logs WHERE id = ?").bind(pack),
    ]);
  } finally {
    first.db.close();
  }

  const second = await startPublicSite(file);
  try {
    const { site, db } = second;
    await second.ensureDemoTables();
    assert.deepEqual(await site.publicNotice("public-notice-vullnetarizmi"), current.notice);
    assert.equal(
      await scalar(db, "SELECT body FROM demo_content_items WHERE id = 'public-notice-vullnetarizmi'"),
      current.notice.body,
    );
    assert.equal(await eventTitle(db, "public-event-takim-i-hapur"), current.event);
    assert.equal((await site.publicNotice("public-notice-privatesia")).body, "Teksti i koordinatorit.");
    assert.equal(await eventTitle(db, "public-event-dita-e-vullnetareve"), "Titulli i koordinatorit");
    assert.equal(await scalar(db, "SELECT COUNT(*) FROM demo_audit_logs WHERE id = ?", pack), 1);
    assert.equal(
      await scalar(
        db,
        "SELECT COUNT(*) FROM demo_content_versions WHERE content_id = 'public-notice-vullnetarizmi'",
      ),
      1,
      "no item is added twice",
    );
  } finally {
    second.db.close();
  }
});
