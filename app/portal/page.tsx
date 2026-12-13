import type { Metadata } from "next";
import { MemberPortal } from "./PortalClient";
import { chatGPTSignOutPath, isAdminUser, requireChatGPTUser } from "../chatgpt-auth";
import { LogoutControl } from "../components/LogoutControl";
import { ConceptBar } from "../components/SiteChrome";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Portali i Anëtarit",
  description: "Portal mobil për statusin, ngjarjet, idetë, votimet, kontributet dhe privatësinë.",
  robots: { index: false, follow: false },
};
export default async function PortalPage() {
  const user = await requireChatGPTUser("/portal");
  // An administrative account is staff, never a member: the data API refuses it every member action.
  // It is told so here, in the manner of the console's page for an account without a role, instead
  // of being handed a portal whose every button would be refused.
  if (isAdminUser(user)) {
    return (
      <div className="admin-denied-page">
        <ConceptBar />
        <main className="access-denied">
          <span>LLOGARI ADMINISTRATIVE</span>
          <h1>Kjo llogari është administrative.</h1>
          <p>
            Portali është për anëtarët: aplikimi, takimet, votimet dhe kontributet hapen me llogari anëtari.
            Llogaria e administratës nuk vepron si anëtare; punën e saj e gjen në administratë.
          </p>
          <div>
            <a className="button" href="/admin">
              Hap administratën
            </a>
            <LogoutControl
              className="text-link"
              href={chatGPTSignOutPath("/login?mode=login&return_to=%2Fportal")}
            >
              Dil dhe hyr si anëtar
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
    <MemberPortal
      session={{ displayName: user.displayName, email: user.email }}
      logoutHref={chatGPTSignOutPath("/login")}
    />
  );
}
