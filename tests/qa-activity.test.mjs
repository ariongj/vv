import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { seedQaActivity, ACTIVITY_PACK } from "../lib/qa-activity.mjs";
import { DEMO_CENTERS } from "../lib/organization.ts";

test("admin distinguishes drafts from closed polls and keeps draft counts hidden", async () => {
  const source = await readFile(new URL("../app/admin/VotingAdmin.tsx", import.meta.url), "utf8");
  assert.match(source, /const closed = poll\.status === "closed"/);
  assert.match(source, /if \(poll\.status === "draft"\) return \{ label: "Draft, pa votim"/);
  assert.match(source, /const countsVisible = closed &&/);
});

test("activity pack is connected, scoped, additive and persistent without creating login identities", async () => {
  const old = process.env.VV_DATA_PATH;
  process.env.VV_DATA_PATH = path.join(await mkdtemp(path.join(tmpdir(), "vv-activity-")), "data.sqlite");
  const { env } = await import(`../lib/node-cloudflare-env.ts?activity=${Date.now()}`);
  const db = env.DB;
  try {
    const source = await readFile(new URL("../lib/demo-db.ts", import.meta.url), "utf8");
    for (const match of source.matchAll(/db\.prepare\(`(CREATE TABLE IF NOT EXISTS[\s\S]*?)`\)/g))
      await db.prepare(match[1]).run();
    await db.prepare("INSERT INTO demo_population_counters VALUES ('population-national',0,0,0,0,0)").run();
    // Existing user-controlled content must stay untouched.
    await db
      .prepare(
        "INSERT INTO demo_admin_events VALUES ('keep','Keep existing',1,'public',5,'Keep description','Keep place','national','draft',1,1)",
      )
      .run();
    await Promise.all([seedQaActivity(db, DEMO_CENTERS), seedQaActivity(db, DEMO_CENTERS)]);
    const count = async (table) => Number((await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first()).n);
    assert.equal(await count("demo_membership_applications"), 72);
    assert.equal(await count("demo_members"), 48);
    assert.equal(await count("demo_auth_accounts"), 0);
    assert.equal(await count("demo_admin_events"), 17);
    assert.equal(await count("demo_polls"), 6);
    assert.equal(await count("demo_content_items"), 12);
    assert.equal(await count("demo_suggestions"), 20);
    assert.equal(
      (await db.prepare("SELECT title FROM demo_admin_events WHERE id='keep'").first()).title,
      "Keep existing",
    );
    assert.equal(
      (
        await db
          .prepare(
            "SELECT COUNT(*) AS n FROM demo_rsvps r LEFT JOIN demo_admin_events e ON r.event_id=e.id WHERE e.id IS NULL",
          )
          .first()
      ).n,
      0,
    );
    assert.equal(
      (
        await db
          .prepare(
            "SELECT COUNT(*) AS n FROM demo_poll_votes v LEFT JOIN demo_poll_options o ON v.option_id=o.id AND v.poll_id=o.poll_id WHERE o.id IS NULL OR v.voter_user_id IS NOT NULL",
          )
          .first()
      ).n,
      0,
    );
    assert.equal(
      (
        await db
          .prepare(
            "SELECT COUNT(*) AS n FROM demo_notifications n JOIN demo_application_profiles p ON n.user_id=p.auth_user_id JOIN demo_membership_applications a ON p.application_id=a.id WHERE n.target_unit_id!=a.assigned_center_id",
          )
          .first()
      ).n,
      0,
    );
    assert.equal(
      (
        await db
          .prepare(
            "SELECT COUNT(*) AS n FROM demo_campaign_tests c WHERE recipient_count != (SELECT COUNT(*) FROM demo_notifications n WHERE n.id LIKE c.id || '-%')",
          )
          .first()
      ).n,
      0,
    );
    assert.equal(
      (
        await db
          .prepare(
            "SELECT COUNT(*) AS n FROM demo_poll_votes v JOIN demo_polls p ON p.id=v.poll_id WHERE p.status!='closed'",
          )
          .first()
      ).n,
      0,
    );
    assert.equal(
      (await db.prepare("SELECT demo_member_total FROM demo_population_counters").first()).demo_member_total,
      48,
    );
    const event = ACTIVITY_PACK + "-event-1";
    await db
      .prepare("UPDATE demo_admin_events SET title=? WHERE id=?")
      .bind("Editor kept this title", event)
      .run();
    db.close();
    await seedQaActivity(db, DEMO_CENTERS);
    assert.equal(
      (await db.prepare("SELECT title FROM demo_admin_events WHERE id=?").bind(event).first()).title,
      "Editor kept this title",
    );
    assert.equal(await count("demo_members"), 48);
    assert.equal((await db.prepare("PRAGMA integrity_check").first()).integrity_check, "ok");
  } finally {
    db.close();
    if (old === undefined) delete process.env.VV_DATA_PATH;
    else process.env.VV_DATA_PATH = old;
  }
});
