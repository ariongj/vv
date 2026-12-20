import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";

test("v25 upgrade snapshots existing requests and survives close/reopen without repeat migration", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "vv-v25-upgrade-"));
  const filename = path.join(directory, "qa.sqlite");
  const original = new DatabaseSync(filename);
  original.exec(
    "CREATE TABLE demo_schema_state (id TEXT PRIMARY KEY, version INTEGER); INSERT INTO demo_schema_state VALUES ('demo-schema', 7); CREATE TABLE demo_privacy_requests (id TEXT PRIMARY KEY, reference_number TEXT); INSERT INTO demo_privacy_requests VALUES ('existing-request', 'PRESERVE-ME');",
  );
  original.close();
  const previous = process.env.VV_DATA_PATH;
  process.env.VV_DATA_PATH = filename;
  const { env } = await import(`../lib/node-cloudflare-env.ts?v25=${Date.now()}`);
  try {
    assert.equal(
      (await env.DB.prepare("SELECT reference_number FROM demo_privacy_requests").first()).reference_number,
      "PRESERVE-ME",
    );
    await env.DB.prepare("INSERT INTO demo_privacy_request_details (request_id, details) VALUES (?, ?)")
      .bind("existing-request", "Fictional correction description")
      .run();
    env.DB.close();
    assert.equal(
      (
        await env.DB.prepare("SELECT details FROM demo_privacy_request_details WHERE request_id = ?")
          .bind("existing-request")
          .first()
      ).details,
      "Fictional correction description",
    );
    const snapshots = (await readdir(directory)).filter((name) => name.includes("pre-v25-"));
    assert.equal(snapshots.length, 1);
    const snapshot = new DatabaseSync(path.join(directory, snapshots[0]), { readOnly: true });
    try {
      assert.equal(snapshot.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
      assert.equal(
        snapshot.prepare("SELECT reference_number FROM demo_privacy_requests").get().reference_number,
        "PRESERVE-ME",
      );
      assert.equal(
        snapshot.prepare("SELECT name FROM sqlite_master WHERE name = 'demo_privacy_request_details'").get(),
        undefined,
      );
    } finally {
      snapshot.close();
    }
  } finally {
    env.DB.close();
    if (previous === undefined) delete process.env.VV_DATA_PATH;
    else process.env.VV_DATA_PATH = previous;
  }
});

test("an existing QA database receives a verified snapshot before schema v7", async () => {
  const { snapshotBeforeSessionMigration } = await import("../lib/node-cloudflare-env.ts");
  const directory = await mkdtemp(path.join(tmpdir(), "vv-backup-test-"));
  const filename = path.join(directory, "qa.sqlite");
  const database = new DatabaseSync(filename);
  database.exec(
    "CREATE TABLE demo_schema_state (id TEXT PRIMARY KEY, version INTEGER); INSERT INTO demo_schema_state VALUES ('demo-schema', 6); CREATE TABLE qa_records (value TEXT); INSERT INTO qa_records VALUES ('preserved');",
  );
  const snapshotPath = snapshotBeforeSessionMigration(database, filename);
  assert.ok(snapshotPath);
  const snapshot = new DatabaseSync(snapshotPath, { readOnly: true });
  assert.equal(snapshot.prepare("SELECT value FROM qa_records").get().value, "preserved");
  assert.equal(snapshot.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
  snapshot.close();
  database.exec("UPDATE demo_schema_state SET version = 7");
  assert.equal(snapshotBeforeSessionMigration(database, filename), null);
  assert.equal((await readdir(directory)).filter((name) => name.includes("pre-v7-")).length, 1);
  database.close();
});

test("Hostinger database adapter provides the D1 methods used by the portal", async () => {
  process.env.VV_DATA_PATH = ":memory:";
  try {
    const { env, resolveNodeDataPath } = await import(`../lib/node-cloudflare-env.ts?test=${Date.now()}`);
    const qaHome = path.join(path.parse(process.cwd()).root, "home", "qa-user");
    const qaWork = path.join(path.parse(process.cwd()).root, "workspace", "vv");
    assert.equal(
      resolveNodeDataPath(".data/vv-platform.sqlite", {
        hostingerRuntime: true,
        homeDirectory: qaHome,
        workingDirectory: path.join(qaHome, "domains", "example", "nodejs"),
      }),
      path.join(qaHome, ".vv-platform-data", ".data", "vv-platform.sqlite"),
    );
    assert.equal(
      resolveNodeDataPath(".data/vv-platform.sqlite", {
        hostingerRuntime: false,
        homeDirectory: qaHome,
        workingDirectory: qaWork,
      }),
      path.join(qaWork, ".data", "vv-platform.sqlite"),
    );
    const db = env.DB;
    await db.batch([
      db.prepare("CREATE TABLE qa_records (id TEXT PRIMARY KEY, label TEXT NOT NULL)"),
      db.prepare("INSERT INTO qa_records (id, label) VALUES (?, ?)").bind("one", "E para"),
    ]);
    const row = await db.prepare("SELECT id, label FROM qa_records WHERE id = ?").bind("one").first();
    assert.deepEqual(row, { id: "one", label: "E para" });
    const inserted = await db
      .prepare("INSERT OR IGNORE INTO qa_records (id, label) VALUES (?, ?)")
      .bind("one", "Tjetër")
      .run();
    assert.equal(inserted.meta.changes, 0);
    const all = await db.prepare("SELECT id, label FROM qa_records ORDER BY id").all();
    assert.equal(all.success, true);
    assert.equal(all.results.length, 1);
    await Promise.all(
      Array.from({ length: 16 }, (_, index) =>
        db.batch([
          db
            .prepare("INSERT INTO qa_records (id, label) VALUES (?, ?)")
            .bind(`parallel-${index}`, "Concurrent"),
          db.prepare("UPDATE qa_records SET label = ? WHERE id = ?").bind("Committed", `parallel-${index}`),
        ]),
      ),
    );
    assert.equal(
      (await db.prepare("SELECT COUNT(*) AS n FROM qa_records WHERE label = 'Committed'").first()).n,
      16,
    );
    await assert.rejects(
      db.batch([
        db.prepare("INSERT INTO qa_records (id, label) VALUES ('rolled-back', 'Temporary')"),
        db.prepare("INSERT INTO qa_records (id, label) VALUES ('one', 'Duplicate')"),
      ]),
    );
    assert.equal(await db.prepare("SELECT id FROM qa_records WHERE id = 'rolled-back'").first(), null);
    db.close();
  } finally {
    delete process.env.VV_DATA_PATH;
  }
});
