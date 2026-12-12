// Points the iOS shell at the deployment it opens. IOS_APP_URL overrides the address in
// capacitor.config.json; only an https origin is accepted, because the session cookie is Secure.
import { readFileSync, writeFileSync } from "node:fs";

const file = new URL("../capacitor.config.json", import.meta.url);
const config = JSON.parse(readFileSync(file, "utf8"));
const wanted = (process.env.IOS_APP_URL || config.server.url || "").trim();

let origin;
try {
  origin = new URL(wanted);
} catch {
  console.error(`IOS_APP_URL is not a valid address: "${wanted}"`);
  process.exit(1);
}
if (origin.protocol !== "https:" || origin.pathname !== "/" || origin.search || origin.hash) {
  console.error(
    `The app opens an https origin with no path, for example https://qa.example.org; got "${wanted}"`,
  );
  process.exit(1);
}

/** Writes a file only when its content changes, so the committed defaults stay as they are. */
function update(target, content) {
  let current = null;
  try {
    current = readFileSync(target, "utf8");
  } catch {
    // A missing file is written below.
  }
  if (current !== content) writeFileSync(target, content);
}

if (config.server.url !== origin.origin || config.server.allowNavigation?.join() !== origin.host) {
  config.server.url = origin.origin;
  config.server.allowNavigation = [origin.host];
  update(file, `${JSON.stringify(config, null, 2)}\n`);
}
// The local fallback pages are served from the app bundle, not from the server, so they need the address to
// send someone back to the platform.
update(
  new URL("../www/app-origin.js", import.meta.url),
  `window.ANETARI_ORIGIN = ${JSON.stringify(origin.origin)};\n`,
);
console.log(`The app opens ${origin.origin}`);
