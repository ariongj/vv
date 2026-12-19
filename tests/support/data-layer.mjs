// Loads lib/demo-db.ts for node:test against the Node SQLite adapter, the same
// pairing the Hostinger build makes when it aliases "cloudflare:workers".
import { readFileSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const lib = new URL("../../lib/", import.meta.url);

export async function temporaryDatabasePath(label = "data-layer") {
  return path.join(await mkdtemp(path.join(tmpdir(), `vv-${label}-`)), "qa.sqlite");
}

/**
 * A fresh instance of the data layer and of the adapter, both bound to
 * `databasePath`. Each call behaves like a new server process on that file.
 * Close the returned `db` before starting another instance.
 */
export async function startDataLayer(databasePath) {
  const instance = crypto.randomUUID();
  const adapterUrl = new URL(`node-cloudflare-env.ts?instance=${instance}`, lib).href;
  const source = readFileSync(new URL("demo-db.ts", lib), "utf8");
  const code = ts
    .transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    })
    .outputText.replace('"cloudflare:workers"', JSON.stringify(adapterUrl))
    .replace('"./admin-credential"', JSON.stringify(new URL("admin-credential.ts", lib).href))
    .replace('"./organization"', JSON.stringify(new URL("organization.ts", lib).href))
    .replace('"./qa-activity.mjs"', JSON.stringify(new URL("qa-activity.mjs", lib).href));
  const directory = await mkdtemp(path.join(tmpdir(), "vv-data-layer-module-"));
  const file = path.join(directory, "demo-db.mjs");
  await writeFile(file, code);
  // The adapter reads the path each time it opens the file, also after a
  // close, so the variable stays set. node:test runs every file in a process
  // of its own, and tests inside a file run one after another.
  process.env.VV_DATA_PATH = databasePath;
  const { env } = await import(adapterUrl);
  const layer = await import(pathToFileURL(file).href);
  return { ...layer, db: env.DB, moduleFile: file };
}

/**
 * The data layer as `startDataLayer` gives it, with the readers of the public pages
 * (lib/public-site.ts) bound to the same instance as `site`.
 */
export async function startPublicSite(databasePath) {
  const layer = await startDataLayer(databasePath);
  const code = ts
    .transpileModule(readFileSync(new URL("public-site.ts", lib), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    })
    .outputText.replace('"./demo-db"', JSON.stringify(pathToFileURL(layer.moduleFile).href))
    .replace('"./content-language"', JSON.stringify(new URL("content-language.ts", lib).href));
  const file = path.join(path.dirname(layer.moduleFile), "public-site.mjs");
  await writeFile(file, code);
  return { ...layer, site: await import(pathToFileURL(file).href) };
}
