// The app's own checks that need no phone: the shared website files stay free of
// anything the app cannot run, and no screen labels things with ordinal numbers.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("..", import.meta.url));
const repoRoot = join(appRoot, "..");

function sharedFiles() {
  const metro = readFileSync(join(appRoot, "metro.config.js"), "utf8");
  const list = metro.slice(
    metro.indexOf("const SHARED = ["),
    metro.indexOf("];", metro.indexOf("const SHARED = [")),
  );
  return [...list.matchAll(/"([^"]+\.ts)"/g)].map((match) => match[1]);
}

function sourceFiles(folder) {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

test("the shared website modules import only each other and touch no browser API at load", () => {
  const shared = sharedFiles();
  assert.ok(shared.length >= 6, "metro.config.js lists the shared files");
  const allowed = new Set(shared.map((file) => `@/${file.replace(/\.ts$/, "")}`));
  for (const file of shared) {
    const text = readFileSync(join(repoRoot, file), "utf8");
    for (const [, specifier] of text.matchAll(/^import[^"']*["']([^"']+)["']/gm))
      assert.ok(allowed.has(specifier), `${file} imports ${specifier}, which the app cannot load`);
    assert.doesNotMatch(text, /^"use client"|^import .*from "react"/m, `${file} must stay free of React`);
    // Top-level code runs when the app loads the module; browser objects may appear only inside functions.
    for (const line of text.split("\n").filter((row) => /^(const|let|export const)\b/.test(row)))
      assert.doesNotMatch(line, /\b(window|document|localStorage|sessionStorage)\./, `${file}: ${line}`);
  }
});

test("every import of the app reaches only the shared files", () => {
  const allowed = new Set(sharedFiles().map((file) => `@/${file.replace(/\.ts$/, "")}`));
  for (const file of sourceFiles(join(appRoot, "src"))) {
    const text = readFileSync(file, "utf8");
    for (const [, specifier] of text.matchAll(/from ["'](@\/[^"']+)["']/g))
      assert.ok(allowed.has(specifier), `${file} imports ${specifier}`);
  }
});

test("no screen numbers its items, steps or sections", () => {
  for (const file of sourceFiles(join(appRoot, "src"))) {
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /padStart\(2, "0"\)\}?\s*[.)]?\s*</, `${file} pads an index for display`);
    assert.doesNotMatch(text, /\b(Hapi|Step) \$\{/, `${file} shows a step counter`);
    assert.doesNotMatch(
      text,
      /\$\{[^}]*(index|step|i) \+ 1\}\s*(\/|nga|of)\s*\$\{/,
      `${file} shows "x of y"`,
    );
    assert.doesNotMatch(text, />\s*\{\s*(index|i) \+ 1\s*\}/, `${file} prints an ordinal`);
  }
});

test("the app opens the QA deployment unless told otherwise, and only over https", () => {
  const config = readFileSync(join(appRoot, "app.config.ts"), "utf8");
  assert.match(config, /DEFAULT_API_URL = "https:\/\/[a-z0-9.-]+"/);
  assert.match(config, /must be an https origin/);
  assert.match(config, /userInterfaceStyle: "automatic"/);
});

test("the app sends its session only as a bearer token and names itself", () => {
  const api = readFileSync(join(appRoot, "src/lib/api.ts"), "utf8");
  assert.match(api, /\[APP_HEADER\]: "app"/);
  assert.match(api, /headers\.Authorization = `Bearer \$\{token\}`/);
  assert.match(api, /credentials: "omit"/);
  const secure = readFileSync(join(appRoot, "src/lib/secure.ts"), "utf8");
  assert.match(
    secure,
    /SecureStore\.setItemAsync\(key, value, \{\s*keychainAccessible: SecureStore\.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,?\s*\}\)/,
  );
});

test("every screen carries the test-data line, and the card its own", () => {
  const screens = sourceFiles(join(appRoot, "src", "app")).filter((file) =>
    /<Screen[\s>]/.test(readFileSync(file, "utf8")),
  );
  assert.ok(screens.length >= 10, "the screens are found");
  for (const file of screens) {
    const text = readFileSync(file, "utf8");
    if (file.endsWith("card.tsx"))
      assert.match(text, /Mjedis testimi[\s\S]*Nuk vlen si dëshmi zyrtare/, file);
    else assert.match(text, /<QaBanner \/>/, file);
  }
});
