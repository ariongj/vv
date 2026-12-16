import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { startDataLayer, temporaryDatabasePath } from "./support/data-layer.mjs";

const SCHEMA_VERSION = 14;

const scalar = async (db, sql, ...bindings) => {
  const row = await db
    .prepare(sql)
    .bind(...bindings)
    .first();
  return row ? Object.values(row)[0] : undefined;
};

test("the SQLite file is opened for durable, concurrent, owner-only use", async () => {
  const file = await temporaryDatabasePath("pragmas");
  const { db } = await startDataLayer(file);
  try {
    assert.equal(await scalar(db, "PRAGMA journal_mode"), "wal");
    assert.equal(await scalar(db, "PRAGMA foreign_keys"), 1);
    // FULL: an acknowledged write survives a power cut.
    assert.equal(await scalar(db, "PRAGMA synchronous"), 2);
    assert.equal(await scalar(db, "PRAGMA busy_timeout"), 5000);
    assert.equal(await scalar(db, "PRAGMA secure_delete"), 1);
    assert.equal(await scalar(db, "PRAGMA trusted_schema"), 0);
    await db.prepare("CREATE TABLE probe (value TEXT)").run();
    await db.prepare("INSERT INTO probe VALUES ('row')").run();
    if (process.platform !== "win32") {
      const files = readdirSync(path.dirname(file)).filter((name) => name.startsWith("qa.sqlite"));
      assert.ok(files.includes("qa.sqlite-wal"), "the write-ahead log exists while the file is open");
      for (const name of files)
        assert.equal(statSync(path.join(path.dirname(file), name)).mode & 0o077, 0, `${name} is private`);
    }
  } finally {
    db.close();
  }
});

test(
  "stopping the server with a signal closes the database cleanly",
  { skip: process.platform === "win32" },
  async () => {
    const file = await temporaryDatabasePath("shutdown");
    const adapter = new URL("../lib/node-cloudflare-env.ts", import.meta.url).href;
    const child = spawn(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `const { env } = await import(${JSON.stringify(adapter)});
       await env.DB.prepare("CREATE TABLE kept (value TEXT)").run();
       await env.DB.prepare("INSERT INTO kept VALUES ('written before the signal')").run();
       console.log("ready");
       setInterval(() => {}, 1000);`,
      ],
      { env: { ...process.env, VV_DATA_PATH: file }, stdio: ["ignore", "pipe", "ignore"] },
    );
    await new Promise((resolve, reject) => {
      child.stdout.on("data", (chunk) => String(chunk).includes("ready") && resolve());
      child.once("exit", () => reject(new Error("the server ended before it was ready")));
    });
    assert.ok(existsSync(`${file}-wal`), "the write-ahead log exists while the server runs");
    const ended = new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
    child.kill("SIGTERM");
    assert.deepEqual(await ended, { code: null, signal: "SIGTERM" }, "the process still ends by the signal");
    // A clean close folds the log into the database file and removes it.
    assert.ok(!existsSync(`${file}-wal`), "nothing is left in the write-ahead log");
    const reopened = new DatabaseSync(file, { readOnly: true });
    try {
      assert.equal(reopened.prepare("SELECT value FROM kept").get().value, "written before the signal");
    } finally {
      reopened.close();
    }
  },
);

