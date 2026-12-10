import { spawnSync } from "node:child_process";
import path from "node:path";

const cli = path.resolve("node_modules/vinext/dist/cli.js");
const result = spawnSync(process.execPath, [cli, "build"], {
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
