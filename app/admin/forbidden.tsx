import type { Metadata } from "next";
import { chatGPTSignOutPath } from "../chatgpt-auth";
import { LogoutControl } from "../components/LogoutControl";
import { ConceptBar } from "../components/SiteChrome";

// What a signed-in account without an administrative role sees at /admin. The page calls forbidden(), so the
// answer carries HTTP 403 and this page, rather than a success with a refusal inside it.
export const metadata: Metadata = {
  title: "Administrata — Platforma e Anëtarësimit",
  robots: { index: false, follow: false },
};

export default function AdminForbidden() {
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
