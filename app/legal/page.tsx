import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Art } from "../components/Art";
import { ShellIcon, type ShellIconName } from "../components/ShellIcon";
import { PublicFrame } from "../components/SiteChrome";
import { getPublicSession } from "../components/publicSession";
import { ANNUAL_CONTRIBUTION_CEILING_EUR } from "@/app/api/demo/rules";
import { formatDate, formatMoney } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Privatësia dhe rregullat — Platforma e Anëtarësimit",
  description: "Njoftimet për privatësinë, komunikimin, kontributet, qasshmërinë dhe kushtet e mjedisit QA.",
  alternates: { canonical: "/legal" },
};

/** The day this working text was last changed. */
const TEXT_UPDATED = "2026-12-12";

/** The parts of the page, each with the line icon that opens it in the contents and beside its heading. */
const SECTIONS: ReadonlyArray<{ id: string; label: string; icon: ShellIconName }> = [
  { id: "privacy", label: "Privatësia", icon: "lock" },
  { id: "communications", label: "Komunikimi", icon: "bell" },
  { id: "contributions", label: "Kontributet", icon: "heart" },
  { id: "terms", label: "Kushtet e testimit", icon: "clipboard" },
  { id: "conduct", label: "Kodi i sjelljes", icon: "users" },
  { id: "accessibility", label: "Qasshmëria", icon: "globe" },
  { id: "cookies", label: "Skedarët cookie", icon: "database" },
];

const ICON_OF = Object.fromEntries(SECTIONS.map((section) => [section.id, section.icon]));

/** The heading of a part, with its icon on a soft square before it. */
function PartTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div className="legal-head">
      <span className="vs-icon">
        <ShellIcon name={ICON_OF[id]} size={24} />
      </span>
      <h2 id={`${id}-title`}>{children}</h2>
    </div>
  );
}