test("a batch takes effect completely or not at all and reports the real cause", async () => {
  const file = await temporaryDatabasePath("batch");
  const { db } = await startDataLayer(file);
  try {
    await db.prepare("CREATE TABLE ledger (id TEXT PRIMARY KEY, amount INTEGER NOT NULL)").run();
    await db.prepare("INSERT INTO ledger VALUES ('existing', 5)").run();
    await assert.rejects(
      db.batch([
        db.prepare("INSERT INTO ledger VALUES ('first', 1)"),
        db.prepare("UPDATE ledger SET amount = amount + 100 WHERE id = 'existing'"),
        db.prepare("INSERT INTO ledger VALUES ('existing', 9)"),
        db.prepare("INSERT INTO ledger VALUES ('never', 1)"),
      ]),
      /UNIQUE constraint failed: ledger\.id/,
    );
    assert.deepEqual((await db.prepare("SELECT id, amount FROM ledger ORDER BY id").all()).results, [
      { id: "existing", amount: 5 },
    ]);
    // A statement that cannot even be compiled fails the same way.
    await assert.rejects(
      db.batch([
        db.prepare("INSERT INTO ledger VALUES ('second', 2)"),
        db.prepare("INSERT INTO missing VALUES (1)"),
      ]),
      /no such table: missing/,
    );
    assert.equal(await scalar(db, "SELECT COUNT(*) FROM ledger"), 1);
    // The connection is not left inside a transaction: the next batch commits.
    const results = await db.batch([
      db.prepare("INSERT INTO ledger VALUES (?, ?)").bind("after", 3),
      db.prepare("SELECT COUNT(*) AS rows FROM ledger"),
    ]);
    assert.equal(results[0].meta.changes, 1);
    assert.equal(results[1].results[0].rows, 2);
    // Parallel batches never interleave their statements.
    await db
      .prepare("CREATE TABLE tally (id INTEGER PRIMARY KEY CHECK (id = 1), total INTEGER NOT NULL)")
      .run();
    await db.prepare("INSERT INTO tally VALUES (1, 0)").run();
    await Promise.all(
      Array.from({ length: 40 }, () =>
        db.batch([
          db.prepare("UPDATE tally SET total = total + 1 WHERE id = 1"),
          db.prepare("UPDATE tally SET total = total + 1 WHERE id = 1"),
        ]),
      ),
    );
    assert.equal(await scalar(db, "SELECT total FROM tally"), 80);
    // A page that only reads is one snapshot and does not wait for a writer:
    // another connection holds the write lock with an uncommitted change.
    const writer = new DatabaseSync(file);
    try {
      writer.exec("PRAGMA busy_timeout = 0; BEGIN IMMEDIATE; UPDATE tally SET total = 999 WHERE id = 1");
      const started = performance.now();
      const [total, rows] = await db.batch([
        db.prepare("SELECT total FROM tally WHERE id = 1"),
        db.prepare("SELECT COUNT(*) AS rows FROM ledger"),
      ]);
      assert.ok(performance.now() - started < 1000, "the read did not queue behind the writer");
      assert.equal(total.results[0].total, 80, "uncommitted changes are not visible");
      assert.equal(rows.results[0].rows, 2);
      writer.exec("ROLLBACK");
    } finally {
      writer.close();
    }
  } finally {
    db.close();
  }
});

test("compiled statements are reused without mixing up bindings or growing without bound", async () => {
  const file = await temporaryDatabasePath("statements");
  const { db } = await startDataLayer(file);
  try {
    await db
      .prepare("CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT, flag INTEGER, missing TEXT)")
      .run();
    const insert = db.prepare("INSERT INTO notes (id, body, flag, missing) VALUES (?, ?, ?, ?)");
    await Promise.all(
      Array.from({ length: 50 }, (_, id) => insert.bind(id, `body-${id}`, id % 2 === 0, undefined).run()),
    );
    const select = db.prepare("SELECT body, flag, missing FROM notes WHERE id = ?");
    const [even, odd] = await Promise.all([select.bind(4).first(), select.bind(7).first()]);
    assert.deepEqual(even, { body: "body-4", flag: 1, missing: null });
    assert.deepEqual(odd, { body: "body-7", flag: 0, missing: null });
    assert.equal(await select.bind(4).first("body"), "body-4");
    assert.equal(await select.bind(999).first(), null);
    // Far more distinct statements than the cache keeps.
    for (let value = 0; value < 600; value += 1)
      assert.equal(await scalar(db, `SELECT ${value} + ? AS total`, 1), value + 1);
    assert.equal(await scalar(db, "SELECT COUNT(*) FROM notes"), 50);
    // Statements compiled before a close work again on the reopened file.
    db.close();
    assert.equal(await select.bind(7).first("body"), "body-7");
  } finally {
    db.close();
  }
});

