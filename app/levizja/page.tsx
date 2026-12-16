import type { Metadata } from "next";
import { SafeLink as Link } from "../components/SafeLink";
import { PublicFrame } from "../components/SiteChrome";
import { getAccountNextStep, getPublicSession } from "../components/publicSession";
import { JoinBand } from "../components/site/JoinBand";
import { OfficialLink } from "../components/site/OfficialLink";
import { PageHero } from "../components/site/PageHero";
import { SectionHead } from "../components/site/SectionHead";
import { sitePageMetadata } from "../components/site/metadata";
import { OFFICIAL_LINKS, PUBLISHED_STATUTE_PDF, type OfficialLinkName } from "@/lib/official-links";
import { STATUTORY_STRUCTURE } from "@/lib/organization";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return sitePageMetadata({
    path: "/levizja",
    title: "Lëvizja — Platforma e Anëtarësimit",
    description:
      "Si organizohet Lëvizja sipas statutit të publikuar, si funksionon anëtarësimi në këtë platformë dhe ku gjendet faqja zyrtare. Koncept me të dhëna fiktive.",
  });
}

type StatutoryLevel = (typeof STATUTORY_STRUCTURE)[number]["level"];

/**
 * What each level of the published statute stands for in this platform. The statute is quoted only
 * through STATUTORY_STRUCTURE; these lines describe the concept, not the movement. `scale` sizes the
 * level's square, from the neighbourhood to the national level.
 */
const LEVEL_IN_PLATFORM: Record<
  StatutoryLevel,
  { scale: "point" | "center" | "national"; place: string; platform: string }
> = {
  "Niveli i Pikës": {
    scale: "point",
    place: "Lagjja ose fshati",
    platform:
      "Në aplikim zgjedh Pikën e lagjes ose të fshatit tënd. Pikat në këtë koncept janë ilustruese, jo zyra të verifikuara.",
  },
  "Niveli i Qendrës": {
    scale: "center",
    place: "Komuna",
    platform:
      "Ekipi i Qendrës së komunës shqyrton aplikimet, mban takimet dhe u përgjigjet ideve të anëtarëve.",
  },
  "Niveli kombëtar": {
    scale: "national",
    place: "Organet qendrore",
    platform:
      "Njoftimet dhe ngjarjet kombëtare janë publike në këtë faqe. Ato të një Qendre shfaqen vetëm në portal: njoftimet për anëtarët e saj, takimet publike edhe për ata që kanë aplikuar aty.",
  },
};

/** The sections of the official site this page leads to, each with what a visitor finds there. */
const OFFICIAL_SECTIONS: Array<{ link: OfficialLinkName; title: string; text: string }> = [
  { link: "statute", title: "Statuti", text: "Teksti i statutit, ashtu siç e publikon Lëvizja." },
  { link: "organigram", title: "Organogrami", text: "Organet e Lëvizjes, siç i paraqet faqja zyrtare." },
  { link: "government", title: "Qeverisja", text: "Qeveria dhe ministritë, sipas faqes zyrtare." },
  { link: "programme", title: "Alternativa", text: "Programi i Lëvizjes, i plotë, në faqen e saj." },
  {
    link: "news",
    title: "Lajme",
    text: "Lajmet e Lëvizjes. Njoftimet e kësaj platforme janë vetëm tekste shembull.",
  },
  {
    link: "financialReports",
    title: "Raportet financiare",
    text: "Raportet financiare që publikon Lëvizja.",
  },
];

/** Further pages of the official site, offered as plain links below the cards. */
const MORE_OFFICIAL: Array<{ link: OfficialLinkName; label: string }> = [
  { link: "parliamentaryGroup", label: "Grupi parlamentar" },
  { link: "localGovernment", label: "Qeverisja lokale" },
  { link: "municipalCouncillors", label: "Këshilltarët komunalë" },
  { link: "priorities", label: "Prioritetet" },
  { link: "centres", label: "Qendrat" },
  { link: "home", label: "Faqja kryesore" },
];

