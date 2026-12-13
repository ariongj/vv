import type { Metadata } from "next";
import { chatGPTSignOutPath } from "../chatgpt-auth";
import { LogoutControl } from "../components/LogoutControl";
import { ConceptBar } from "../components/SiteChrome";

// What an administrative account sees at /portal. Staff is never a member, so the page calls forbidden() and the
// answer carries HTTP 403 and this page, in the manner of the console's page for an account without a role,
// instead of a success with a refusal inside it or a portal whose every button would be refused.
export const metadata: Metadata = {
  title: "Portali i Anëtarit",
  robots: { index: false, follow: false },
};

export default function PortalForbidden() {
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