test("a new database reaches the current schema once and later starts change nothing", async () => {
  const file = await temporaryDatabasePath("fresh");
  const first = await startDataLayer(file);
  let counts;
  try {
    // Parallel first requests share one migration.
    const [db] = await Promise.all([
      first.ensureDemoTables(),
      first.ensureDemoTables(),
      first.ensureDemoTables(),
    ]);
    assert.deepEqual(await db.prepare("SELECT version, status, owner_token FROM demo_schema_state").first(), {
      version: SCHEMA_VERSION,
      status: "ready",
      owner_token: null,
    });
    assert.equal(await scalar(db, "PRAGMA integrity_check"), "ok");
    assert.deepEqual((await db.prepare("PRAGMA foreign_key_check").all()).results, []);
    // A cancelled event keeps the reason its registrants were told.
    assert.ok(
      (await db.prepare("PRAGMA table_info(demo_admin_events)").all()).results.some(
        (column) => column.name === "cancel_reason",
      ),
    );
    // A notice names the item it is about, so it can open that item.
    const noticeColumns = (await db.prepare("PRAGMA table_info(demo_notifications)").all()).results.map(
      (column) => column.name,
    );
    for (const column of ["target_unit_id", "target_type", "target_id"])
      assert.ok(noticeColumns.includes(column), column);
    const tables = (
      await db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'demo_%' ORDER BY name")
        .all()
    ).results.map((row) => row.name);
    counts = {};
    for (const table of tables) counts[table] = await scalar(db, `SELECT COUNT(*) FROM ${table}`);
    assert.ok(counts.demo_polls > 0 && counts.demo_poll_votes > 0);
    // The queries the API runs most are answered from an index.
    const plan = async (sql, ...bindings) =>
      (
        await db
          .prepare(`EXPLAIN QUERY PLAN ${sql}`)
          .bind(...bindings)
          .all()
      ).results
        .map((row) => row.detail)
        .join(" | ");
    for (const [sql, ...bindings] of [
      ["SELECT id FROM demo_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20", "u"],
      ["SELECT id FROM demo_privacy_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 20", "u"],
      ["SELECT id FROM demo_privacy_requests ORDER BY created_at DESC LIMIT 20"],
      ["SELECT id FROM demo_contributions ORDER BY created_at DESC LIMIT 20"],
      ["SELECT id FROM demo_activation_requests WHERE member_number = ? AND status = 'pending'", "m"],
      ["SELECT COUNT(*) FROM demo_poll_votes WHERE poll_id = ? AND option_id = ?", "p", "o"],
      ["SELECT id FROM demo_poll_eligibility WHERE user_id = ? AND poll_id = ?", "u", "p"],
    ]) {
      const detail = await plan(sql, ...bindings);
      assert.match(detail, /USING (COVERING )?INDEX|USING PRIMARY KEY/, `${sql} -> ${detail}`);
      assert.doesNotMatch(detail, /USE TEMP B-TREE/, `${sql} -> ${detail}`);
    }
  } finally {
    first.db.close();
  }

  const second = await startDataLayer(file);
  try {
    const db = await second.ensureDemoTables();
    const updatedAt = await scalar(db, "SELECT updated_at FROM demo_schema_state");
    for (const [table, rows] of Object.entries(counts))
      assert.equal(await scalar(db, `SELECT COUNT(*) FROM ${table}`), rows, table);
    await second.ensureDemoTables();
    assert.equal(await scalar(db, "SELECT updated_at FROM demo_schema_state"), updatedAt);
    // No upgrade happened, so no snapshot of the file was written.
    assert.deepEqual(
      readdirSync(path.dirname(file)).filter((name) => name.includes(".pre-")),
      [],
    );
  } finally {
    second.db.close();
  }
});

