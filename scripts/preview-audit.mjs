// Local-only QA harness. Never use these public fixture credentials on a deployment.
// Usage: node scripts/preview-audit.mjs [port]   (after `pnpm run build:hostinger`)
// It starts the same entry a deployment uses, bound to this machine only, with
// a throwaway session secret and its own database file.
import { randomBytes } from "node:crypto";
import path from "node:path";

const port = String(Number.parseInt(process.argv[2] || process.env.PORT || "3002", 10));
process.env.NODE_ENV = "production";
process.env.HOST = "127.0.0.1";
process.env.PORT = port;
process.env.VV_HOSTINGER_RUNTIME = "1";
// Nothing sits in front of a local preview, so no forwarding header is believed.
process.env.VV_TRUSTED_PROXY_HOPS = "0";
process.env.VV_QA_ADMIN_EMAIL = "admin@demo.example.com";
process.env.VV_QA_ADMIN_PASSWORD = "LocalOnly-2026!Qa";
process.env.VV_SESSION_SECRET = randomBytes(48).toString("base64url");
process.env.PUBLIC_APP_URL = `http://localhost:${port}`;
process.env.VV_DATA_PATH = path.resolve(".data/audit-preview.sqlite");
process.env.QA_ADMIN_ROLE_ASSIGNMENTS = JSON.stringify({
  "admin@demo.example.com": {
    roles: ["coordinator", "finance", "privacy", "auditor"],
    centerIds: ["center-prishtina"],
  },
});
console.log(`[preview] local-only QA preview: http://localhost:${port}`);
await import("../hostinger-entry.mjs");
