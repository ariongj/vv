import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const directory = await mkdtemp(path.join(tmpdir(), "vv-runtime-audit-"));
// The registered project port is the default; AUDIT_PORT lets isolated runs coexist.
const port = String(Number.parseInt(process.env.AUDIT_PORT || "3002", 10));
const base = `http://localhost:${port}`;
const credentials = {
  VV_QA_ADMIN_EMAIL: "admin@demo.example.com",
  VV_QA_ADMIN_PASSWORD: randomBytes(24).toString("base64url"),
  VV_SESSION_SECRET: randomBytes(48).toString("base64url"),
  QA_ADMIN_ROLE_ASSIGNMENTS: JSON.stringify({
    "admin@demo.example.com": {
      roles: ["coordinator", "finance", "privacy", "auditor"],
      centerIds: ["center-prishtina"],
    },
    // A role that covers every Center and the coordinator of a second Center,
    // so the checks can prove what each may and may not do.
    "national@demo.example.com": { roles: ["coordinator"], centerIds: ["*"] },
    "prizren@demo.example.com": { roles: ["coordinator"], centerIds: ["center-prizren"] },
  }),
};

async function run(mode, test) {
  const env = {
    ...process.env,
    ...credentials,
    NODE_ENV: "production",
    VV_HOSTINGER_RUNTIME: mode ? "1" : "0",
    VV_DATA_PATH: path.join(directory, mode ? "hostinger.sqlite" : "workflow.sqlite"),
    PORT: port,
    PUBLIC_APP_URL: base,
  };
  let logs = "";
  const server = spawn(process.execPath, ["hostinger-entry.mjs"], {
    env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const stream of [server.stdout, server.stderr])
    stream.on("data", (chunk) => {
      logs = (logs + chunk.toString()).slice(-12000);
    });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      if (server.exitCode !== null) throw new Error(`Runtime exited with ${server.exitCode}. ${logs}`);
      try {
        if ((await fetch(`${base}/api/demo?scope=public`)).ok) {
          ready = true;
          break;
        }
      } catch {
        /* Starting. */
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (!ready) throw new Error(`Runtime did not become ready. ${logs}`);
    const child = spawn(process.execPath, [test, base], { env, windowsHide: true, stdio: "inherit" });
    const code = await new Promise((resolve) => child.once("exit", resolve));
    if (code !== 0) throw new Error(`${test} failed (${code}). ${logs}`);
  } finally {
    server.kill();
    if (server.exitCode === null) await new Promise((resolve) => server.once("exit", resolve));
  }
}

await run(false, "tests/runtime-smoke.mjs");
await run(true, "tests/hostinger-auth-runtime.mjs");
console.log(
  JSON.stringify({
    ok: true,
    databaseDirectory: directory,
    note: "Isolated fictional QA data retained for audit; no live data or credentials used.",
  }),
);