test("secret ballots cannot be matched to voters by time, order or identifier", async () => {
  const file = await temporaryDatabasePath("secret-ballot");
  const layer = await startDataLayer(file);
  try {
    const db = await layer.ensureDemoTables();
    assert.match(
      await scalar(db, "SELECT sql FROM sqlite_master WHERE name = 'demo_poll_votes'"),
      /WITHOUT ROWID/,
      "ballots are not stored in arrival order",
    );
    await assert.rejects(db.prepare("SELECT rowid FROM demo_poll_votes LIMIT 1").first(), /no such column/);
    const secret = "JOIN demo_polls p ON p.id = v.poll_id AND p.ballot_type = 'secret'";
    assert.ok((await scalar(db, `SELECT COUNT(*) FROM demo_poll_votes v ${secret}`)) > 0);
    assert.equal(
      await scalar(db, `SELECT COUNT(*) FROM demo_poll_votes v ${secret} WHERE v.voter_user_id IS NOT NULL`),
      0,
    );
    assert.equal(
      await scalar(
        db,
        `SELECT COUNT(*) FROM demo_poll_votes v ${secret}
         JOIN demo_poll_eligibility e ON e.poll_id = v.poll_id AND e.consumed_at = v.cast_at`,
      ),
      0,
      "ballot time equals no voter's participation time",
    );
    assert.equal(
      await scalar(
        db,
        `SELECT COUNT(*) FROM demo_poll_votes v ${secret}
         JOIN demo_poll_receipts r ON r.poll_id = v.poll_id
          AND (r.created_at = v.cast_at OR r.receipt_code = v.ballot_receipt_hash)`,
      ),
      0,
      "ballot matches no receipt",
    );
    assert.equal(
      await scalar(db, `SELECT COUNT(*) FROM demo_poll_votes v ${secret} WHERE v.cast_at != p.opens_at`),
      0,
      "every secret ballot carries the poll's opening time",
    );
    // Fixture voters and fixture ballots do not share a counter.
    const trailing = (value) => String(value).match(/(\d+)$/)?.[1];
    const voters = (
      await db
        .prepare(
          `SELECT e.poll_id, e.id FROM demo_poll_eligibility e JOIN demo_polls p ON p.id = e.poll_id
           WHERE p.ballot_type = 'secret' AND e.consumed_at IS NOT NULL`,
        )
        .all()
    ).results;
    const ballots = (
      await db.prepare(`SELECT v.poll_id, v.id, v.option_id FROM demo_poll_votes v ${secret}`).all()
    ).results;
    const optionsBehindSuffix = new Map();
    for (const ballot of ballots) {
      const key = `${ballot.poll_id}:${trailing(ballot.id)}`;
      optionsBehindSuffix.set(key, (optionsBehindSuffix.get(key) ?? new Set()).add(ballot.option_id));
    }
    const pollsWithChoice = new Set(
      ballots
        .filter((a) => ballots.some((b) => b.poll_id === a.poll_id && b.option_id !== a.option_id))
        .map((b) => b.poll_id),
    );
    assert.ok(pollsWithChoice.size > 0);
    for (const voter of voters.filter((row) => pollsWithChoice.has(row.poll_id))) {
      const options = optionsBehindSuffix.get(`${voter.poll_id}:${trailing(voter.id)}`);
      assert.ok(!options || options.size > 1, `${voter.id} points at one ballot`);
    }
  } finally {
    layer.db.close();
  }
});

