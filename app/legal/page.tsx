import type { Metadata } from "next";
import { ConceptBar, PublicFooter, PublicHeader } from "../components/SiteChrome";

export const metadata: Metadata = {
  title: "Privatësia dhe rregullat — Platforma e Anëtarësimit",
  description: "Njoftimet për privatësinë, komunikimin, kontributet, qasshmërinë dhe kushtet e mjedisit QA.",
};

export default function LegalPage() {
  return (
    <main>
      <ConceptBar />
      <PublicHeader />
      <section className="legal-hero">
        <div className="section-kicker">PRIVATËSI QË NË PROJEKTIM</div>
        <h1>Privatësia, komunikimi dhe të drejtat e tua.</h1>
        <p>
          Këto njoftime përshkruajnë kontrollet e mjedisit publik QA. Teksti ligjor përfundimtar, kontakti
          zyrtar dhe afatet e ruajtjes duhet të miratohen para përdorimit me të dhëna reale.
        </p>
      </section>
      <div className="legal-layout">
        <aside>
          <a href="#privacy">Privatësia</a>
          <a href="#communications">Komunikimi</a>
          <a href="#contributions">Kontributet</a>
          <a href="#terms">Kushtet QA</a>
          <a href="#accessibility">Qasshmëria</a>
          <a href="#cookies">Cookies</a>
        </aside>
        <article>
          <section id="privacy">
            <h2>Njoftimi i privatësisë</h2>
            <p>
              Anëtarësimi në një parti politike zbulon bindje politike dhe përbën kategori të veçantë të të
              dhënave. Përpunimi real kërkon bazë ligjore të dokumentuar, pëlqim të qartë kur mbështetet në
              pëlqim, minimizim, kontroll të rreptë të qasjes dhe vlerësim të ndikimit.
            </p>
            <ul>
              <li>Identiteti, statusi dhe qendra shfaqen vetëm për role të autorizuara.</li>
              <li>Pëlqimi ruhet me version, tekst, kohë, metodë verifikimi dhe histori tërheqjeje.</li>
              <li>Të dhënat e ndjeshme kërkojnë enkriptim dhe kontrolle të verifikuara para prodhimit.</li>
              <li>Eksportet personale kërkojnë leje, qëllim dhe hyrje auditimi.</li>
              <li>Asnjë listë publike anëtarësh nuk lejohet.</li>
            </ul>
            <p>
              Burimi:{" "}
              <a
                href="https://gzk.rks-gov.net/ActDocumentDetail.aspx?ActID=18616&lang=en"
                target="_blank"
                rel="noreferrer"
              >
                Ligji Nr. 06/L-082 për Mbrojtjen e të Dhënave Personale ↗
              </a>
              .
            </p>
          </section>
          <section id="communications">
            <h2>Preferencat e komunikimit</h2>
            <p>
              Njoftimet brenda portalit për siguri dhe veprime të kërkuara ndahen nga emaili, SMS-i, telefoni
              dhe njoftimet push. Kanalet e jashtme janë të çaktivizuara paraprakisht dhe ndryshohen veçmas.
            </p>
            <p>
              Udhëzimi i AIP-së kërkon që partitë të mos përdorin email, SMS ose telefon pa pëlqim paraprak.
              Burimi:{" "}
              <a
                href="https://aip.rks-gov.net/agjencia-per-informim-dhe-privatesi-kerkon-nga-partite-politike-mbrojtjen-e-te-dhenave-personale-gjate-fushates-zgjedhore/"
                target="_blank"
                rel="noreferrer"
              >
                Agjencia për Informim dhe Privatësi ↗
              </a>
              .
            </p>
          </section>
          <section id="contributions">
            <h2>Rregullat e kontributeve</h2>
            <p>
              €5, €12 dhe €20 janë zgjedhje vullnetare kontributi. Ato nuk janë klasa anëtarësimi dhe nuk
              japin votë, qasje, ndikim apo privilegje shtesë. Kuota statutore, nëse miratohet, klasifikohet
              dhe paraqitet veçmas.
            </p>
            <ul>
              <li>Kontributi anonim ndalohet.</li>
              <li>Kufiri individual i paraqitur në QA është €2,000 për vit kalendarik.</li>
              <li>Rregulli ruhet me version dhe burim ligjor.</li>
              <li>Pagesa e përsëritur duhet të ndalet para tejkalimit.</li>
              <li>Dështimi i kontributit vullnetar nuk përfundon anëtarësinë.</li>
            </ul>
            <p>
              Burimet:{" "}
              <a
                href="https://gzk.rks-gov.net/ActDocumentDetail.aspx?ActID=2705"
                target="_blank"
                rel="noreferrer"
              >
                Ligji Nr. 03/L-174 ↗
              </a>{" "}
              dhe{" "}
              <a
                href="https://gzk.rks-gov.net/ActDocumentDetail.aspx?ActID=62600"
                target="_blank"
                rel="noreferrer"
              >
                ndryshimet e vitit 2022 ↗
              </a>
              .
            </p>
          </section>
          <section id="terms">
            <h2>Kushtet e mjedisit publik QA</h2>
            <p>
              Ky instalim është për kontroll cilësie dhe nuk ka autorizim për regjistrim zyrtar. Mos përdor
              emra, adresa, numra personalë, kontakte ose kredenciale reale. Mjedisi nuk merr pagesa dhe
              kanalet e jashtme të komunikimit nuk janë të aktivizuara.
            </p>
          </section>
          <section id="accessibility">
            <h2>Deklarata e qasshmërisë</h2>
            <p>
              Synimi i produktit është WCAG 2.2 AA: navigim me tastierë, fokus i dukshëm, strukturë semantike,
              mesazhe gabimi të qarta, kontrast i mjaftueshëm, objektiva të mëdha prekjeje dhe respektim i
              reduced motion.
            </p>
          </section>
          <section id="cookies">
            <h2>Cookies dhe ruajtja lokale</h2>
            <p>
              Mjedisi QA nuk aktivizon cookies marketingu. Seanca teknike përdor cookie të mbrojtur, HttpOnly
              dhe SameSite strict. Çdo analitikë ose preferencë tjetër kërkon kontroll të qartë sipas bazës
              ligjore të miratuar.
            </p>
          </section>
        </article>
      </div>
      <PublicFooter />
    </main>
  );
}
