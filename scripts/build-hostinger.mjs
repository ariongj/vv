import { spawnSync } from "node:child_process";
import path from "node:path";

const cli = path.resolve("node_modules/vinext/dist/cli.js");
// The Node server sends the .br, .gz and .zst files written here instead of
// the originals, so stylesheets and scripts travel compressed without any
// per-request work. Cloudflare compresses assets at its edge and needs none.
const result = spawnSync(process.execPath, [cli, "build", "--precompress"], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    VV_HOSTINGER_BUILD: "1",
    VV_HOSTINGER_RUNTIME: "1",
  },
  stdio: "inherit",
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