test("upgrading an older database removes the link between voters and secret ballots", async () => {
  const file = await temporaryDatabasePath("ballot-upgrade");
  const seeded = await startDataLayer(file);
  await seeded.ensureDemoTables();
  seeded.db.close();

  // Put the ballot table back into the shape the previous schema version left
  // behind: arrival order kept, and each ballot stamped with the same instant
  // as the voter's participation record, receipt and audit entry.
  const old = new DatabaseSync(file);
  const before = {};
  let identifiedBallot;
  try {
    old.exec(`
      CREATE TABLE previous_votes (
        id TEXT PRIMARY KEY, poll_id TEXT NOT NULL, option_id TEXT NOT NULL, ballot_receipt_hash TEXT NOT NULL UNIQUE,
        voter_user_id TEXT, cast_at INTEGER NOT NULL
      );
      INSERT INTO previous_votes SELECT * FROM demo_poll_votes;
      DROP TABLE demo_poll_votes;
      ALTER TABLE previous_votes RENAME TO demo_poll_votes;
      CREATE INDEX idx_demo_poll_votes_poll_option ON demo_poll_votes(poll_id, option_id);
      INSERT INTO demo_polls (id, title, description, audience_rule_json, ballot_type, result_visibility, allow_abstain,
        status, opens_at, closes_at, created_at, updated_at)
      VALUES ('poll-upgrade-secret', 'Votim i fshehtë', 'Skenar testimi', '{}', 'secret', 'after_close', 1, 'open', 1000, 9000, 1000, 1000),
             ('poll-upgrade-open', 'Votim i hapur', 'Skenar testimi', '{}', 'identified', 'after_close', 1, 'open', 1000, 9000, 1000, 1000);
      INSERT INTO demo_poll_options VALUES ('upgrade-yes', 'poll-upgrade-secret', 'Po', 0), ('upgrade-no', 'poll-upgrade-secret', 'Jo', 1),
        ('upgrade-open-yes', 'poll-upgrade-open', 'Po', 0);
    `);
    const voter = old.prepare(
      "INSERT INTO demo_poll_eligibility (id, poll_id, user_id, eligible_at, consumed_at) VALUES (?, 'poll-upgrade-secret', ?, 1000, ?)",
    );
    const ballot = old.prepare(
      "INSERT INTO demo_poll_votes (id, poll_id, option_id, ballot_receipt_hash, voter_user_id, cast_at) VALUES (?, 'poll-upgrade-secret', ?, ?, NULL, ?)",
    );
    const receipt = old.prepare(
      "INSERT INTO demo_poll_receipts (id, poll_id, user_id, receipt_code, created_at) VALUES (?, 'poll-upgrade-secret', ?, ?, ?)",
    );
    ["yes", "no", "no", "yes", "no"].forEach((choice, index) => {
      const moment = 2000 + index * 17;
      voter.run(`upgrade-eligibility-${index}`, `upgrade-voter-${index}`, moment);
      ballot.run(`upgrade-ballot-${index}`, `upgrade-${choice}`, `upgrade-proof-${index}`, moment);
      receipt.run(
        `upgrade-receipt-${index}`,
        `upgrade-voter-${index}`,
        `upgrade-receipt-code-${index}`,
        moment,
      );
    });
    old.exec(`
      INSERT INTO demo_poll_votes VALUES ('upgrade-open-ballot', 'poll-upgrade-open', 'upgrade-open-yes', 'upgrade-open-proof', 'upgrade-voter-0', 4242);
      UPDATE demo_schema_state SET version = 7;
    `);
    const linked = old
      .prepare(
        `SELECT e.user_id, v.option_id FROM demo_poll_eligibility e
         JOIN demo_poll_votes v ON v.poll_id = e.poll_id AND v.cast_at = e.consumed_at
         WHERE e.poll_id = 'poll-upgrade-secret' ORDER BY e.user_id`,
      )
      .all();
    assert.equal(linked.length, 5, "the older layout really exposes each voter's choice");
    for (const row of old
      .prepare(
        "SELECT poll_id, option_id, COUNT(*) AS votes FROM demo_poll_votes GROUP BY poll_id, option_id",
      )
      .all())
      before[`${row.poll_id}:${row.option_id}`] = row.votes;
    identifiedBallot = {
      ...old.prepare("SELECT * FROM demo_poll_votes WHERE id = 'upgrade-open-ballot'").get(),
    };
  } finally {
    old.close();
  }

  const upgraded = await startDataLayer(file);
  try {
    const db = await upgraded.ensureDemoTables();
    assert.equal(await scalar(db, "SELECT version FROM demo_schema_state"), SCHEMA_VERSION);
    assert.match(
      await scalar(db, "SELECT sql FROM sqlite_master WHERE name = 'demo_poll_votes'"),
      /WITHOUT ROWID/,
    );
    const after = {};
    for (const row of (
      await db
        .prepare(
          "SELECT poll_id, option_id, COUNT(*) AS votes FROM demo_poll_votes GROUP BY poll_id, option_id",
        )
        .all()
    ).results)
      after[`${row.poll_id}:${row.option_id}`] = row.votes;
    assert.deepEqual(after, before, "every tally is unchanged");
    const ballots = (
      await db
        .prepare(
          "SELECT id, ballot_receipt_hash, voter_user_id, cast_at FROM demo_poll_votes WHERE poll_id = 'poll-upgrade-secret'",
        )
        .all()
    ).results;
    assert.equal(ballots.length, 5);
    for (const row of ballots) {
      assert.match(row.id, /^ballot-[0-9a-f]{32}$/);
      assert.match(row.ballot_receipt_hash, /^BALLOT-PROOF-[0-9A-F]{32}$/);
      assert.equal(row.voter_user_id, null);
      assert.equal(row.cast_at, 1000);
    }
    assert.equal(new Set(ballots.map((row) => row.id)).size, 5);
    assert.equal(
      await scalar(
        db,
        `SELECT COUNT(*) FROM demo_poll_eligibility e
         JOIN demo_poll_votes v ON v.poll_id = e.poll_id AND v.cast_at = e.consumed_at
         JOIN demo_polls p ON p.id = v.poll_id AND p.ballot_type = 'secret'`,
      ),
      0,
    );
    // Participation itself is kept: who voted stays known, what they chose does not.
    assert.equal(
      await scalar(
        db,
        "SELECT COUNT(*) FROM demo_poll_eligibility WHERE poll_id = 'poll-upgrade-secret' AND consumed_at IS NOT NULL",
      ),
      5,
    );
    assert.equal(
      await scalar(db, "SELECT COUNT(*) FROM demo_poll_receipts WHERE poll_id = 'poll-upgrade-secret'"),
      5,
    );
    // Identified ballots are records of a named vote and stay exactly as cast.
    assert.deepEqual(
      await db.prepare("SELECT * FROM demo_poll_votes WHERE id = 'upgrade-open-ballot'").first(),
      identifiedBallot,
    );
    assert.equal(await scalar(db, "PRAGMA integrity_check"), "ok");
    // A copy of the old table would keep the link, so the upgrade leaves none.
    const directory = path.dirname(file);
    assert.deepEqual(
      readdirSync(directory).filter((name) => name.includes(".pre-")),
      [],
    );
    assert.equal(
      await scalar(db, "SELECT COUNT(*) FROM sqlite_master WHERE name = 'demo_poll_votes_rebuilt'"),
      0,
    );
  } finally {
    upgraded.db.close();
  }
});

