import { audit, ensureDemoTables, safeId } from "./demo-db";

const PASSWORD_ITERATIONS = 310_000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_BLOCK_MS = 20 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 7;
const REGISTRATION_WINDOW_MS = 60 * 60 * 1000;
const MAX_REGISTRATIONS_PER_CLIENT = 12;
const MAX_REGISTRATIONS_GLOBAL = 80;
const MAX_QA_ACCOUNTS = 1_000;

export type MemberAuthAccount = {
  id: string;
  email: string;
  displayName: string;
  status: string;
};

type StoredAccount = {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  password_salt: string;
  password_iterations: number;
  account_role: string;
  status: string;
  failed_attempts: number;
  locked_until: number | null;
};

export async function registerMemberAccount(input: {
  email: string;
  displayName: string;
  password: string;
  clientMarker?: string;
}): Promise<MemberAuthAccount> {
  const db = await ensureDemoTables();
  const email = input.email.trim().toLowerCase();
  const existing = await findAccount(email);
  if (existing)
    throw new AccountAuthError("account_exists", "Kjo llogari ekziston. Përdor hyrjen për të vazhduar.");
  await reserveRegistrationCapacity(input.clientMarker ?? "server-bootstrap");

  const now = Date.now();
  const id = safeId("account");
  const salt = randomBase64Url(18);
  const hash = await derivePasswordHash(input.password, salt, PASSWORD_ITERATIONS);
  try {
    const inserted = await db
      .prepare(
        `INSERT INTO demo_auth_accounts
      (id, email, display_name, password_hash, password_salt, password_iterations,
       account_role, status, failed_attempts, locked_until, created_at, updated_at, last_login_at)
      SELECT ?, ?, ?, ?, ?, ?, 'member', 'active', 0, NULL, ?, ?, ?
      WHERE (SELECT COUNT(*) FROM demo_auth_accounts) < ?`,
      )
      .bind(
        id,
        email,
        input.displayName.trim(),
        hash,
        salt,
        PASSWORD_ITERATIONS,
        now,
        now,
        now,
        MAX_QA_ACCOUNTS,
      )
      .run();
    if (!inserted.meta.changes)
      throw new AccountAuthError(
        "registration_capacity",
        "Kapaciteti publik QA është plotësuar. Kontakto ekipin e testimit.",
      );
  } catch (error) {
    if (/unique|constraint/iu.test(error instanceof Error ? error.message : String(error))) {
      throw new AccountAuthError("account_exists", "Kjo llogari ekziston. Përdor hyrjen për të vazhduar.");
    }
    throw error;
  }
  await audit("auth.account_created", "auth_account", id, { method: "password", accountRole: "member" }, id);
  return { id, email, displayName: input.displayName.trim(), status: "active" };
}

export async function authenticateMemberAccount(
  email: string,
  password: string,
): Promise<MemberAuthAccount | null> {
  const account = await findAccount(email);
  if (!account || account.account_role !== "member" || account.status !== "active") return null;
  if (account.locked_until && account.locked_until > Date.now()) {
    throw new AccountAuthError(
      "account_locked",
      "Hyrja është bllokuar përkohësisht pas disa tentimeve. Provo përsëri më vonë.",
    );
  }
  const valid = await verifyPassword(
    password,
    account.password_hash,
    account.password_salt,
    account.password_iterations,
  );
  if (!valid) return null;
  const db = await ensureDemoTables();
  await db
    .prepare(
      "UPDATE demo_auth_accounts SET failed_attempts = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?",
    )
    .bind(Date.now(), Date.now(), account.id)
    .run();
  return { id: account.id, email: account.email, displayName: account.display_name, status: account.status };
}

export async function bootstrapMemberAccount(input: {
  email: string;
  displayName: string;
  password: string;
}): Promise<MemberAuthAccount> {
  const existing = await findAccount(input.email);
  if (existing)
    return {
      id: existing.id,
      email: existing.email,
      displayName: existing.display_name,
      status: existing.status,
    };
  return registerMemberAccount(input);
}

