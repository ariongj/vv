// The console modules a public page leads a staff account to. A module opens only for the roles
// whose console holds it (the role modules in app/admin/AdminClient.tsx); a role without it would
// land on a refusal there, so the public page then leads to the administration's front page.

import type { AdminRole } from "@/app/chatgpt-auth";

export type StaffModule = "events" | "finance" | "cms";

const MODULE_ROLES: Record<StaffModule, readonly AdminRole[]> = {
  events: ["coordinator", "auditor"],
  finance: ["finance", "auditor"],
  cms: ["coordinator", "auditor"],
};

/** The modules of this list that at least one of the roles holds. */
export function staffModules(roles: readonly AdminRole[]): StaffModule[] {
  return (Object.keys(MODULE_ROLES) as StaffModule[]).filter((name) =>
    MODULE_ROLES[name].some((role) => roles.includes(role)),
  );
}
