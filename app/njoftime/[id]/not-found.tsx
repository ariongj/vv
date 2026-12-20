import type { Metadata } from "next";
import { Art } from "../../components/Art";
import { SafeLink as Link } from "../../components/SafeLink";
import { PublicFrame } from "../../components/SiteChrome";
import { getPublicSession } from "../../components/publicSession";

export const metadata: Metadata = {
  title: "Njoftimi nuk u gjet — Platforma e Anëtarësimit",
  robots: { index: false, follow: false },
};

/** A notice that is not public: unknown, still a draft, withdrawn or meant for one Centre. */
export default async function NoticeNotFound() {
  const session = await getPublicSession("/njoftime");
  return (
    <PublicFrame session={session} current="/njoftime" mainClassName="status-page">
      <section className="status-card status-card-pictured" aria-labelledby="status-title">
        <div className="status-copy">
          <span className="section-kicker">NJOFTIMI NUK U GJET</span>
          <h1 id="status-title">Ky njoftim nuk është publik.</h1>
          <p>
            Mund të jetë tërhequr, të jetë ende draft ose vetëm për anëtarët në portal; ose adresa është
            shkruar gabim.
          </p>
          <div className="status-actions">
            <Link className="button" href="/njoftime">
              Shiko njoftimet
            </Link>
            <Link className="button button-outline" href="/">
              Kthehu në faqen kryesore
            </Link>
          </div>
        </div>
        <div className="vs-frame status-art">
          <Art
            name="njoftimet"
            eager
            sizes="(max-width: 860px) calc(100vw - 50px), (max-width: 1200px) 44vw, 520px"
          />
        </div>
      </section>
    </PublicFrame>
  );
}