export async function memberAccountExists(email: string) {
  return Boolean(await findAccount(email));
}

export async function loginRateStatus(
  email: string,
): Promise<{ blocked: boolean; retryAfterSeconds: number }> {
  const db = await ensureDemoTables();
  const key = await authKey("login", email);
  const row = await db
    .prepare(
      "SELECT attempts, window_started_at, blocked_until FROM demo_auth_rate_limits WHERE auth_key = ?",
    )
    .bind(key)
    .first<{ attempts: number; window_started_at: number; blocked_until: number | null }>();
  const now = Date.now();
  if (!row?.blocked_until || row.blocked_until <= now) return { blocked: false, retryAfterSeconds: 0 };
  return { blocked: true, retryAfterSeconds: Math.max(1, Math.ceil((row.blocked_until - now) / 1000)) };
}

export async function recordLoginFailure(email: string) {
  const db = await ensureDemoTables();
  const key = await authKey("login", email);
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO demo_auth_rate_limits (auth_key, attempts, window_started_at, blocked_until, updated_at)
    VALUES (?, 1, ?, NULL, ?)
    ON CONFLICT(auth_key) DO UPDATE SET
      attempts = CASE WHEN demo_auth_rate_limits.window_started_at >= ? THEN demo_auth_rate_limits.attempts + 1 ELSE 1 END,
      window_started_at = CASE WHEN demo_auth_rate_limits.window_started_at >= ? THEN demo_auth_rate_limits.window_started_at ELSE excluded.window_started_at END,
      blocked_until = CASE WHEN demo_auth_rate_limits.window_started_at >= ? AND demo_auth_rate_limits.attempts + 1 >= ? THEN ? ELSE NULL END,
      updated_at = excluded.updated_at`,
    )
    .bind(
      key,
      now,
      now,
      now - LOGIN_WINDOW_MS,
      now - LOGIN_WINDOW_MS,
      now - LOGIN_WINDOW_MS,
      MAX_LOGIN_ATTEMPTS,
      now + LOGIN_BLOCK_MS,
    )
    .run();
}

export async function clearLoginFailures(email: string) {
  const db = await ensureDemoTables();
  await db
    .prepare("DELETE FROM demo_auth_rate_limits WHERE auth_key = ?")
    .bind(await authKey("login", email))
    .run();
}

export async function createAuthSession(userId: string, authMethod: string, expiresAt: number) {
  const db = await ensureDemoTables();
  const now = Date.now();
  const id = safeId("session");
  await db.batch([
    db
      .prepare(
        "DELETE FROM demo_auth_sessions WHERE expires_at <= ? OR (revoked_at IS NOT NULL AND revoked_at <= ?)",
      )
      .bind(now, now - 7 * 86400000),
    db
      .prepare(
        `INSERT INTO demo_auth_sessions
      (id, user_id, auth_method, expires_at, revoked_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, NULL, ?, ?)`,
      )
      .bind(id, userId, authMethod, expiresAt, now, now),
  ]);
  return id;
}

export async function authSessionIsActive(
  sessionId: string,
  userId: string,
  authMethod: string,
  expiresAt: number,
) {
  const db = await ensureDemoTables();
  if (authMethod === "hostinger-member") {
    const account = await db
      .prepare(
        "SELECT id FROM demo_auth_accounts WHERE id = ? AND status = 'active' AND account_role = 'member'",
      )
      .bind(userId)
      .first();
    if (!account) return false;
  }
  const row = await db
    .prepare(
      `SELECT id FROM demo_auth_sessions
    WHERE id = ? AND user_id = ? AND auth_method = ? AND expires_at = ?
      AND expires_at > ? AND revoked_at IS NULL LIMIT 1`,
    )
    .bind(sessionId, userId, authMethod, expiresAt, Date.now())
    .first<{ id: string }>();
  return Boolean(row);
}

export async function revokeAuthSession(sessionId: string, userId: string) {
  const db = await ensureDemoTables();
  const now = Date.now();
  await db
    .prepare(
      "UPDATE demo_auth_sessions SET revoked_at = ?, updated_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL",
    )
    .bind(now, now, sessionId, userId)
    .run();
}

export class AccountAuthError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function findAccount(email: string): Promise<StoredAccount | null> {
  const db = await ensureDemoTables();
  return db
    .prepare(
      `SELECT id, email, display_name, password_hash, password_salt, password_iterations,
    account_role, status, failed_attempts, locked_until FROM demo_auth_accounts WHERE email = ? COLLATE NOCASE LIMIT 1`,
    )
    .bind(email.trim().toLowerCase())
    .first<StoredAccount>();
}

async function derivePasswordHash(password: string, salt: string, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: decodeBase64Url(salt), iterations },
    key,
    256,
  );
  return encodeBase64Url(new Uint8Array(bits));
}

async function verifyPassword(
  password: string,
  expected: string,
  salt: string,
  iterations: number,
): Promise<boolean> {
  if (!Number.isInteger(iterations) || iterations < 210_000 || iterations > 1_000_000) return false;
  const actual = decodeBase64Url(await derivePasswordHash(password, salt, iterations));
  const wanted = decodeBase64Url(expected);
  let difference = actual.length ^ wanted.length;
  for (let index = 0; index < Math.max(actual.length, wanted.length); index += 1) {
    difference |= (actual[index] ?? 0) ^ (wanted[index] ?? 0);
  }
  return difference === 0;
}

async function reserveRegistrationCapacity(clientMarker: string) {
  const db = await ensureDemoTables();
  const total = await db
    .prepare("SELECT COUNT(*) AS total FROM demo_auth_accounts")
    .first<{ total: number }>();
  if (Number(total?.total ?? 0) >= MAX_QA_ACCOUNTS) {
    throw new AccountAuthError(
      "registration_capacity",
      "Kapaciteti publik QA është plotësuar. Kontakto ekipin e testimit.",
    );
  }

  await reserveWindow(await authKey("registration-client", clientMarker), MAX_REGISTRATIONS_PER_CLIENT);
  await reserveWindow(await authKey("registration-global", "public-qa"), MAX_REGISTRATIONS_GLOBAL);
}

async function reserveWindow(key: string, limit: number) {
  const db = await ensureDemoTables();
  const now = Date.now();
  const [, reservation] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO demo_auth_rate_limits
      (auth_key, attempts, window_started_at, blocked_until, updated_at)
      VALUES (?, 0, ?, NULL, ?)`,
      )
      .bind(key, now, now),
    db
      .prepare(
        `UPDATE demo_auth_rate_limits SET
        attempts = CASE WHEN window_started_at < ? THEN 1 ELSE attempts + 1 END,
        window_started_at = CASE WHEN window_started_at < ? THEN ? ELSE window_started_at END,
        blocked_until = NULL,
        updated_at = ?
      WHERE auth_key = ? AND (window_started_at < ? OR attempts < ?)`,
      )
      .bind(
        now - REGISTRATION_WINDOW_MS,
        now - REGISTRATION_WINDOW_MS,
        now,
        now,
        key,
        now - REGISTRATION_WINDOW_MS,
        limit,
      ),
  ]);
  if (!reservation.meta.changes) {
    throw new AccountAuthError(
      "registration_rate_limited",
      "Shumë llogari QA janë krijuar në këtë interval. Provo përsëri më vonë.",
    );
  }
}

async function authKey(namespace: string, value: string) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`${namespace}:${value.trim().toLowerCase()}`),
    ),
  );
  return encodeBase64Url(bytes);
}

function randomBase64Url(size: number) {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return encodeBase64Url(bytes);
}

function encodeBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

function decodeBase64Url(value: string) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
