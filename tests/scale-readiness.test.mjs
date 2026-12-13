import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("production schema has capacity, snapshot, bulk-operation, and query-path indexes", async () => {
  const [schema, migration] = await Promise.all([
    read("db/schema.ts"),
    read("drizzle/0001_yielding_skin.sql"),
  ]);
  for (const name of ["capacityConfigurations", "populationSnapshots", "bulkDataOperations"])
    assert.match(schema, new RegExp(name));
  for (const index of [
    "idx_applications_status_submitted",
    "idx_applications_submitted",
    "idx_poll_eligibility_poll_consumed",
    "idx_bulk_data_operations_status_updated",
    "idx_audit_logs_created",
  ])
    assert.match(`${schema}\n${migration}`, new RegExp(index));
  assert.doesNotMatch(migration, /idx_population_snapshots_latest/);
});

test("fictional runtime creates optimized indexes and durable 400K planning records", async () => {
  const runtime = await read("lib/demo-db.ts");
  assert.match(runtime, /demo_capacity_configuration/);
  assert.match(runtime, /demo_population_counters/);
  assert.match(runtime, /demo_data_operations/);
  assert.match(runtime, /400000/);
  assert.match(runtime, /PRAGMA optimize/);
});

test("admin reads are scoped, bounded, and keyset paginated", async () => {
  const [api, admin, adminUi] = await Promise.all([
    read("app/api/demo/route.ts"),
    read("app/admin/AdminClient.tsx"),
    read("app/admin/AdminUi.tsx"),
  ]);
  for (const scope of ["activation", "voting", "cms", "admin", "member"])
    assert.match(api, new RegExp(`scope === ["']${scope}["']|scope !== ["']${scope}["']`));
  // Both lists page by a visible date and the id, in either direction, with a bounded LIMIT.
  assert.match(
    api,
    /ORDER BY \$\{applicationOrder === "oldest" \? "a\.submitted_at ASC, a\.id ASC" : "a\.submitted_at DESC, a\.id DESC"\} LIMIT \?/,
  );
  assert.match(api, /submitted_at < \?.*id < \?/s);
  assert.match(api, /submitted_at > \?.*id > \?/s);
  assert.match(api, /reference_number GLOB \?/);
  assert.match(
    api,
    /ORDER BY \$\{memberOrder === "oldest" \? "m\.joined_at ASC, m\.id ASC" : "m\.joined_at DESC, m\.id DESC"\} LIMIT \?/,
  );
  assert.match(api, /memberCursor/);
  assert.match(admin, /scope: "admin"/);
  assert.match(adminUi, /maksimumi.*për faqe/);
});

test("400K is presented as a capacity assumption, never a verified population claim", async () => {
  const [operations, dashboard, guide, api] = await Promise.all([
    read("app/admin/PopulationOperations.tsx"),
    read("app/admin/AdminClient.tsx"),
    read("docs/SCALE_READINESS.md"),
    read("app/api/demo/route.ts"),
  ]);
  const combined = `${operations}\n${dashboard}\n${guide}\n${api}`;
  assert.match(combined, /objektiv|target/i);
  assert.match(combined, /jo numër i verifikuar|not a verified/i);
  assert.match(combined, /dry-run|plan i thatë/i);
  assert.match(combined, /dataImported: false/);
});
