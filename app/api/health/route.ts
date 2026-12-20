import { allowedMethods, methodNotAllowed } from "@/lib/api-errors";
import { ensureDemoTables } from "@/lib/demo-db";

// Uptime probe. It answers whether the application can reach its database and
// nothing else: no version, configuration, counts or timings.
export const dynamic = "force-dynamic";

const RECHECK_AFTER_MS = 5_000;
const CHECK_TIMEOUT_MS = 2_000;

let lastCheck: { at: number; healthy: boolean } | null = null;

export async function GET() {
  const healthy = await databaseReachable();
  return Response.json({ status: healthy ? "ok" : "unavailable" }, responseInit(healthy));
}

export async function HEAD() {
  return new Response(null, responseInit(await databaseReachable()));
}

const refuseMethod = methodNotAllowed(["GET", "HEAD"]);
export const POST = refuseMethod;
export const PUT = refuseMethod;
export const PATCH = refuseMethod;
export const DELETE = refuseMethod;
export const OPTIONS = allowedMethods(["GET", "HEAD"]);

function responseInit(healthy: boolean): ResponseInit {
  return {
    status: healthy ? 200 : 503,
    headers: healthy ? { "cache-control": "no-store" } : { "cache-control": "no-store", "retry-after": "5" },
  };
}

// The result is reused briefly so that polling the probe cannot load the database.
async function databaseReachable() {
  const now = Date.now();
  if (lastCheck && now - lastCheck.at < RECHECK_AFTER_MS) return lastCheck.healthy;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const healthy = await Promise.race([
    queryDatabase(),
    new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), CHECK_TIMEOUT_MS);
    }),
  ]);
  clearTimeout(timer);
  lastCheck = { at: now, healthy };
  return healthy;
}

async function queryDatabase() {
  try {
    const db = await ensureDemoTables();
    const row = await db.prepare("SELECT 1 AS alive").first<{ alive: number }>();
    return row?.alive === 1;
  } catch {
    return false;
  }
}
