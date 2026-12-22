import type { Metadata } from "next";
import { Art } from "../components/Art";
import { SafeLink as Link } from "../components/SafeLink";
import { PublicFrame } from "../components/SiteChrome";
import { getAccountNextStep, getPublicSession } from "../components/publicSession";
import { JoinBand } from "../components/site/JoinBand";
import { MovementStory } from "../components/site/MovementStory";
import { OfficialLink } from "../components/site/OfficialLink";
import { PageHero } from "../components/site/PageHero";
import { PortalScreen } from "../components/site/PortalScreen";
import { SectionHead } from "../components/site/SectionHead";
import { sitePageMetadata } from "../components/site/metadata";
import { OFFICIAL_LINKS, PUBLISHED_STATUTE_PDF, type OfficialLinkName } from "@/lib/official-links";
import { STATUTORY_STRUCTURE } from "@/lib/organization";
import { LevelLight, type LevelScale } from "./LevelLight";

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
 * through STATUTORY_STRUCTURE; these lines describe the concept, not the movement. `scale` is how far the
 * light of the map reaches while the level is read.
 */
const LEVEL_IN_PLATFORM: Record<StatutoryLevel, { scale: LevelScale; place: string; platform: string }> = {
  "Niveli i Pikës": {
    scale: "point",
    place: "Lagjja ose fshati",
    platform: "Në aplikim zgjedh Pikën e lagjes. Pikat këtu janë ilustruese, jo zyra të verifikuara.",
  },
  "Niveli i Qendrës": {
    scale: "center",
    place: "Komuna",
    platform: "Ekipi i Qendrës shqyrton aplikimet, mban takimet dhe u përgjigjet ideve.",
  },
  "Niveli kombëtar": {
    scale: "national",
    place: "Organet qendrore",
    platform:
      "Njoftimet dhe ngjarjet kombëtare janë publike këtu; ato të një Qendre, në portal, për anëtarët dhe aplikantët e saj.",
  },
};

/** The sections of the official site this page leads to, each with what a visitor finds there. */
const OFFICIAL_SECTIONS: Array<{ link: OfficialLinkName; title: string; text: string }> = [
  { link: "statute", title: "Statuti", text: "Teksti, ashtu siç e publikon Lëvizja." },
  { link: "organigram", title: "Organogrami", text: "Organet e Lëvizjes." },
  { link: "government", title: "Qeverisja", text: "Qeveria dhe ministritë." },
  { link: "programme", title: "Alternativa", text: "Programi i plotë i Lëvizjes." },
  { link: "news", title: "Lajme", text: "Lajmet e Lëvizjes; njoftimet këtu janë vetëm shembuj." },
  { link: "financialReports", title: "Raportet financiare", text: "Siç i publikon Lëvizja." },
];

/** Further pages of the official site, offered as plain links below the large ones. */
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
        kicker="SIPAS STATUTIT TË PUBLIKUAR"
        title="Si organizohet Lëvizja."
        lead="Nga lagjja te vendi: Pika, Qendra dhe niveli kombëtar."
        art="kuvendi"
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

      <section id="struktura" className="vs-section vs-band-dark" aria-labelledby="struktura-title">
        <div className="vs-inner">
          <SectionHead id="struktura-title" title="Pika, Qendra dhe niveli kombëtar." />

          <LevelLight>
            <ol className="vs-levizja-levels">
              {STATUTORY_STRUCTURE.map((level) => {
                const place = LEVEL_IN_PLATFORM[level.level];
                return (
                  <li key={level.level} className="vs-levizja-level" data-scale={place.scale}>
                    <p className="vs-levizja-place">{place.place}</p>
                    <h3>{level.level}</h3>
                    <p className="vs-levizja-platform">{place.platform}</p>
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
                  </li>
                );
              })}
            </ol>
          </LevelLight>

          <div className="vs-levizja-notes">
            <div className="vs-note">
              <strong>Burimi: statuti i publikuar, me rishikimin e 26 dhjetorit 2021.</strong>
              <p>
                Organet dhe përgjegjësitë vijnë nga statuti që e publikon KQZ-ja. Nuk është teksti aktual i
                verifikuar: Lëvizja duhet t’i konfirmojë organizimin, procedurat dhe rolet para çdo përdorimi
                zyrtar.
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
                Statuti i publikuar parashikon edhe organizim në mërgatë. Ky koncept ende nuk e modelon: nga
                jashtë vendit aplikon përmes Qendrës së një komune në Kosovë.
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

      <MovementStory whole />

      <section id="faqja-zyrtare" className="vs-section vs-band-paper" aria-labelledby="faqja-zyrtare-title">
        <div className="vs-inner">
          <SectionHead id="faqja-zyrtare-title" title="Lëvizja flet në faqen e saj.">
            Ky koncept nuk e zëvendëson faqen zyrtare dhe nuk kopjon përmbajtje prej saj.
          </SectionHead>

          <ul className="vs-doors">
            {OFFICIAL_SECTIONS.map((item) => (
              <li key={item.link}>
                <OfficialLink className="vs-door" href={OFFICIAL_LINKS[item.link]}>
                  <strong>{item.title}</strong>
                  <span>{item.text}</span>
                </OfficialLink>
              </li>
            ))}
          </ul>

          <div className="vs-levizja-more">
            <h3 id="edhe-zyrtare-title">Edhe në faqen zyrtare</h3>
            <ul aria-labelledby="edhe-zyrtare-title">
              {MORE_OFFICIAL.map((item) => (
                <li key={item.link}>
                  <OfficialLink className="vs-link" href={OFFICIAL_LINKS[item.link]}>
                    {item.label}
                  </OfficialLink>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section id="anetaresimi" className="vs-section" aria-labelledby="anetaresimi-title">
        <div className="vs-inner">
          <div className="hm-panel hm-panel-ink vs-levizja-panel">
            <div className="hm-panel-copy">
              <h2 id="anetaresimi-title">Çdo vendim ka arsye.</h2>
              <p>
                Aplikimin e shqyrton ekipi i Qendrës. Aprovimi ose refuzimi vjen me arsye të shkruar, në
                portal.
              </p>
              <Link className="button button-white" href="/perfshihu#anetaresohu">
                Rruga e aplikimit <span aria-hidden="true">→</span>
              </Link>
            </div>
            <div className="hm-panel-picture">
              <Art name="punetoria" sizes="(max-width: 980px) 100vw, 720px" />
              <PortalScreen name="pergjigjja" />
            </div>
          </div>

          <div className="vs-levizja-aside">
            <div>
              <h3>Je tashmë anëtar?</h3>
              <p>
                Mos apliko sërish: lidhe anëtarësinë me llogarinë. Një person i autorizuar e krahason me
                regjistrin dhe vendos.
              </p>
              {!session?.admin && (
                <Link className="vs-home-link" href={activateHref}>
                  Aktivizo anëtarësinë <span aria-hidden="true">→</span>
                </Link>
              )}
            </div>
            <div>
              <h3>Anëtarësimi zyrtar</h3>
              <p>
                Vlejnë statuti dhe procedurat e miratuara nga Lëvizja; një llogari këtu nuk të bën anëtar.
              </p>
              <p>Rolet në konsolë janë leje teknike, jo tituj statutorë.</p>
            </div>
          </div>
        </div>
      </section>

      <JoinBand session={session} next={next} art="stenda" />
    </PublicFrame>
  );
}
