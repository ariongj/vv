import { chmodSync, mkdirSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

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

  executeForBatch(): D1Result {
    if (/^\s*(SELECT|PRAGMA|WITH)\b/iu.test(this.sql)) {
      return this.owner.executeAll(this.sql, this.bindings);
    }
    return this.owner.executeRun(this.sql, this.bindings);
  }
}

class NodeD1Database {
  private database: DatabaseSync | null = null;

  prepare(sql: string) {
    return new NodeD1PreparedStatement(this, sql);
  }

  close() {
    this.database?.close();
    this.database = null;
  }

  async batch(statements: NodeD1PreparedStatement[]) {
    const database = this.getDatabase();
    database.exec("BEGIN IMMEDIATE");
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
      database.exec("ROLLBACK");
      throw error;
    }
  }

  executeRun(sql: string, bindings: unknown[]): D1Result {
    const started = performance.now();
    const result = this.getDatabase()
      .prepare(sql)
      .run(...normalizeBindings(bindings));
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
    const rows = this.getDatabase()
      .prepare(sql)
      .all(...normalizeBindings(bindings)) as Record<string, unknown>[];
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
    const row = this.getDatabase()
      .prepare(sql)
      .get(...normalizeBindings(bindings)) as Record<string, unknown> | undefined;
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
      opened.exec("PRAGMA journal_mode = WAL");
      opened.exec("PRAGMA busy_timeout = 5000");
      opened.exec("PRAGMA foreign_keys = ON");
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
            opened.exec(readFileSync(path.resolve(process.cwd(), "drizzle/0003_exotic_angel.sql"), "utf8"));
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
