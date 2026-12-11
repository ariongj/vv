import type { Metadata } from "next";
import { ConceptBar, PublicHeader, PublicFooter } from "../components/SiteChrome";
import { getChatGPTUser } from "../chatgpt-auth";
import { GuestDonationPreview } from "./GuestDonationPreview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Donacione — Kontribo edhe ti",
  description:
    "Zgjidh kontributin vullnetar si mysafir ose me llogarinë tënde. Mjedis testimi pa pagesa reale.",
  robots: { index: false, follow: false },
};

export default async function DonationsPage({
  searchParams,
}: {
  searchParams: Promise<{ menyra?: string }>;
}) {
  const [params, user] = await Promise.all([searchParams, getChatGPTUser()]);
  const guest = params.menyra === "mysafir";
  const accountHref = user ? "/portal#contributions" : "/login?return_to=%2Fportal%23contributions";
  return (
    <div className="landing-v2 donation-page">
      <ConceptBar />
      <PublicHeader />
      <main className="donation-layout" id="kontributi">
        <section className="donation-intro">
          <a className="donation-back" href={guest ? "/donacione" : "/"}>
            ← {guest ? "Zgjedh mënyrën tjetër" : "Kthehu në krye"}
          </a>
          <span className="section-kicker">KONTRIBUT VULLNETAR</span>
          <h1>
            Kontribo
            <br /> edhe ti.
          </h1>
          <p>Një kontribut vullnetar. Mënyrën e zgjedh ti — si mysafir ose me llogarinë tënde.</p>
          <div className="donation-principles">
            <p>Pa detyrim për anëtarësim.</p>
            <p>Pa ndryshim të të drejtave.</p>
            <p>Me qartësi në çdo hap.</p>
          </div>
          <a className="donation-rules" href="/legal#contributions">
            Lexo rregullat e kontributeve ↗
          </a>
        </section>
        <section className="donation-workspace" aria-label="Mënyra e kontributit">
          <div className="donation-qa">
            <strong>Version testimi · pa pagesë reale</strong>
            <p>Pagesat reale nuk janë aktivizuar. Mos vendos të dhëna karte, bankare apo personale reale.</p>
          </div>
          {guest ? (
            <GuestDonationPreview accountHref={accountHref} />
          ) : (
            <>
              <div className="donation-choice-heading">
                <span>FILLIMI</span>
                <h2>Si dëshiron të vazhdosh?</h2>
                <p>Zgjidh rrugën që të përshtatet.</p>
              </div>
              <a className="donation-choice" href="/donacione?menyra=mysafir#kontributi">
                <div>
                  <h3>Si mysafir</h3>
                  <p>Pa hapur llogari. Zgjidh shumën dhe shiko përmbledhjen e provës.</p>
                  <strong>
                    Vazhdo si mysafir <span aria-hidden="true">→</span>
                  </strong>
                </div>
              </a>
              <a className="donation-choice" href={accountHref}>
                <div>
                  <h3>Me llogari</h3>
                  <p>Hap zonën e kontributeve në portal dhe ndiq regjistrat e tu të testimit.</p>
                  <strong>
                    {user ? "Vazhdo me llogarinë time" : "Hyr dhe vazhdo"} <span aria-hidden="true">→</span>
                  </strong>
                </div>
              </a>
              {!user && (
                <p className="donation-account-note">
                  Nuk ke llogari?{" "}
                  <a href="/login?mode=register&return_to=%2Fportal%23contributions">
                    Krijo një llogari testimi
                  </a>{" "}
                  ose vazhdo si mysafir.
                </p>
              )}
            </>
          )}
          <p className="donation-footnote">Kontributi nuk krijon anëtarësi dhe nuk jep privilegje shtesë.</p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
