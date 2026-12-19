import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const fileUrl = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(fileUrl(path), "utf8");

function loadTypeScript(path) {
  const code = ts.transpileModule(read(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  new Function("module", "exports", code)(compiled, compiled.exports);
  return compiled.exports;
}

function pngSize(path) {
  const bytes = readFileSync(fileUrl(path));
  assert.equal(bytes.subarray(1, 4).toString("latin1"), "PNG", `${path} must be a PNG file`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), bytes: bytes.length };
}

function withEnvironment(values, run) {
  const original = { ...process.env };
  try {
    for (const [name, value] of Object.entries(values)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    return run();
  } finally {
    process.env = original;
  }
}

test("absolute links follow PUBLIC_APP_URL and otherwise stay on the running runtime's own host", () => {
  const { siteOrigin } = loadTypeScript("app/site-url.ts");
  assert.equal(
    withEnvironment({ PUBLIC_APP_URL: "https://anetari.example.com/path?x=1" }, siteOrigin),
    "https://anetari.example.com",
  );
  const hostinger = withEnvironment({ PUBLIC_APP_URL: undefined, VV_HOSTINGER_RUNTIME: "1" }, siteOrigin);
  const sites = withEnvironment({ PUBLIC_APP_URL: undefined, VV_HOSTINGER_RUNTIME: undefined }, siteOrigin);
  assert.match(hostinger, /^https:\/\/[a-z0-9.-]+\.hostingersite\.com$/);
  assert.match(sites, /^https:\/\/[a-z0-9.-]+\.chatgpt\.site$/);
  for (const unusable of ["not a url", "javascript:alert(1)", "ftp://files.example.com"]) {
    assert.equal(
      withEnvironment({ PUBLIC_APP_URL: unusable, VV_HOSTINGER_RUNTIME: "1" }, siteOrigin),
      hostinger,
      `${unusable} must fall back to the runtime default`,
    );
  }
});

test("metadata, robots and the sitemap share one origin instead of hard-coded hosts", () => {
  for (const path of ["app/layout.tsx", "app/robots.ts", "app/sitemap.ts"]) {
    const source = read(path);
    assert.match(source, /siteOrigin\(\)/, `${path} must use the shared origin`);
    assert.doesNotMatch(source, /https?:\/\/[a-z0-9.-]+\.(chatgpt\.site|hostingersite\.com)/, path);
  }
  // A sitemap must not claim that every page changed at the moment it was requested.
  assert.doesNotMatch(read("app/sitemap.ts"), /new Date\(\)/);
});

test("the social image has the declared size and a sensible weight", () => {
  const image = pngSize("public/og.png");
  assert.deepEqual([image.width, image.height], [1200, 630]);
  assert.ok(image.bytes < 300_000, `og.png weighs ${image.bytes} bytes`);
  assert.match(read("app/layout.tsx"), /width: 1200, height: 630/);
});

test("every icon named by the manifest and the layout exists at its declared size", () => {
  const manifest = read("app/manifest.ts");
  const layout = read("app/layout.tsx");
  const declared = [...`${manifest}\n${layout}`.matchAll(/"(\/[a-z0-9-]+\.png)", sizes: "(\d+)x(\d+)"/g)];
  assert.ok(declared.length >= 5, "icons are expected in both files");
  for (const [, path, width, height] of declared) {
    const icon = pngSize(`public${path}`);
    assert.deepEqual([icon.width, icon.height], [Number(width), Number(height)], path);
  }
  assert.match(manifest, /purpose: "maskable"/);
  assert.match(manifest, /lang: "sq"/);
  assert.match(layout, /manifest: "\/manifest\.webmanifest"/);
  assert.match(layout, /themeColor/);
  assert.ok(statSync(fileUrl("public/apple-touch-icon.png")).size > 0);
});

test("the Node build writes compressed copies of its stylesheets and scripts", () => {
  assert.match(read("scripts/build-hostinger.mjs"), /\[cli, "build", "--precompress"\]/);
});
