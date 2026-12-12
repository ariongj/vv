import { chmodSync, mkdirSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import path from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";

type BindingValue = string | number | bigint | Uint8Array | null;

type D1Meta = {
  changes: number;
  duration: number;
  last_row_id: number;
};

type D1Result<T = Record<string, unknown>> = {
  success: true;
  results: T[];
  meta: D1Meta;
};

class NodeD1PreparedStatement {
  private readonly owner: NodeD1Database;
  private readonly sql: string;
  private readonly bindings: unknown[];

  constructor(owner: NodeD1Database, sql: string, bindings: unknown[] = []) {
    this.owner = owner;
    this.sql = sql;
    this.bindings = bindings;
  }

  bind(...bindings: unknown[]) {
    return new NodeD1PreparedStatement(this.owner, this.sql, bindings);
  }

  async run(): Promise<D1Result> {
    return this.owner.executeRun(this.sql, this.bindings);
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    return this.owner.executeAll<T>(this.sql, this.bindings);
  }

  async first<T = Record<string, unknown>>(columnName?: string): Promise<T | null> {
    const row = this.owner.executeFirst<Record<string, unknown>>(this.sql, this.bindings);
    if (!row) return null;
    return (columnName ? row[columnName] : row) as T;
  }

  /** A plain SELECT: it cannot write, so a batch of these needs no write lock. */
  readsOnly() {
    return /^\s*SELECT\b/iu.test(this.sql);
  }

  executeForBatch(): D1Result {
    if (/^\s*(SELECT|PRAGMA|WITH)\b/iu.test(this.sql)) {
      return this.owner.executeAll(this.sql, this.bindings);
    }
    return this.owner.executeRun(this.sql, this.bindings);
  }
}

// Compiled statements are kept for reuse; the API repeats a small set of queries.
const STATEMENT_CACHE_LIMIT = 256;
// The write-ahead log is cut back to this size after a checkpoint.
const WAL_SIZE_LIMIT_BYTES = 32 * 1024 * 1024;

class NodeD1Database {
  private database: DatabaseSync | null = null;
  private statements = new Map<string, StatementSync>();

  prepare(sql: string) {
    return new NodeD1PreparedStatement(this, sql);
  }

  close() {
    const database = this.database;
    this.database = null;
    this.statements.clear();
    if (!database) return;
    try {
      // Keeps the query planner's statistics current for the next start.
      database.exec("PRAGMA optimize");
    } catch {
      // Closing matters more than the statistics.
    }
    database.close();
  }

  // D1 runs a batch as one transaction: every statement takes effect or none
  // does, and the first failing statement is the error the caller receives.
  async batch(statements: NodeD1PreparedStatement[]) {
    const database = this.getDatabase();
    // A batch that writes takes the write lock up front, so it never has to
    // upgrade in the middle. A batch of SELECTs only needs one snapshot.
    database.exec(statements.every((statement) => statement.readsOnly()) ? "BEGIN" : "BEGIN IMMEDIATE");
    try {
      const results = [];
      for (const statement of statements) {
        // Do not yield while this shared SQLite connection owns a transaction.
        // Concurrent requests must not enter another batch before COMMIT.
        results.push(statement.executeForBatch());
      }
      database.exec("COMMIT");
      return results;
    } catch (error) {
      try {
        // SQLite may already have ended the transaction (a failed COMMIT, a
        // full disk); a second failure here must not replace the real cause.
        if (database.isTransaction) database.exec("ROLLBACK");
      } catch {
        // The original error is the one worth reporting.
      }
      throw error;
    }
  }

  private statement(sql: string): StatementSync {
    const cached = this.statements.get(sql);
    if (cached) {
      // Re-inserting keeps the most recently used statements at the end.
      this.statements.delete(sql);
      this.statements.set(sql, cached);
      return cached;
    }
    const compiled = this.getDatabase().prepare(sql);
    this.statements.set(sql, compiled);
    if (this.statements.size > STATEMENT_CACHE_LIMIT) {
      const oldest = this.statements.keys().next().value;
      if (oldest !== undefined) this.statements.delete(oldest);
    }
    return compiled;
  }

  executeRun(sql: string, bindings: unknown[]): D1Result {
    const started = performance.now();
    const result = this.statement(sql).run(...normalizeBindings(bindings));
    return {
      success: true,
      results: [],
      meta: {
        changes: Number(result.changes),
        duration: performance.now() - started,
        last_row_id: Number(result.lastInsertRowid ?? 0),
      },
    };
  }

  executeAll<T>(sql: string, bindings: unknown[]): D1Result<T> {
    const started = performance.now();
    const rows = this.statement(sql).all(...normalizeBindings(bindings)) as Record<string, unknown>[];
    return {
      success: true,
      results: rows.map((row) => ({ ...row }) as T),
      meta: {
        changes: 0,
        duration: performance.now() - started,
        last_row_id: 0,
      },
    };
  }

  executeFirst<T>(sql: string, bindings: unknown[]): T | null {
    const row = this.statement(sql).get(...normalizeBindings(bindings)) as
      Record<string, unknown> | undefined;
    return row ? ({ ...row } as T) : null;
  }

  private getDatabase(): DatabaseSync {
    if (this.database) return this.database;
    const configuredPath = process.env.VV_DATA_PATH || ".data/vv-platform.sqlite";
    const databasePath = resolveNodeDataPath(configuredPath, {
      hostingerRuntime: process.env.VV_HOSTINGER_RUNTIME === "1",
      homeDirectory: homedir(),
      workingDirectory: process.cwd(),
    });
    if (databasePath !== ":memory:") {
      mkdirSync(path.dirname(databasePath), { recursive: true });
    }
    const opened = new DatabaseSync(databasePath);
    try {
      // Before anything is written: SQLite gives the write-ahead files the
      // permissions the database file has at the moment it creates them.
      if (databasePath !== ":memory:") restrictToOwner(databasePath);
      // Waiting comes first so the settings below queue behind another process
      // that is starting on the same file instead of failing.
      opened.exec("PRAGMA busy_timeout = 5000");
      // Readers do not block the writer and the writer does not block readers.
      opened.exec("PRAGMA journal_mode = WAL");
      // An acknowledged ballot, decision or audit entry survives a power cut.
      opened.exec("PRAGMA synchronous = FULL");
      opened.exec("PRAGMA foreign_keys = ON");
      opened.exec(`PRAGMA journal_size_limit = ${WAL_SIZE_LIMIT_BYTES}`);
      opened.exec("PRAGMA temp_store = MEMORY");
      // Deleted rows (revoked sessions, replaced ballots) are overwritten, not
      // just unlinked, so they cannot be read back from the file.
      opened.exec("PRAGMA secure_delete = ON");
      // Functions and virtual tables named inside the schema are not trusted.
      opened.exec("PRAGMA trusted_schema = OFF");
      if (databasePath !== ":memory:") snapshotBeforeSessionMigration(opened, databasePath);
      // D1 receives this generated migration during publication. The Node
      // adapter applies the same immutable SQL once, with an upgrade snapshot.
      if (
        !opened
          .prepare(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'demo_privacy_request_details'",
          )
          .get()
      ) {
        if (
          databasePath !== ":memory:" &&
          opened
            .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'demo_privacy_requests'")
            .get()
        ) {
          const snapshot = `${databasePath}.pre-v25-${Date.now()}-${randomUUID()}.sqlite`;
          opened.prepare("VACUUM INTO ?").run(snapshot);
          chmodSync(snapshot, 0o600);
          const check = new DatabaseSync(snapshot, { readOnly: true });
          try {
            if (check.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok")
              throw new Error("Pre-audit database snapshot failed integrity validation.");
          } finally {
            check.close();
          }
        }
        opened.exec("BEGIN IMMEDIATE");
        try {
          if (
            !opened
              .prepare(
                "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'demo_privacy_request_details'",
              )
              .get()
          )
            opened.exec(privacyRequestDetailsMigration());
          opened.exec("COMMIT");
        } catch (error) {
          opened.exec("ROLLBACK");
          throw error;
        }
      }
      this.database = opened;
    } catch (error) {
      opened.close();
      throw error;
    }
    return this.database;
  }
}

// The generated migration file is the source of truth. A deployment that is
// started outside the repository root still gets the same single table.
function privacyRequestDetailsMigration() {
  try {
    return readFileSync(path.resolve(process.cwd(), "drizzle/0003_exotic_angel.sql"), "utf8");
  } catch {
    return "CREATE TABLE `demo_privacy_request_details` (`request_id` text PRIMARY KEY NOT NULL, `details` text NOT NULL);";
  }
}

// Member data belongs to the account that runs the server. The write-ahead
// files hold the same rows, so files left by an earlier start are closed too.
function restrictToOwner(databasePath: string) {
  for (const file of [databasePath, `${databasePath}-wal`, `${databasePath}-shm`]) {
    try {
      chmodSync(file, 0o600);
    } catch {
      // The file does not exist yet, or the host does not support permissions.
    }
  }
}

// Preserve a consistent SQLite snapshot before the additive v7 QA migration.
// This is local rollback protection, not an off-machine backup service.
export function snapshotBeforeSessionMigration(database: DatabaseSync, databasePath: string) {
  const hasSchema = database
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'demo_schema_state'")
    .get();
  if (!hasSchema) return null;
  const state = database.prepare("SELECT version FROM demo_schema_state WHERE id = 'demo-schema'").get() as
    { version?: number } | undefined;
  if (!state || Number(state.version) >= 7) return null;
  const snapshotPath = `${databasePath}.pre-v7-${Date.now()}-${randomUUID()}.sqlite`;
  database.prepare("VACUUM INTO ?").run(snapshotPath);
  chmodSync(snapshotPath, 0o600);
  const snapshot = new DatabaseSync(snapshotPath, { readOnly: true });
  try {
    const result = snapshot.prepare("PRAGMA integrity_check").get() as { integrity_check?: string };
    if (result.integrity_check !== "ok")
      throw new Error("Pre-migration database snapshot failed integrity validation.");
  } finally {
    snapshot.close();
  }
  return snapshotPath;
}

export function resolveNodeDataPath(
  configuredPath: string,
  context: { hostingerRuntime: boolean; homeDirectory: string; workingDirectory: string },
) {
  if (configuredPath === ":memory:") return configuredPath;
  if (path.isAbsolute(configuredPath)) return path.normalize(configuredPath);
  if (context.hostingerRuntime) {
    return path.resolve(context.homeDirectory, ".vv-platform-data", configuredPath);
  }
  return path.resolve(context.workingDirectory, configuredPath);
}

function normalizeBindings(values: unknown[]): BindingValue[] {
  return values.map((value) => {
    if (value === undefined) return null;
    if (typeof value === "boolean") return value ? 1 : 0;
    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "bigint" ||
      value instanceof Uint8Array
    ) {
      return value;
    }
    return String(value);
  });
}

const database = new NodeD1Database();
// A clean shutdown folds the write-ahead log back into the database file. The
// module can be evaluated more than once (tests, development reloads), so one
// listener closes whichever instances exist.
const OPEN_DATABASES = Symbol.for("vv.node-d1.open-databases");
const shared = globalThis as unknown as Record<symbol, Set<NodeD1Database> | undefined>;
if (!shared[OPEN_DATABASES]) {
  const instances = new Set<NodeD1Database>();
  shared[OPEN_DATABASES] = instances;
  const closeAll = () => {
    for (const instance of instances) {
      try {
        instance.close();
      } catch {
        // Nothing can be done about it at this point.
      }
    }
  };
  process.once("exit", closeAll);
  // Hosting stops the server with a signal, and a signal ends the process
  // without the "exit" event. The files are closed first. If the application
  // has its own shutdown routine it decides when to end; otherwise the signal
  // is passed on so the process ends the way it would have.
  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) {
    process.once(signal, () => {
      closeAll();
      if (process.listenerCount(signal) === 0) process.kill(process.pid, signal);
    });
  }
}
shared[OPEN_DATABASES]?.add(database);

export const env = new Proxy<Record<string, unknown>>(
  { DB: database },
  {
    get(target, property) {
      if (typeof property !== "string") return undefined;
      if (property in target) return target[property];
      return process.env[property];
    },
  },
);
