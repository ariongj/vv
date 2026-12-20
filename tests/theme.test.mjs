import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { compact } from "./support/source.mjs";
const css = readFileSync(new URL("../app/theme.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
test("approved palette is shared; dark mode requires both a phone viewport and OS preference", () => {
  for (const hex of [
    "141B2D",
    "F3F5F9",
    "FFFFFF",
    "E2E6EE",
    "5C6476",
    "C5CCD9",
    "D92831",
    "C81E27",
    "EEF1F7",
    "0F1420",
    "171E2E",
    "2A3347",
    "A2ABBE",
    "5D6980",
    "FF5C60",
  ])
    assert.ok(css.toLowerCase().includes("#" + hex.toLowerCase()), `palette colour #${hex}`);
  assert.match(css, /@media \(max-width: 760px\) and \(prefers-color-scheme: dark\)/);
  assert.match(compact(css), /01px2pxrgba\(20,27,45,0?\.05\),06px20px-12pxrgba\(20,27,45,0?\.18\)/);
});
test("headings use Manrope and body uses IBM Plex Sans with self-hosted font loaders", () => {
  assert.match(layout, /Manrope, IBM_Plex_Sans/);
  assert.match(layout, /latin-ext/);
  assert.ok(layout.indexOf('import "./theme.css"') > layout.indexOf('import "./header-donations.css"'));
  assert.match(compact(css), /body\{font-family:var\(--font-body\)/);
  assert.match(css, /font-family: var\(--font-heading\), Manrope/);
  // Text on a red fill keeps the label ink of the accent, in either theme.
  assert.match(compact(css), /\}\.toast\.error\{color:var\(--on-accent\);\}/);
});
test("action labels, muted text and red text retain readable contrast in both themes", () => {
  const luminance = (hex) => {
    const channels = hex
      .match(/../g)
      .map((c) => parseInt(c, 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  for (const [fg, bg] of [
    ["FFFFFF", "D92831"],
    ["141B2D", "FF5C60"],
    // Muted and red text are measured on the page tint and on the tinted
    // status surfaces, which are darker than white.
    ["5C6476", "F3F5F9"],
    ["5C6476", "FCEAEC"],
    ["5C6476", "F4EAC9"],
    ["5C6476", "E5F2E9"],
    ["C81E27", "F3F5F9"],
    ["C81E27", "FCEAEC"],
    ["A2ABBE", "171E2E"],
    ["FF5C60", "171E2E"],
  ]) {
    const values = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
    assert.ok((values[0] + 0.05) / (values[1] + 0.05) >= 4.5, `Contrast ${fg}/${bg}`);
  }
});
test("no stylesheet sets text below the floor of the type scale", () => {
  assert.match(css, /--text-2xs: 12px;/);
  const directory = new URL("../app/", import.meta.url);
  for (const file of readdirSync(directory).filter((name) => name.endsWith(".css"))) {
    const source = readFileSync(new URL(file, directory), "utf8");
    for (const [declaration, value] of source.matchAll(/(?<![\w-])font(?:-size)?\s*:\s*([^;}]+)/g)) {
      // The leading length is the size itself, or the minimum of a clamp().
      const size = value.match(/(\d*\.?\d+)(px|rem)\b/);
      if (!size) continue;
      const pixels = Number(size[1]) * (size[2] === "rem" ? 16 : 1);
      assert.ok(pixels >= 12, `${file}: ${declaration.trim()}`);
    }
  }
});
test("the QA ribbon is set at the size of the portal's badges on every screen", () => {
  // At 12px the ribbon still keeps to one line from 320px wide: the short wording on phones, the full one above.
  for (const file of ["globals.css", "mobile.css"]) {
    const source = readFileSync(new URL(`../app/${file}`, import.meta.url), "utf8");
    const blocks = [...source.matchAll(/\.concept-ribbon \{([^}]*)\}/g)].map((match) => match[1]);
    assert.ok(blocks.length > 0, file);
    for (const block of blocks.filter((body) => /font-size/.test(body)))
      assert.match(block, /font-size: var\(--text-xs\);/, file);
  }
});
test("focus ring and empty states are defined once and follow their surface", () => {
  const globals = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(compact(globals), /:focus-visible\{outline:3pxsolidvar\(--focus\);outline-offset:2px;?\}/);
  assert.match(compact(globals), /\.empty-state\{[^}]*background:var\(--surface\);color:var\(--ink\)/);
  assert.match(compact(css), /--focus:var\(--focus-ring-inverse\)/);
  assert.match(compact(css), /--focus:var\(--on-accent\)/);
  // A focused field must not look like an invalid one: the ring is not the red of errors.
  const ring = /--focus-ring:(#[0-9a-f]{6})/.exec(compact(css))?.[1];
  assert.ok(ring, "a focus ring colour is defined");
  for (const red of ["#d92831", "#c81e27", "#ff5c60"]) assert.notEqual(ring, red);
});
