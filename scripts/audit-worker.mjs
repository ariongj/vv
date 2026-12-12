// Runs the data API smoke suite against the Cloudflare worker build with a
// local D1 database, the way Sites runs it: the generated migrations in
// drizzle/ are applied first (Sites applies them on publication), then the
// worker starts and creates its own tables on first use.
//
//   pnpm run build && pnpm run test:worker
//
// Everything runs on this machine through wrangler's local mode; nothing is
// published and no Cloudflare account is used.
import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { QA_ROLE_ASSIGNMENTS } from "./qa-role-assignments.mjs";

const root = path.resolve(import.meta.dirname, "..");
const config = path.join(root, "dist/server/wrangler.json");
if (!existsSync(config)) {
  console.error("No worker build in dist/server. Run `pnpm run build` first (not build:hostinger).");
  process.exit(1);
}
const wrangler = createRequire(import.meta.url).resolve("wrangler/bin/wrangler.js");
const state = await mkdtemp(path.join(tmpdir(), "vv-worker-audit-"));
const port = String(Number.parseInt(process.env.AUDIT_PORT || "3092", 10));
const base = `http://127.0.0.1:${port}`;
const env = { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" };
const local = ["--config", config, "--local", "--persist-to", state];

function run(args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: root, env, stdio: "inherit", ...options });
    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${args.join(" ")} exited ${code}`)),
    );
  });
}

const migrations = readdirSync(path.join(root, "drizzle"))
  .filter((name) => name.endsWith(".sql"))
  .sort();
for (const migration of migrations)
  await run([wrangler, "d1", "execute", "DB", ...local, "--file", path.join("drizzle", migration)], {
    stdio: ["ignore", "ignore", "inherit"],
  });

let logs = "";
const worker = spawn(
  process.execPath,
  [
    wrangler,
    "dev",
    ...local,
    "--ip",
    "127.0.0.1",
    "--port",
    port,
    "--var",
    `QA_ADMIN_ROLE_ASSIGNMENTS:${QA_ROLE_ASSIGNMENTS}`,
  ],
  // Its own process group, so the runtime it starts stops with it.
  { cwd: root, env, stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32" },
);
for (const stream of [worker.stdout, worker.stderr])
  stream.on("data", (chunk) => {
    logs = (logs + chunk.toString()).slice(-12000);
  });

function stop() {
  if (worker.exitCode !== null) return;
  try {
    if (process.platform === "win32") worker.kill();
    else process.kill(-worker.pid, "SIGTERM");
  } catch {
    /* Already gone. */
  }
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 120 && !ready; attempt++) {
    if (worker.exitCode !== null) throw new Error(`The worker exited with ${worker.exitCode}. ${logs}`);
    try {
      ready = (await fetch(`${base}/api/health`)).ok;
    } catch {
      /* Starting. */
    }
    if (!ready) await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error(`The worker did not become ready. ${logs}`);
  await run(["--import", "./tests/support/wrangler-dev-retry.mjs", "tests/runtime-smoke.mjs", base]).catch(
    (error) => {
      throw new Error(`${error.message}\n${logs}`);
    },
  );
  console.log(
    JSON.stringify({
      ok: true,
      runtime: "worker with local D1",
      databaseDirectory: state,
      note: "Isolated fictional QA data retained for audit; nothing was published.",
    }),
  );
} finally {
  stop();
}