export default async function MovementPage() {
  const [session, next] = await Promise.all([getPublicSession("/levizja"), getAccountNextStep()]);
  // Activation links a membership from the old register to an account; a staff account has none to link.
  const activateHref = session ? "/aktivizo" : "/login?return_to=%2Faktivizo";

  return (
    <PublicFrame session={session} current="/levizja">
      <PageHero
        kicker="LËVIZJA · SIPAS STATUTIT TË PUBLIKUAR"
        title="Si organizohet Lëvizja."
        lead="Pika, Qendra dhe niveli kombëtar, ashtu siç i përshkruan statuti i publikuar, dhe si lidhet anëtarësimi në këtë platformë me to."
      >
        <a className="button" href="#struktura">
          Shiko organizimin <span aria-hidden="true">↓</span>
        </a>
        <a className="text-link" href="#anetaresimi">
          Si funksionon anëtarësimi
        </a>
        <p className="vs-levizja-concept">
          Koncept jozyrtar me të dhëna fiktive.{" "}
          <OfficialLink className="vs-link" href={OFFICIAL_LINKS.home}>
            Faqja zyrtare e Lëvizjes
          </OfficialLink>
        </p>
      </PageHero>

      <section id="struktura" className="vs-section" aria-labelledby="struktura-title">
        <div className="vs-inner">
          <SectionHead id="struktura-title" kicker="ORGANIZIMI" title="Pika, Qendra dhe niveli kombëtar.">
            Statuti i publikuar parashikon organizim në Pika, në Qendra dhe në nivel kombëtar. Për secilin
            nivel, këtu janë organet dhe përgjegjësitë që përmend statuti, dhe çfarë përfaqëson niveli në këtë
            platformë.
          </SectionHead>

          <ol className="vs-levizja-levels">
            {STATUTORY_STRUCTURE.map((level) => {
              const place = LEVEL_IN_PLATFORM[level.level];
              return (
                <li key={level.level} className="vs-card vs-levizja-level">
                  <span className={`vs-levizja-mark vs-levizja-mark-${place.scale}`} aria-hidden="true">
                    <span />
                  </span>
                  <span className="vs-chip">{place.place}</span>
                  <h3>{level.level}</h3>
                  <div className="vs-levizja-lists">
                    <div>
                      <h4>Organet</h4>
                      <ul>
                        {level.bodies.map((body) => (
                          <li key={body}>{body}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4>Udhëheqja dhe përgjegjësitë</h4>
                      <ul>
                        {level.leadership.map((role) => (
                          <li key={role}>{role}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="vs-levizja-platform">
                    <h4>Në këtë platformë</h4>
                    <p>{place.platform}</p>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="vs-levizja-notes">
            <div className="vs-note">
              <strong>Burimi: statuti i publikuar, me rishikimin e 26 dhjetorit 2021.</strong>
              <p>
                Organet dhe përgjegjësitë më lart vijnë nga statuti që e publikon KQZ-ja. Nuk është teksti
                aktual i verifikuar i statutit: Lëvizja duhet t’i konfirmojë organizimin, procedurat dhe rolet
                para çdo përdorimi zyrtar.
              </p>
              <div className="vs-levizja-note-links">
                <OfficialLink
                  className="text-link"
                  href={PUBLISHED_STATUTE_PDF}
                  note="dokument PDF në faqen e KQZ-së, hapet në skedë të re"
                >
                  Statuti i publikuar nga KQZ-ja
                </OfficialLink>
                <OfficialLink className="text-link" href={OFFICIAL_LINKS.statute}>
                  Statuti në faqen zyrtare
                </OfficialLink>
              </div>
            </div>
            <div className="vs-note">
              <strong>Mërgata</strong>
              <p>
                Statuti i publikuar parashikon edhe organizim në mërgatë. Ky koncept ende nuk e modelon: një
                anëtar që jeton jashtë vendit aplikon përmes Qendrës së një komune në Kosovë.
              </p>
              <div className="vs-levizja-note-links">
                <Link className="text-link" href="/qendrat#mergata">
                  Si aplikon nga mërgata <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="faqja-zyrtare" className="vs-section vs-band-dark" aria-labelledby="faqja-zyrtare-title">
        <div className="vs-inner">
          <SectionHead
            id="faqja-zyrtare-title"
            kicker="FAQJA ZYRTARE"
            title="Përmbajtja e Lëvizjes është në faqen e saj."
          >
            Ky koncept nuk e zëvendëson faqen zyrtare dhe nuk kopjon përmbajtje prej saj. Statutin,
            organogramin, qeverisjen, programin, lajmet dhe raportet financiare i gjen atje. Çdo lidhje hapet
            në skedë të re.
          </SectionHead>

          <ul className="vs-grid vs-levizja-official">
            {OFFICIAL_SECTIONS.map((item) => (
              <li key={item.link}>
                <OfficialLink className="vs-card vs-card-link" href={OFFICIAL_LINKS[item.link]}>
                  <span className="vs-chip">Faqja zyrtare</span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </OfficialLink>
              </li>
            ))}
          </ul>

          <div className="vs-levizja-more">
            <h3 id="edhe-zyrtare-title">Edhe në faqen zyrtare</h3>
            <ul aria-labelledby="edhe-zyrtare-title">
              {MORE_OFFICIAL.map((item) => (
                <li key={item.link}>
                  <OfficialLink className="vs-levizja-pill" href={OFFICIAL_LINKS[item.link]}>
                    {item.label}
                  </OfficialLink>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section id="anetaresimi" className="vs-section vs-band-paper" aria-labelledby="anetaresimi-title">
        <div className="vs-inner">
          <SectionHead
            id="anetaresimi-title"
            kicker="ANËTARËSIMI NË KËTË PLATFORMË"
            title="Nga aplikimi te vendimi, me arsye të shkruar."
          >
            Kështu ecën një kërkesë në këtë koncept. Për anëtarësim zyrtar vlejnë statuti dhe procedurat e
            miratuara nga Lëvizja, dhe një llogari këtu nuk të bën anëtar.
          </SectionHead>

          <div className="vs-levizja-membership">
            <ol className="vs-levizja-flow">
              <li>
                <h3>Aplikon</h3>
                <p>
                  Hap një llogari dhe plotëson aplikimin: zgjedh Qendrën e komunës dhe Pikën e lagjes, pastaj
                  kontrollon të dhënat dhe deklaratat. Asgjë nuk dorëzohet pa e rishikuar ti.
                </p>
              </li>
              <li>
                <h3>Qendra e shqyrton</h3>
                <p>
                  Koordinatori i Qendrës së komunës tënde e shqyrton kërkesën. Nëse mungon diçka, të kërkon
                  informata shtesë, dhe kërkesën e tij e sheh në portal.
                </p>
              </li>
              <li>
                <h3>Vendimi, me arsye</h3>
                <p>
                  Aprovimi ose refuzimi vjen gjithmonë me një arsye të shkruar, që e lexon në portal. Një
                  aplikim të refuzuar mund ta rihapë vetëm një koordinator që nuk e ka refuzuar vetë.
                </p>
              </li>
              <li>
                <h3>Vazhdon në portal</h3>
                <p>Pas aprovimit, takimet, njoftimet dhe konsultimet e Qendrës tënde i gjen në portal.</p>
              </li>
            </ol>

            <div className="vs-levizja-aside">
              <div className="vs-card vs-levizja-activate">
                <span className="vs-chip vs-chip-red">Anëtar ekzistues</span>
                <h3>Je tashmë anëtar?</h3>
                <p>
                  Nëse je në regjistrin e anëtarëve, nuk aplikon sërish: kërkon që anëtarësia jote të lidhet
                  me llogarinë e portalit. Një person i autorizuar e krahason kërkesën me regjistrin dhe
                  vendos, me arsye të shkruar.
                </p>
                {!session?.admin && (
                  <Link className="text-link" href={activateHref}>
                    Aktivizo anëtarësinë <span aria-hidden="true">→</span>
                  </Link>
                )}
              </div>
              <div className="vs-note">
                <strong>Rolet në konsolë nuk janë tituj statutorë.</strong>
                <p>
                  Koordinimi, financat, privatësia dhe auditimi janë leje teknike në konsolën e ekipit. Secili
                  rol sheh vetëm Qendrat dhe modulet që i janë caktuar.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <JoinBand session={session} next={next} />
    </PublicFrame>
  );
}
