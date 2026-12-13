import type { Metadata } from "next";
import { AdminPlatform } from "./AdminClient";
import {
  chatGPTSignInPath,
  chatGPTSignOutPath,
  getAdminAccess,
  requireChatGPTUser,
  type AdminRole,
} from "../chatgpt-auth";
import { LogoutControl } from "../components/LogoutControl";
import { ConceptBar } from "../components/SiteChrome";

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
  if (!access.roles.length) {
    return (
      <div className="admin-denied-page">
        <ConceptBar />
        <main className="access-denied">
          <span>QASJE E KUFIZUAR</span>
          <h1>Kjo llogari nuk ka rol administrativ.</h1>
          <p>Je kyçur si anëtar. CRM/CMS kërkon një llogari administrative me rol të caktuar në server.</p>
          <div>
            <a className="button" href="/portal">
              Hap portalin e anëtarit
            </a>
            <LogoutControl className="text-link" href={chatGPTSignOutPath("/login?mode=admin")}>
              Dil dhe hyr si administrator
            </LogoutControl>
            <a className="text-link" href="/">
              Kthehu në faqen kryesore
            </a>
          </div>
        </main>
      </div>
    );
  }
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