export default async function LegalPage() {
  const session = await getPublicSession("/legal");
  return (
    <PublicFrame session={session} className="legal-page">
      <section className="legal-hero" aria-labelledby="legal-title">
        <div className="legal-hero-copy">
          <div className="section-kicker">PRIVATËSI QË NË PROJEKTIM</div>
          <h1 id="legal-title">Privatësia, komunikimi dhe të drejtat e tua.</h1>
          <p>
            Kontrollet e mjedisit publik të testimit. Teksti ligjor përfundimtar, kontakti zyrtar dhe afatet e
            ruajtjes miratohen para përdorimit me të dhëna reale.
          </p>
          <p className="legal-updated">
            Tekst pune për testim, i përditësuar më{" "}
            <time dateTime={TEXT_UPDATED}>{formatDate(TEXT_UPDATED)}</time>.
          </p>
        </div>
        <div className="vs-frame legal-art">
          <Art name="votimi" sizes="360px" />
        </div>
      </section>
      <div className="legal-layout">
        <nav aria-label="Përmbajtja e faqes">
          {SECTIONS.map((section) => (
            <a href={`#${section.id}`} key={section.id}>
              <ShellIcon name={section.icon} size={18} />
              {section.label}
            </a>
          ))}
        </nav>
        <article>
          <section id="privacy" aria-labelledby="privacy-title">
            <PartTitle id="privacy">Njoftimi i privatësisë</PartTitle>
            <p>
              Anëtarësimi në një parti politike zbulon bindje politike dhe përbën kategori të veçantë të të
              dhënave. Përpunimi real kërkon bazë ligjore të dokumentuar, pëlqim të qartë kur mbështetet në
              pëlqim, minimizim, kontroll të rreptë të qasjes dhe vlerësim të ndikimit.
            </p>
            <ul>
              <li>Identiteti, statusi dhe Qendra shfaqen vetëm për role të autorizuara.</li>
              <li>Pëlqimi ruhet me version, tekst, kohë, metodë verifikimi dhe histori tërheqjeje.</li>
              <li>Të dhënat e ndjeshme kërkojnë enkriptim dhe kontrolle të verifikuara para prodhimit.</li>
              <li>Eksportet personale kërkojnë leje, qëllim dhe shënim në regjistrin e auditimit.</li>
              <li>Nuk lejohet asnjë listë publike anëtarësh.</li>
            </ul>
            <p className="legal-source">
              Burimi:{" "}
              <a
                href="https://gzk.rks-gov.net/ActDocumentDetail.aspx?ActID=18616"
                target="_blank"
                rel="noreferrer"
              >
                Ligji Nr. 06/L-082 për Mbrojtjen e të Dhënave Personale ↗
              </a>
            </p>
          </section>
          <section id="communications" aria-labelledby="communications-title">
            <PartTitle id="communications">Preferencat e komunikimit</PartTitle>
            <p>
              Njoftimet brenda portalit për siguri dhe për veprime të kërkuara ndahen nga emaili, SMS-i,
              telefoni dhe njoftimet në pajisje. Kanalet e jashtme janë të çaktivizuara paraprakisht dhe
              ndryshohen veçmas, secili me pëlqimin e vet.
            </p>
            <p>
              Udhëzimi i Agjencisë për Informim dhe Privatësi kërkon që partitë të mos përdorin email, SMS ose
              telefon pa pëlqim paraprak.
            </p>
            <p className="legal-source">
              Burimi:{" "}
              <a
                href="https://aip.rks-gov.net/agjencia-per-informim-dhe-privatesi-kerkon-nga-partite-politike-mbrojtjen-e-te-dhenave-personale-gjate-fushates-zgjedhore/"
                target="_blank"
                rel="noreferrer"
              >
                Agjencia për Informim dhe Privatësi ↗
              </a>
            </p>
          </section>
          <section id="contributions" aria-labelledby="contributions-title">
            <PartTitle id="contributions">Rregullat e kontributeve</PartTitle>
            <p>
              {formatMoney(5)}, {formatMoney(12)} dhe {formatMoney(20)} janë zgjedhje vullnetare kontributi.
              Ato nuk janë klasa anëtarësimi dhe nuk japin votë, qasje, ndikim apo privilegje shtesë. Kuota
              statutore, nëse miratohet, klasifikohet dhe paraqitet veçmas.
            </p>
            <ul>
              <li>Kontributi anonim ndalohet.</li>
              <li>
                Kufiri individual i paraqitur në testim është {formatMoney(ANNUAL_CONTRIBUTION_CEILING_EUR)}{" "}
                për vit kalendarik.
              </li>
              <li>Rregulli ruhet me version dhe burim ligjor.</li>
              <li>Pagesa e përsëritur duhet të ndalet para tejkalimit të kufirit.</li>
              <li>Dështimi i një kontributi vullnetar nuk e përfundon anëtarësinë.</li>
            </ul>
            <p className="legal-source">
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
            </p>
          </section>
          <section id="terms" aria-labelledby="terms-title">
            <PartTitle id="terms">Kushtet e mjedisit publik të testimit</PartTitle>
            <p>
              Ky instalim shërben për kontroll cilësie dhe nuk ka autorizim për regjistrim zyrtar. Mos përdor
              emra, adresa, numra personalë, kontakte ose fjalëkalime reale. Mjedisi nuk merr pagesa dhe
              kanalet e jashtme të komunikimit nuk janë të aktivizuara.
            </p>
            <p>
              Platforma nuk dërgon email, prandaj fjalëkalimi i një llogarie testimi nuk mund të rivendoset.
              Nëse e harron, krijo një llogari të re me një adresë tjetër @example.com.
            </p>
          </section>
          <section id="conduct" aria-labelledby="conduct-title">
            <PartTitle id="conduct">Kodi i sjelljes dhe shqyrtimi njerëzor</PartTitle>
            <p>
              Ky është teksti i punës që pranohet në aplikim. Teksti përfundimtar miratohet nga organet e
              Lëvizjes para çdo përdorimi me të dhëna reale.
            </p>
            <h3>Si sillemi</h3>
            <ul>
              <li>Me respekt ndaj çdo personi, pa fyerje, kërcënime, ngacmim ose gjuhë urrejtjeje.</li>
              <li>
                Nuk ndajmë të dhënat e askujt tjetër: as emra, kontakte, fotografi, as qëndrimet që dikush
                shpreh në takime ose konsultime.
              </li>
              <li>
                Votimi dhe konsultimi janë të lirë: askush nuk kërkon nga tjetri të tregojë si votoi ose ta
                bëjë presion për një zgjedhje.
              </li>
              <li>Kontributi është vullnetar dhe nuk jep përparësi, poste ose të drejta të tjera.</li>
              <li>Ideja dhe propozimi kritikohen me argumente; personi që i sjell nuk sulmohet.</li>
            </ul>
            <h3>Si shqyrtohet aplikimi</h3>
            <ul>
              <li>
                Çdo aplikim e lexon një person i autorizuar i Qendrës ku shkon. Asnjë sistem automatik nuk
                vendos dhe askush nuk merr pikë ose renditje.
              </li>
              <li>
                Vendimi është njëri nga këto: miratim, kërkesë për informata shtesë ose refuzim. Çdo vendim ka
                një arsye të shkruar, që e sheh në portal.
              </li>
              <li>
                Shqyrtuesi nuk vendos për aplikimin e vet ose të një personi me të cilin ka konflikt interesi.
              </li>
              <li>
                Për një vendim me të cilin nuk pajtohesh, dërgon një kërkesë nga portali te «Kërkesat e mia»;
                e shqyrton një person tjetër, jo ai që vendosi herën e parë.
              </li>
              <li>Çdo vendim dhe çdo ndryshim statusi regjistrohet në ditarin e auditimit.</li>
            </ul>
          </section>
          <section id="accessibility" aria-labelledby="accessibility-title">
            <PartTitle id="accessibility">Deklarata e qasshmërisë</PartTitle>
            <p>
              Synimi i produktit është niveli AA i udhëzimeve WCAG 2.2: navigim me tastierë, fokus i dukshëm,
              strukturë semantike, mesazhe gabimi të qarta pranë fushës, kontrast i mjaftueshëm, objektiva të
              mëdha prekjeje dhe respektim i preferencës për më pak lëvizje në ekran.
            </p>
          </section>
          <section id="cookies" aria-labelledby="cookies-title">
            <PartTitle id="cookies">Skedarët cookie dhe ruajtja lokale</PartTitle>
            <p>
              Mjedisi i testimit nuk përdor skedarë cookie për marketing apo analitikë. Seanca e hyrjes mbahet
              me një cookie teknike të mbrojtur, të cilën skriptet e faqes nuk e lexojnë dot dhe që dërgohet
              vetëm te kjo faqe.
            </p>
            <p>
              Drafti i aplikimit ruhet përkohësisht në shfletuesin tënd dhe fshihet kur del nga llogaria ose
              kur e mbyll skedën. Çdo analitikë ose preferencë tjetër kërkon kontroll të qartë sipas bazës
              ligjore të miratuar.
            </p>
          </section>
        </article>
      </div>
    </PublicFrame>
  );
}
