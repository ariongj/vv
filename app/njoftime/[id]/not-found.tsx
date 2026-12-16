import type { Metadata } from "next";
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
      <section className="status-card" aria-labelledby="status-title">
        <span className="section-kicker">NJOFTIMI NUK U GJET</span>
        <h1 id="status-title">Ky njoftim nuk është publik.</h1>
        <p>
          Mund të jetë tërhequr, të jetë ende draft ose të jetë vetëm për anëtarët në portal; ndoshta edhe
          adresa është shkruar gabim. Njoftimet e publikuara janë në listë, më të rejat në krye.
        </p>
        <div className="status-actions">
          <Link className="button" href="/njoftime">
            Shiko njoftimet
          </Link>
          <Link className="button button-outline" href="/">
            Kthehu në faqen kryesore
          </Link>
        </div>
      </section>
    </PublicFrame>
  );
}
