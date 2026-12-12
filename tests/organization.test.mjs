import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("organizational hierarchy scopes enrollment, events, and portal notifications", async () => {
  const [organization, runtime, api, application, structure, communications, portal, home, shell] =
    await Promise.all([
      read("lib/organization.ts"),
      read("lib/demo-db.ts"),
      read("app/api/demo/route.ts"),
      read("app/apliko/ApplicationWizard.tsx"),
      read("app/admin/Structure.tsx"),
      read("app/admin/Communications.tsx"),
      read("app/portal/PortalClient.tsx"),
      read("app/portal/Home.tsx"),
      read("app/components/ProductShell.tsx"),
    ]);
  for (const level of ["national", "center", "point"])
    assert.match(organization, new RegExp(`type: "${level}"`));
  assert.match(runtime, /demo_organization_units/);
  assert.match(runtime, /assigned_point_id/);
  assert.match(runtime, /local_point_id/);
  assert.match(api, /unitAllowedForScope/);
  assert.match(api, /campaign\.portal_delivered/);
  assert.match(api, /target_unit_id/);
  assert.match(application, /pointId/);
  assert.match(structure, /function OrganizationStructure/);
  assert.match(communications, /Dërgo në portal/);
  // The home screen of the portal names the Center and Point the member belongs to.
  assert.match(portal, /<Home\b/);
  assert.match(home, /function MemberAffiliation/);
  assert.match(home, /<MemberAffiliation\b/);
  assert.match(shell, /logoutHref/);
  assert.doesNotMatch(shell, /href="\/signout-with-chatgpt/);
});
