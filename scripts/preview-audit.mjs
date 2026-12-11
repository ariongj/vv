// Local-only QA harness. Never use these public fixture credentials on a deployment.
import path from "node:path";
import { randomBytes } from "node:crypto";
process.env.NODE_ENV = "production";
process.env.VV_HOSTINGER_RUNTIME = "1";
process.env.VV_QA_ADMIN_EMAIL = "admin@demo.example.com";
process.env.VV_QA_ADMIN_PASSWORD = "LocalOnly-2026!Qa";
process.env.VV_SESSION_SECRET = randomBytes(48).toString("base64url");
process.env.PUBLIC_APP_URL = "http://127.0.0.1:3002";
process.env.VV_DATA_PATH = path.resolve(".data/audit-preview.sqlite");
process.env.QA_ADMIN_ROLE_ASSIGNMENTS = JSON.stringify({
  "admin@demo.example.com": {
    roles: ["coordinator", "finance", "privacy", "auditor"],
    centerIds: ["center-prishtina"],
  },
});
const { startProdServer } = await import("vinext/server/prod-server");
await startProdServer({ host: "127.0.0.1", port: 3002, outDir: path.resolve("dist") });
