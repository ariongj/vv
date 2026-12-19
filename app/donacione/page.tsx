import type { Metadata } from "next";
import { Art } from "../components/Art";
import { ShellIcon } from "../components/ShellIcon";
import { PublicFrame } from "../components/SiteChrome";
import { getPublicSession } from "../components/publicSession";
import { GuestDonationPreview } from "./GuestDonationPreview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Donacione — Platforma e Anëtarësimit",
  description:
    "Zgjidh kontributin vullnetar si mysafir ose me llogarinë tënde. Mjedis testimi pa pagesa reale.",
  robots: { index: false, follow: false },
};

export default async function DonationsPage({
  searchParams,
}: {
  searchParams: Promise<{ menyra?: string }>;
}) {
  const [params, user] = await Promise.all([searchParams, getPublicSession("/donacione")]);
  const guest = params.menyra === "mysafir";
  // An administrative account does not contribute as a member: its way leads to the console's
  // Finance module, where contributions are followed, and never into the member portal. A staff
  // account whose roles do not open Finance is led to the console's front page instead.
  const staff = Boolean(user?.admin);
  const financeInConsole = Boolean(user?.adminModules.includes("finance"));
  const accountHref = user ? "/portal#contributions" : "/login?return_to=%2Fportal%23contributions";
  return (
    <PublicFrame session={user} className="donation-page" mainClassName="donation-layout">
      <section className="donation-intro" aria-labelledby="donation-title">
        <a className="donation-back" href={guest ? "/donacione" : "/"}>
          <span aria-hidden="true">←</span> {guest ? "Zgjidh mënyrën tjetër" : "Kthehu në faqen kryesore"}
        </a>
        <span className="section-kicker">KONTRIBUT VULLNETAR</span>
        <h1 id="donation-title">Kontribuo edhe ti.</h1>
        <p>Një kontribut vullnetar. Mënyrën e zgjedh ti — si mysafir ose me llogarinë tënde.</p>
        <div className="donation-principles">
          <p>Pa detyrim për anëtarësim.</p>
          <p>Pa ndryshim të të drejtave.</p>
          <p>Me qartësi në çdo hap.</p>
        </div>
        <a className="donation-rules" href="/legal#contributions">
          Lexo rregullat e kontributeve <span aria-hidden="true">→</span>
        </a>
        <div className="vs-frame vs-frame-left donation-art">
          <Art
            name="stenda"
            eager
            sizes="(max-width: 760px) calc(100vw - 40px), (max-width: 1200px) 40vw, 520px"
          />
        </div>
      </section>
      <section className="donation-workspace" id="kontributi" aria-label="Mënyra e kontributit">
        <div className="donation-qa">
          <strong>Version testimi · pa pagesë reale</strong>
          <p>Pagesat reale nuk janë aktivizuar. Mos vendos të dhëna karte, bankare apo personale reale.</p>
        </div>
        {guest ? (
          <GuestDonationPreview accountHref={staff ? null : accountHref} />
        ) : (
          <>
            <div className="donation-choice-heading">
              <span>FILLIMI</span>
              <h2>Si dëshiron të vazhdosh?</h2>
            </div>
            <a className="donation-choice" href="/donacione?menyra=mysafir#kontributi">
              <span className="vs-icon">
                <ShellIcon name="enter" size={24} />
              </span>
              <div>
                <h3>Si mysafir</h3>
                <p>Pa hapur llogari. Zgjidh shumën dhe shiko përmbledhjen e provës.</p>
                <strong>
                  Vazhdo si mysafir <span aria-hidden="true">→</span>
                </strong>
              </div>
            </a>
            {staff ? (
              <a className="donation-choice" href={financeInConsole ? "/admin#finance" : "/admin"}>
                <span className="vs-icon">
                  <ShellIcon name="grid" size={24} />
                </span>
                <div>
                  <h3>Në administratë</h3>
                  <p>
                    Llogaria jote është administrative dhe nuk kontribuon si anëtare.{" "}
                    {financeInConsole
                      ? "Kontributet e anëtarëve i ndjek te Financat."
                      : "Kontributet e anëtarëve i ndjekin rolet e financave dhe të auditimit."}
                  </p>
                  <strong>
                    {financeInConsole ? "Hap Financat në administratë" : "Hap administratën"}{" "}
                    <span aria-hidden="true">→</span>
                  </strong>
                </div>
              </a>
            ) : (
              <a className="donation-choice" href={accountHref}>
                <span className="vs-icon">
                  <ShellIcon name="user" size={24} />
                </span>
                <div>
                  <h3>Me llogari</h3>
                  <p>Hap zonën e kontributeve në portal dhe ndiq regjistrat e tu të testimit.</p>
                  <strong>
                    {user ? "Vazhdo me llogarinë time" : "Hyr dhe vazhdo"} <span aria-hidden="true">→</span>
                  </strong>
                </div>
              </a>
            )}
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
    </PublicFrame>
  );
}
