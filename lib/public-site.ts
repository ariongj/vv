// What anyone may read without signing in: the published public notices and the upcoming public
// events of the national level. The public pages read them on the server, and /api/demo?scope=public
// answers from the same queries, so there is one rule for what the public sees.
// Server only: it opens the database.

import { localizedContent } from "./content-language";
import { ensureDemoTables } from "./demo-db";

/** A published public event of the national level, as the public may see it. */
export type PublicEvent = {
  id: string;
  title: string;
  description: string;
  location: string;
  /** The start, in milliseconds since the epoch. */
  event_date: number;
  /** Places in total, not the places left. */
  capacity: number;
  target_unit_id: string;
};

/** The live version of a published public notice of the national level. Plain text, never HTML. */
export type PublicNotice = {
  id: string;
  title: string;
  /** sq, sr or en. */
  language: string;
  surface: string;
  body: string;
  version: number;
  /** When the live version was written, in milliseconds since the epoch. */
  updated_at: number;
};

const NOTICE_COLUMNS =
  "v.content_id AS id, v.title, v.language, v.surface, v.body, v.version, v.created_at AS updated_at";
// The latest published version of each item, when it is meant for the public site and the whole
// country. A draft never appears, nor does content a Centre published for its own members.
const PUBLIC_NOTICES = `FROM demo_content_versions v JOIN (
  SELECT content_id, MAX(version) AS version FROM demo_content_versions WHERE status = 'published' GROUP BY content_id
) latest ON latest.content_id = v.content_id AND latest.version = v.version
WHERE v.surface = 'public' AND v.target_unit_id = 'national'`;
const PUBLIC_EVENTS = `SELECT id, title, description, location, event_date, capacity, target_unit_id FROM demo_admin_events
WHERE status = 'published' AND visibility = 'public' AND target_unit_id = 'national' AND event_date >= ?
ORDER BY event_date LIMIT 20`;

/** The identifiers a notice can have; anything else is not looked up. */
const NOTICE_ID = /^[\w.:-]{1,120}$/;

/** Upcoming public events of the national level, soonest first. */
export async function publicEvents(): Promise<PublicEvent[]> {
  const db = await ensureDemoTables();
  const { results } = await db.prepare(PUBLIC_EVENTS).bind(Date.now()).all<PublicEvent>();
  return results;
}

/** The most notices the public pages list, newest first. */
export const NOTICE_LIST_LIMIT = 100;

/** Published public notices of the national level, newest first, at most `limit` of them. */
async function readPublicNotices(limit: number) {
  const db = await ensureDemoTables();
  const { results } = await db
    .prepare(`SELECT ${NOTICE_COLUMNS} ${PUBLIC_NOTICES} ORDER BY v.created_at DESC, v.content_id LIMIT ?`)
    .bind(limit)
    .all<PublicNotice>();
  return results;
}

/**
 * The published public notices of the national level as /njoftime lists them: newest first, in every
 * language they were written in, at most `limit`. `more` says that older ones exist beyond the list.
 */
export async function publicNoticeList(limit = NOTICE_LIST_LIMIT) {
  const rows = await readPublicNotices(limit + 1);
  return { items: rows.slice(0, limit), more: rows.length > limit };
}

/**
 * Published public notices of the national level, newest first, in the language asked for (sq when
 * none is), for /api/demo?scope=public. A language without notices falls back to sq, and
 * `language.fallback` says so.
 */
export async function publicNotices(language?: unknown) {
  return localizedContent(await readPublicNotices(NOTICE_LIST_LIMIT), language);
}

/** One published public notice of the national level, in its live version, or null. */
export async function publicNotice(id: string): Promise<PublicNotice | null> {
  if (!NOTICE_ID.test(id)) return null;
  const db = await ensureDemoTables();
  return db
    .prepare(`SELECT ${NOTICE_COLUMNS} ${PUBLIC_NOTICES} AND v.content_id = ? LIMIT 1`)
    .bind(id)
    .first<PublicNotice>();
}
