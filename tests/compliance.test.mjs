import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("voluntary contributions are separated from membership rights", async () => {
  const [home, application, api, content] = await Promise.all([
    read("app/page.tsx"),
    read("app/apliko/ApplicationWizard.tsx"),
    read("app/api/demo/route.ts"),
    read("lib/content.ts"),
  ]);
  const combined = `${home}\n${application}`;
  assert.match(combined, /vullnetar/i);
  // The three suggested amounts are written through the shared money format ("5 €"), not hard-coded.
  assert.match(home, /SUGGESTED_AMOUNTS = \[5, 12, 20\]/);
  assert.match(home, /SUGGESTED_AMOUNTS\.map\(\(amount\) => \([\s\S]*?formatMoney\(amount\)/);
  assert.match(content, /5 €, 12 € dhe 20 €/);
  assert.match(combined, /të drejtat|drejta/i);
  assert.match(api, /2000/);
  assert.match(api, /anonymous|anonim/i);
});

test("communications use granular channel consent", async () => {
  const wizard = await read("app/apliko/ApplicationWizard.tsx");
  const api = await read("app/api/demo/route.ts");
  assert.match(wizard, /Email/);
  assert.match(wizard, /SMS/);
  assert.match(wizard, /Telefon/);
  assert.match(wizard, /consent/i);
  assert.match(api, /optionalChannels\.includes\(channel\) \? 1 : 0/);
  assert.match(api, /\["email", "sms", "phone", "push"\]/);
});

test("polls have leadership creation, eligibility, single-vote enforcement, and secret receipts", async () => {
  const [schema, api, member, admin] = await Promise.all([
    read("db/schema.ts"),
    read("app/api/demo/route.ts"),
    read("app/portal/PortalClient.tsx"),
    read("app/admin/VotingAdmin.tsx"),
  ]);
  assert.match(schema, /pollEligibility/);
  assert.match(schema, /pollVotes/);
  assert.match(api, /create_poll/);
  assert.match(api, /already voted|votuar|regjistruar tashmë/i);
  assert.match(api, /ballot_receipt_hash/);
  assert.match(api, /eligibilityFrozenAt/);
  assert.match(member, /Voto|votim/i);
  assert.match(admin, /Krijo votim|poll/i);
  assert.match(admin, /snapshot/i);
});

test("CMS content is targeted and checked against coordinator geography", async () => {
  const [runtime, api, cms] = await Promise.all([
    read("lib/demo-db.ts"),
    read("app/api/demo/route.ts"),
    read("app/admin/CmsAdmin.tsx"),
  ]);
  assert.match(runtime, /target_unit_id TEXT NOT NULL DEFAULT 'national'/);
  assert.match(api, /unitsForScope/);
  assert.match(api, /unitAllowedForScope\(current\.target_unit_id, scopedCenters\)/);
  assert.match(api, /v\.target_unit_id = 'national'/);
  assert.match(cms, /Njësia organizative/);
});

test("the public QA boundary is explicit while the verified VV icon renders as an image", async () => {
  const [chrome, landingStyles, readme] = await Promise.all([
    read("app/components/SiteChrome.tsx"),
    read("app/landing-unique.css"),
    read("README.md"),
  ]);
  assert.match(chrome, /MJEDIS PUBLIK QA/);
  assert.match(chrome, /MOS PËRDOR TË DHËNA PERSONALE REALE/);
  assert.match(chrome, /<img src="\/vv-logo\.png"/);
  assert.match(landingStyles, /\.vv-logo-mark img/);
  assert.match(readme, /fictional|fiktiv/i);
});

test("fictional runtime records are isolated from the production domain schema", async () => {
  const [runtime, api] = await Promise.all([read("lib/demo-db.ts"), read("app/api/demo/route.ts")]);
  for (const table of [
    "demo_membership_applications",
    "demo_consent_records",
    "demo_suggestions",
    "demo_contributions",
    "demo_polls",
    "demo_poll_votes",
    "demo_content_items",
    "demo_member_preferences",
    "demo_notifications",
    "demo_privacy_requests",
    "demo_volunteer_interests",
    "demo_audit_logs",
  ]) {
    assert.match(`${runtime}\n${api}`, new RegExp(table));
  }
});
