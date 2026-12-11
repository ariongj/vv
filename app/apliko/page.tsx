import type { Metadata } from "next";
import { ApplicationWizard } from "./ApplicationWizard";
import { requireChatGPTUser } from "../chatgpt-auth";
import { ensureDemoTables } from "@/lib/demo-db";
import { ProvisionalMark } from "../components/SiteChrome";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Apliko — Platforma e Anëtarësimit",
  description: "Proces i qartë dhe i mbrojtur për aplikimin e anëtarësimit në mjedisin QA.",
  robots: { index: false, follow: false },
};

export default async function ApplyPage() {
  const user = await requireChatGPTUser("/apliko");
  const db = await ensureDemoTables();
  const existing = await db
    .prepare(
      `SELECT a.reference_number FROM demo_application_profiles p
    JOIN demo_membership_applications a ON a.id = p.application_id WHERE p.auth_user_id = ? LIMIT 1`,
    )
    .bind(user.userId)
    .first<{ reference_number: string }>();
  const linked = await db
    .prepare(
      "SELECT member_id FROM demo_member_account_links WHERE user_id = ? AND status = 'active' LIMIT 1",
    )
    .bind(user.userId)
    .first();
  if (existing || linked)
    return (
      <main className="receipt-page">
        <header>
          <ProvisionalMark />
          <a href="/portal">Portali</a>
        </header>
        <section className="receipt-document">
          <span className="section-kicker">LLOGARIA JOTE</span>
          <h1>{existing ? "Aplikimi yt është ruajtur." : "Anëtarësia është e lidhur."}</h1>
          <p>Nuk nevojitet aplikim tjetër. Hap portalin për statusin dhe hapat e ardhshëm.</p>
          {existing && (
            <p>
              Referenca: <strong>{existing.reference_number}</strong>
            </p>
          )}
          <a className="button" href="/portal#dashboard">
            Hap aplikimin ekzistues →
          </a>
        </section>
      </main>
    );
  return (
    <ApplicationWizard session={{ userId: user.userId, displayName: user.displayName, email: user.email }} />
  );
}
