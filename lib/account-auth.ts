import { audit, ensureDemoTables, safeId } from "./demo-db";
import { waitPhrase } from "./wait-phrase";

// PBKDF2-HMAC-SHA256 work factor. Older hashes keep verifying with the count
// stored beside them and are upgraded the next time their owner signs in.
const PASSWORD_ITERATIONS = 600_000;
const MIN_PASSWORD_ITERATIONS = 210_000;
// Derived for unknown or inactive accounts so a wrong address takes as long to
// refuse as a wrong password.
const TIMING_DECOY_SALT = "dGltaW5nLWRlY295LXNhbHQtdjE";
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_BLOCK_MS = 20 * 60 * 1000;
// One client guessing one account.
const MAX_LOGIN_ATTEMPTS = 7;
// Many clients guessing one account.
const MAX_LOGIN_ATTEMPTS_PER_ACCOUNT = 30;
// One client guessing many accounts.
const MAX_LOGIN_ATTEMPTS_PER_CLIENT = 40;
const RATE_LIMIT_RETENTION_MS = 24 * 60 * 60 * 1000;
const UNKNOWN_CLIENT = "unknown-client";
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
  // Reserved first so that probing for existing addresses is throttled too.
  await reserveRegistrationCapacity(input.clientMarker ?? "server-bootstrap");
  const existing = await findAccount(email);
  if (existing)
    throw new AccountAuthError("account_exists", "Kjo llogari ekziston. Përdor hyrjen për të vazhduar.");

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
  if (!account || account.account_role !== "member" || account.status !== "active") {
    await derivePasswordHash(password, TIMING_DECOY_SALT, PASSWORD_ITERATIONS);
    return null;
  }
  if (account.locked_until && account.locked_until > Date.now()) {
    // The message names the real wait instead of an open-ended "later".
    const minutes = Math.max(1, Math.ceil((account.locked_until - Date.now()) / 60_000));
    throw new AccountAuthError(
      "account_locked",
      `Hyrja është bllokuar përkohësisht pas disa tentimeve të pasakta. Provo përsëri ${
        minutes === 1 ? "pas rreth një minute" : `pas rreth ${minutes} minutash`
      }.`,
    );
  }
  const valid = await verifyPassword(
    password,
    account.password_hash,
    account.password_salt,
    account.password_iterations,
  );
  if (!valid) {
    // A hash stored with the earlier work factor must not answer faster.
    const shortfall = PASSWORD_ITERATIONS - account.password_iterations;
    if (shortfall > 0) await derivePasswordHash(password, TIMING_DECOY_SALT, shortfall);
    return null;
  }
  const db = await ensureDemoTables();
  const now = Date.now();
  if (account.password_iterations < PASSWORD_ITERATIONS) {
    const salt = randomBase64Url(18);
    const hash = await derivePasswordHash(password, salt, PASSWORD_ITERATIONS);
    await db
      .prepare(
        "UPDATE demo_auth_accounts SET password_hash = ?, password_salt = ?, password_iterations = ?, updated_at = ? WHERE id = ? AND password_hash = ?",
      )
      .bind(hash, salt, PASSWORD_ITERATIONS, now, account.id, account.password_hash)
      .run();
  }
  await db
    .prepare(
      "UPDATE demo_auth_accounts SET failed_attempts = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?",
    )
    .bind(now, now, account.id)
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
  clientMarker?: string,
): Promise<{ blocked: boolean; retryAfterSeconds: number }> {
  const db = await ensureDemoTables();
  const now = Date.now();
  let blockedUntil = 0;
  for (const throttle of await loginThrottles(email, clientMarker)) {
    const row = await db
      .prepare("SELECT blocked_until FROM demo_auth_rate_limits WHERE auth_key = ?")
      .bind(throttle.key)
      .first<{ blocked_until: number | null }>();
    if (row?.blocked_until && row.blocked_until > now)
      blockedUntil = Math.max(blockedUntil, row.blocked_until);
  }
  if (!blockedUntil) return { blocked: false, retryAfterSeconds: 0 };
  return { blocked: true, retryAfterSeconds: Math.max(1, Math.ceil((blockedUntil - now) / 1000)) };
}

export async function recordLoginFailure(email: string, clientMarker?: string) {
  const db = await ensureDemoTables();
  const now = Date.now();
  const throttles = await loginThrottles(email, clientMarker);
  await db.batch(
    throttles.map((throttle) =>
      db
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
          throttle.key,
          now,
          now,
          now - LOGIN_WINDOW_MS,
          now - LOGIN_WINDOW_MS,
          now - LOGIN_WINDOW_MS,
          throttle.limit,
          now + LOGIN_BLOCK_MS,
        ),
    ),
  );
}

// A successful sign-in forgives the account's own counters. The per-client
// counter stays, otherwise signing in to one owned account would reset the
// budget for guessing every other one.
export async function clearLoginFailures(email: string, clientMarker?: string) {
  const db = await ensureDemoTables();
  const throttles = (await loginThrottles(email, clientMarker)).filter((throttle) => throttle.forgiven);
  await db.batch(
    throttles.map((throttle) =>
      db.prepare("DELETE FROM demo_auth_rate_limits WHERE auth_key = ?").bind(throttle.key),
    ),
  );
}

async function loginThrottles(email: string, clientMarker?: string) {
  const client = clientMarker?.trim() || UNKNOWN_CLIENT;
  const throttles = [
    {
      key: await authKey("login", `${email}\n${client}`),
      limit: MAX_LOGIN_ATTEMPTS,
      forgiven: true,
    },
    {
      key: await authKey("login-account", email),
      limit: MAX_LOGIN_ATTEMPTS_PER_ACCOUNT,
      forgiven: true,
    },
  ];
  // Without a trustworthy address every visitor would share this counter.
  if (client !== UNKNOWN_CLIENT) {
    throttles.push({
      key: await authKey("login-client", client),
      limit: MAX_LOGIN_ATTEMPTS_PER_CLIENT,
      forgiven: false,
    });
  }
  return throttles;
}

export async function createAuthSession(
  userId: string,
  authMethod: string,
  expiresAt: number,
  idPrefix?: string,
) {
  const db = await ensureDemoTables();
  const now = Date.now();
  const id = idPrefix ? `${idPrefix}${crypto.randomUUID()}` : safeId("session");
  await db.batch([
    db
      .prepare(
        "DELETE FROM demo_auth_sessions WHERE expires_at <= ? OR (revoked_at IS NOT NULL AND revoked_at <= ?)",
      )
      .bind(now, now - 7 * 86400000),
    db.prepare("DELETE FROM demo_auth_rate_limits WHERE updated_at < ?").bind(now - RATE_LIMIT_RETENTION_MS),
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
    /** For a limit: the seconds until it frees, sent as Retry-After. */
    readonly retryAfterSeconds?: number,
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
  if (!Number.isInteger(iterations) || iterations < MIN_PASSWORD_ITERATIONS || iterations > 1_000_000)
    return false;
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
    // The window frees when the hour that began with its first registration ends.
    const row = await db
      .prepare("SELECT window_started_at FROM demo_auth_rate_limits WHERE auth_key = ?")
      .bind(key)
      .first<{ window_started_at: number }>();
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((Number(row?.window_started_at ?? now) + REGISTRATION_WINDOW_MS - Date.now()) / 1000),
    );
    throw new AccountAuthError(
      "registration_rate_limited",
      `Shumë llogari QA janë krijuar brenda një ore. Provo përsëri ${waitPhrase(retryAfterSeconds)}.`,
      retryAfterSeconds,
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
