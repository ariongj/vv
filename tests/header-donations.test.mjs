import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { compact } from "./support/source.mjs";

test("Donacione opens its dedicated page with a subtitle on desktop and mobile", async () => {
  const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
  const [header, mobile, styles, page] = await Promise.all([
    read("app/components/SiteChrome.tsx"),
    read("app/components/PublicMobileNavigation.tsx"),
    read("app/header-donations.css"),
    read("app/page.tsx"),
  ]);
  assert.match(
    compact(header),
    /<aclassName="header-donations"href="\/donacione"><span>Donacione<\/span><small>Kontribuoedheti<\/small><\/a>/,
  );
  assert.ok(header.indexOf('className="header-donations"') < header.indexOf('className="header-actions"'));
  assert.match(
    compact(mobile),
    /className="mobile-donations"href="\/donacione"onClick=\{\(\)=>setOpen\(false\)\}><span>Donacione<\/span><small>Kontribuoedheti/,
  );
  assert.match(styles, /color: var\(--accent-ink\)/);
  assert.match(styles, /border: 2px solid var\(--concept-red\)/);
  assert.match(styles, /min-height: 48px/);
  assert.match(compact(styles), /min-height:72px;gap:24px;justify-content:flex-start/);
  assert.match(page, /id="kontributet"/);
});
