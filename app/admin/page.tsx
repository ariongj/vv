import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { AdminPlatform } from "./AdminClient";
import {
  chatGPTSignInPath,
  chatGPTSignOutPath,
  getAdminAccess,
  requireChatGPTUser,
  type AdminRole,
} from "../chatgpt-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Administrata — Platforma e Anëtarësimit",
  description: "Qendër operative për anëtarësi, financa, komunikim, ngjarje, privatësi dhe auditim.",
  robots: { index: false, follow: false },
};
const ROLES: AdminRole[] = ["coordinator", "finance", "privacy", "auditor"];

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ rol?: string }> }) {
  const params = await searchParams;
  // The role named in the address survives a sign-in, a reload and a bookmark.
  const named = ROLES.find((role) => role === params.rol);
  const user = await requireChatGPTUser(named ? `/admin?rol=${named}` : "/admin");
  const access = getAdminAccess(user);
  // An account without an administrative role gets 403 and the page in forbidden.tsx, which says so in words.
  if (!access.roles.length) forbidden();
  return (
    <AdminPlatform
      administrator={{ displayName: user.displayName, email: user.email }}
      allowedRoles={access.roles}
      initialRole={named && access.roles.includes(named) ? named : undefined}
      assignmentScope={access.centerIds.includes("*") || !access.centerIds.length ? "national" : "centers"}
      logoutHref={chatGPTSignOutPath("/login?mode=admin")}
      signInHref={chatGPTSignInPath(named ? `/admin?rol=${named}` : "/admin")}
    />
  );
}
