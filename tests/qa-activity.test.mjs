import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";
import {
  seedQaActivity,
  renameNumberedQaPeople,
  ACTIVITY_PACK,
  QA_PERSON_MARKER,
  qaPersonName,
} from "../lib/qa-activity.mjs";
import { DEMO_CENTERS } from "../lib/organization.ts";

function loadRules() {
  const source = readFileSync(new URL("../app/api/demo/rules.ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  new Function("module", "exports", code)(compiled, compiled.exports);
  return compiled.exports;
}

test("the pack's fictional people have names without numbers that read as test data", () => {
  const { personNameError } = loadRules();
  const names = Array.from({ length: 72 }, (_, index) => qaPersonName(index));
  const full = names.map(({ firstName, lastName }) => `${firstName} ${lastName}`);
  assert.equal(new Set(full).size, 72, "every fictional person has a name of their own");
  for (const { firstName, lastName } of names) {
    assert.doesNotMatch(`${firstName} ${lastName}`, /\d/, "a name holds no digit");
    assert.ok(lastName.endsWith(` - ${QA_PERSON_MARKER}`), "the surname carries the test-data marker");
    // A name someone could type into the forms: the person-name rule accepts it.
    assert.equal(personNameError(firstName, "Emri"), null, firstName);
    assert.equal(personNameError(lastName, "Mbiemri"), null, lastName);
  }
});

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
    assert.equal(
      (
        await db
          .prepare(
            "SELECT COUNT(*) AS n FROM demo_application_profiles WHERE first_name GLOB '*[0-9]*' OR last_name GLOB '*[0-9]*'",
          )
          .first()
      ).n,
      0,
      "no fictional person is named by a number",
    );
    assert.deepEqual(
      {
        ...(await db
          .prepare("SELECT first_name, last_name FROM demo_members WHERE id = ?")
          .bind(`${ACTIVITY_PACK}-member-001`)
          .first()),
      },
      { first_name: qaPersonName(0).firstName, last_name: qaPersonName(0).lastName },
    );
    // A person still named the earlier pack's way gets the pack's name, profile and member alike; running the
    // rename again changes nothing and adds no row.
    for (const [table, column, id] of [
      ["demo_application_profiles", "application_id", `${ACTIVITY_PACK}-application-002`],
      ["demo_members", "id", `${ACTIVITY_PACK}-member-002`],
    ])
      await db
        .prepare(
          `UPDATE ${table} SET first_name = 'Testues 002', last_name = 'Fiktiv QA' WHERE ${column} = ?`,
        )
        .bind(id)
        .run();
    await renameNumberedQaPeople(db);
    await renameNumberedQaPeople(db);
    for (const [table, column, id] of [
      ["demo_application_profiles", "application_id", `${ACTIVITY_PACK}-application-002`],
      ["demo_members", "id", `${ACTIVITY_PACK}-member-002`],
    ])
      assert.deepEqual(
        {
          ...(await db
            .prepare(`SELECT first_name, last_name FROM ${table} WHERE ${column} = ?`)
            .bind(id)
            .first()),
        },
        { first_name: qaPersonName(1).firstName, last_name: qaPersonName(1).lastName },
        table,
      );
    assert.equal(await count("demo_application_profiles"), 72);
    assert.equal(await count("demo_members"), 48);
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
