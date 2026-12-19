import type { Metadata } from "next";
import { Art } from "./components/Art";
import { PublicFrame } from "./components/SiteChrome";
import { getPublicSession } from "./components/publicSession";

export const metadata: Metadata = {
  title: "Faqja nuk u gjet — Platforma e Anëtarësimit",
  robots: { index: false, follow: false },
};

export default async function NotFound() {
  const session = await getPublicSession();
  return (
    <PublicFrame session={session} mainClassName="status-page">
      <section className="status-card status-card-pictured" aria-labelledby="status-title">
        <div className="status-copy">
          <span className="section-kicker">FAQJA NUK U GJET</span>
          <h1 id="status-title">Kjo adresë nuk të çon askund.</h1>
          <p>Faqja mund të jetë zhvendosur ose adresa është shkruar gabim.</p>
          <div className="status-actions">
            <a className="button" href="/">
              Kthehu në faqen kryesore
            </a>
            {session ? (
              <a className="button button-outline" href={session.admin ? "/admin" : "/portal"}>
                {session.admin ? "Hap administratën" : "Hap portalin"}
              </a>
            ) : (
              <a className="button button-outline" href="/login?return_to=/portal">
                Hyr në portal
              </a>
            )}
          </div>
          <nav className="status-links" aria-label="Faqe të tjera">
            <a href="/#si-funksionon">Si funksionon</a>
            <a href="/qendrat">Qendrat</a>
            <a href="/donacione">Donacione</a>
            <a href="/legal">Privatësia dhe rregullat</a>
          </nav>
        </div>
        <div className="vs-frame status-art">
          <Art
            name="qendra"
            eager
            sizes="(max-width: 860px) calc(100vw - 50px), (max-width: 1200px) 44vw, 520px"
          />
        </div>
      </section>
    </PublicFrame>
  );
}