test("human-facing references are short, unambiguous and checked against the table", async () => {
  const file = await temporaryDatabasePath("references");
  const layer = await startDataLayer(file);
  try {
    const db = await layer.ensureDemoTables();
    const seen = new Set();
    for (let attempt = 0; attempt < 400; attempt += 1) {
      const code = layer.referenceCode();
      assert.match(code, /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
      seen.add(code);
    }
    assert.equal(seen.size, 400);
    assert.match(layer.referenceCode(3), /^[2-9A-HJKMNP-Z]{4}(-[2-9A-HJKMNP-Z]{4}){2}$/);
    const fresh = await layer.uniqueReference("APL-QA", "demo_membership_applications");
    assert.match(fresh, /^APL-QA-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    assert.ok(fresh.length <= 16);
    const taken = await scalar(db, "SELECT membership_number FROM demo_members LIMIT 1");
    assert.ok(taken);
    const replacement = await layer.uniqueReference("VV-QA-M", "demo_members", { preferred: taken });
    assert.notEqual(replacement, taken);
    assert.match(replacement, /^VV-QA-M-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    assert.equal(
      await layer.uniqueReference("VV-QA-M", "demo_members", { preferred: "VV-QA-M-FREE2345" }),
      "VV-QA-M-FREE2345",
    );
  } finally {
    layer.db.close();
  }
});

test("an older database's numbered fictional people are renamed once, without duplicates or lost edits", async () => {
  const file = await temporaryDatabasePath("qa-people");
  const seeded = await startDataLayer(file);
  await seeded.ensureDemoTables();
  seeded.db.close();

  // Put the activity pack's people back the way an earlier version of the pack named them, as a database
  // filled before this schema version holds them. One of them was renamed by hand since then.
  const pack = "qa-activity-v27-application-";
  const old = new DatabaseSync(file);
  let counts;
  try {
    old.exec(`
      UPDATE demo_application_profiles SET first_name = 'Testues ' || substr(application_id, -3), last_name = 'Fiktiv QA'
        WHERE application_id LIKE '${pack}%';
      UPDATE demo_members SET first_name = 'Testues ' || substr(application_id, -3), last_name = 'Fiktiv QA'
        WHERE application_id LIKE '${pack}%';
      UPDATE demo_application_profiles SET first_name = 'Teuta', last_name = 'Ndryshuar Me Dorë'
        WHERE application_id = '${pack}005';
      UPDATE demo_schema_state SET version = ${SCHEMA_VERSION - 1};
    `);
    assert.equal(
      old
        .prepare("SELECT COUNT(*) AS n FROM demo_application_profiles WHERE first_name LIKE 'Testues %'")
        .get().n,
      71,
    );
    counts = {
      profiles: old.prepare("SELECT COUNT(*) AS n FROM demo_application_profiles").get().n,
      members: old.prepare("SELECT COUNT(*) AS n FROM demo_members").get().n,
    };
  } finally {
    old.close();
  }

  const upgraded = await startDataLayer(file);
  try {
    const db = await upgraded.ensureDemoTables();
    assert.equal(await scalar(db, "SELECT version FROM demo_schema_state"), SCHEMA_VERSION);
    assert.equal(await scalar(db, "SELECT COUNT(*) FROM demo_application_profiles"), counts.profiles);
    assert.equal(await scalar(db, "SELECT COUNT(*) FROM demo_members"), counts.members);
    const people = (
      await db
        .prepare(
          `SELECT 'profile' AS kind, application_id, first_name, last_name FROM demo_application_profiles
           WHERE application_id LIKE ? UNION ALL
           SELECT 'member', application_id, first_name, last_name FROM demo_members WHERE application_id LIKE ?`,
        )
        .bind(`${pack}%`, `${pack}%`)
        .all()
    ).results;
    assert.equal(people.length, 72 + 48);
    for (const person of people) {
      assert.doesNotMatch(`${person.first_name} ${person.last_name}`, /\d/, JSON.stringify(person));
      if (person.kind === "profile" && person.application_id === `${pack}005`) continue;
      assert.match(person.last_name, / - Fiktiv QA$/, JSON.stringify(person));
    }
    assert.deepEqual(
      await db
        .prepare("SELECT first_name, last_name FROM demo_application_profiles WHERE application_id = ?")
        .bind(`${pack}005`)
        .first(),
      { first_name: "Teuta", last_name: "Ndryshuar Me Dorë" },
      "a name edited by hand stays as it is",
    );
    // A profile and its member carry the same name.
    assert.equal(
      await scalar(
        db,
        `SELECT COUNT(*) FROM demo_members m JOIN demo_application_profiles p ON p.application_id = m.application_id
         WHERE m.application_id LIKE ? AND m.application_id != ? AND (m.first_name != p.first_name OR m.last_name != p.last_name)`,
        `${pack}%`,
        `${pack}005`,
      ),
      0,
    );
  } finally {
    upgraded.db.close();
  }

  const restarted = await startDataLayer(file);
  try {
    const db = await restarted.ensureDemoTables();
    assert.equal(await scalar(db, "SELECT COUNT(*) FROM demo_application_profiles"), counts.profiles);
    assert.equal(await scalar(db, "SELECT COUNT(*) FROM demo_members"), counts.members);
    assert.equal(
      await scalar(db, "SELECT COUNT(*) FROM demo_application_profiles WHERE first_name LIKE 'Testues %'"),
      0,
    );
  } finally {
    restarted.db.close();
  }
});

test("a database left by schema version 12 gains the new columns and the public site's items once, and keeps every row", async () => {
  const file = await temporaryDatabasePath("schema-12-upgrade");
  const version12 = path.join(path.dirname(file), "version-12.sqlite");
  const seeded = await startDataLayer(file);
  const pack = seeded.PUBLIC_SITE_PACK;
  await seeded.ensureDemoTables();
  seeded.db.close();

  // Put the file back into the shape schema version 12 leaves, the version the live QA deployment runs: the same
  // tables and indexes, no reason kept on a cancelled event, no item named by a notice, and none of the public
  // site's items or its marker. Rows are added the way that version writes them: a meeting cancelled with its
  // registrant still on it, and the notice they were sent.
  const old = new DatabaseSync(file);
  let pages;
  try {
    const removed = (sql) => old.prepare(sql).run().changes;
    pages = {
      demo_content_versions: removed(
        "DELETE FROM demo_content_versions WHERE content_id LIKE 'public-notice-%'",
      ),
      demo_content_items: removed("DELETE FROM demo_content_items WHERE id LIKE 'public-notice-%'"),
      demo_admin_events: removed("DELETE FROM demo_admin_events WHERE id LIKE 'public-event-%'"),
      demo_audit_logs: removed("DELETE FROM demo_audit_logs WHERE id LIKE 'public-site-%'"),
    };
    assert.ok(pages.demo_content_items > 0 && pages.demo_admin_events > 0);
    assert.equal(pages.demo_audit_logs, 1);
    old.exec(`
      UPDATE demo_admin_events SET description = '' WHERE id = 'event-admin-forum';
      ALTER TABLE demo_admin_events DROP COLUMN cancel_reason;
      ALTER TABLE demo_notifications DROP COLUMN target_type;
      ALTER TABLE demo_notifications DROP COLUMN target_id;
      INSERT INTO demo_admin_events (id, title, event_date, visibility, capacity, description, location, target_unit_id, status, created_at, updated_at)
      VALUES ('event-v12-cancelled', 'Takim i anuluar QA', 9000, 'members', 20, '', 'Prishtinë', 'center-prishtina', 'cancelled', 1000, 2000);
      INSERT INTO demo_rsvps (id, event_id, user_id, status, created_at, updated_at)
      VALUES ('rsvp-v12-cancelled', 'event-v12-cancelled', 'v12-member', 'going', 1500, 1500);
      INSERT INTO demo_notifications (id, user_id, notification_type, title, body, target_unit_id, created_at, read_at)
      VALUES ('notification-v12-cancelled', 'v12-member', 'Ngjarje', 'Ngjarja u anulua: Takim i anuluar QA',
        'Salla nuk është e lirë atë ditë.', 'center-prishtina', 2000, NULL);
      UPDATE demo_schema_state SET version = 12;
    `);
    old.prepare("VACUUM INTO ?").run(version12);
  } finally {
    old.close();
  }

  // Every row of the version-12 file, found again by its primary key: what was added, and which of its old
  // columns now hold something else.
  const sinceVersion12 = () => {
    const check = new DatabaseSync(file, { readOnly: true });
    try {
      check.prepare("ATTACH DATABASE ? AS v12").run(version12);
      const tables = check
        .prepare(
          "SELECT name FROM v12.sqlite_master WHERE type = 'table' AND name LIKE 'demo_%' ORDER BY name",
        )
        .all()
        .map((row) => row.name);
      const added = {};
      const changed = [];
      for (const table of tables) {
        const columns = check.prepare(`PRAGMA v12.table_info(${table})`).all();
        const keys = columns.filter((column) => column.pk > 0).map((column) => `"${column.name}"`);
        assert.ok(keys.length, `${table} has a primary key`);
        const same = keys.map((key) => `n.${key} = o.${key}`).join(" AND ");
        const rows = (schema) => check.prepare(`SELECT COUNT(*) AS n FROM ${schema}.${table}`).get().n;
        assert.equal(
          check
            .prepare(
              `SELECT COUNT(*) AS n FROM v12.${table} o WHERE NOT EXISTS (SELECT 1 FROM main.${table} n WHERE ${same})`,
            )
            .get().n,
          0,
          `${table} keeps every row`,
        );
        if (rows("main") !== rows("v12")) added[table] = rows("main") - rows("v12");
        for (const { name } of columns)
          for (const row of check
            .prepare(
              `SELECT ${keys.map((key) => `o.${key}`).join(" || '/' || ")} AS id FROM v12.${table} o
               JOIN main.${table} n ON ${same} WHERE n."${name}" IS NOT o."${name}"`,
            )
            .all())
            changed.push(`${table}.${name} ${row.id}`);
      }
      return { added, changed: changed.sort() };
    } finally {
      check.close();
    }
  };
  // The upgrade adds the public site's items and nothing else, and changes only what it is for.
  const expected = {
    added: pages,
    changed: [
      // The earlier seeded forum is public and gets the description the events page shows.
      "demo_admin_events.description event-admin-forum",
      // The counters are counted again on every upgrade.
      "demo_population_counters.updated_at population-national",
      "demo_schema_state.updated_at demo-schema",
      "demo_schema_state.version demo-schema",
    ],
  };

  const upgraded = await startDataLayer(file);
  try {
    const db = await upgraded.ensureDemoTables();
    assert.equal(await scalar(db, "SELECT version FROM demo_schema_state"), SCHEMA_VERSION);
    const columnsOf = async (table) =>
      (await db.prepare(`PRAGMA table_info(${table})`).all()).results.map((column) => column.name);
    assert.ok((await columnsOf("demo_admin_events")).includes("cancel_reason"));
    for (const column of ["target_unit_id", "target_type", "target_id"])
      assert.ok((await columnsOf("demo_notifications")).includes(column), column);
    // What version 12 never stored stays unknown rather than invented: no reason, no item to open.
    assert.deepEqual(
      await db
        .prepare("SELECT status, cancel_reason FROM demo_admin_events WHERE id = 'event-v12-cancelled'")
        .first(),
      { status: "cancelled", cancel_reason: null },
    );
    assert.deepEqual(
      await db
        .prepare(
          "SELECT target_type, target_id FROM demo_notifications WHERE id = 'notification-v12-cancelled'",
        )
        .first(),
      { target_type: null, target_id: null },
    );
    assert.equal(await scalar(db, "SELECT COUNT(*) FROM demo_audit_logs WHERE id = ?", pack), 1);
    assert.equal(await scalar(db, "PRAGMA integrity_check"), "ok");
  } finally {
    upgraded.db.close();
  }
  assert.deepEqual(sinceVersion12(), expected);

  // Later starts add nothing: the public site's items are there once.
  const restarted = await startDataLayer(file);
  try {
    await restarted.ensureDemoTables();
    await restarted.ensureDemoTables();
  } finally {
    restarted.db.close();
  }
  assert.deepEqual(sinceVersion12(), expected);
});
