import type { Metadata } from "next";
import { SafeLink as Link } from "../components/SafeLink";
import { PublicFrame } from "../components/SiteChrome";
import { getAccountNextStep, getPublicSession } from "../components/publicSession";
import { JoinBand } from "../components/site/JoinBand";
import { MovementProfile } from "../components/site/MovementProfile";
import { OfficialLink } from "../components/site/OfficialLink";
import { PageHero } from "../components/site/PageHero";
import { SectionHead } from "../components/site/SectionHead";
import { ShellIcon, type ShellIconName } from "../components/ShellIcon";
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
const OFFICIAL_SECTIONS: Array<{ link: OfficialLinkName; title: string; text: string; icon: ShellIconName }> =
  [
    { link: "statute", title: "Statuti", text: "Teksti, ashtu siç e publikon Lëvizja.", icon: "document" },
    { link: "organigram", title: "Organogrami", text: "Organet e Lëvizjes.", icon: "structure" },
    { link: "government", title: "Qeverisja", text: "Qeveria dhe ministritë.", icon: "globe" },
    { link: "programme", title: "Alternativa", text: "Programi i plotë i Lëvizjes.", icon: "lightbulb" },
    {
      link: "news",
      title: "Lajme",
      text: "Lajmet e Lëvizjes; njoftimet këtu janë vetëm shembuj.",
      icon: "megaphone",
    },
    {
      link: "financialReports",
      title: "Raportet financiare",
      text: "Siç i publikon Lëvizja.",
      icon: "banknote",
    },
  ];

/** How a request moves on this platform, in the order a person meets it, each stage with its icon. */
const MEMBERSHIP_FLOW: Array<{ title: string; text: string; icon: ShellIconName }> = [
  { title: "Aplikon", text: "Zgjedh Qendrën dhe Pikën, rishikon dhe dorëzon.", icon: "clipboard" },
  {
    title: "Qendra e shqyrton",
    text: "Koordinatori i Qendrës e lexon dhe, po të duhet, kërkon sqarim në portal.",
    icon: "users",
  },
  {
    title: "Vendimi, me arsye",
    text: "Aprovim ose refuzim, gjithmonë me arsye të shkruar.",
    icon: "document",
  },
  { title: "Vazhdon në portal", text: "Takimet, njoftimet dhe konsultimet e Qendrës tënde.", icon: "home" },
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
        lead="Pika, Qendra dhe niveli kombëtar, sipas statutit të publikuar, dhe vendi i anëtarësimit në to."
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

      <MovementProfile detailed />
      <section id="struktura" className="vs-section" aria-labelledby="struktura-title">
        <div className="vs-inner">
          <SectionHead id="struktura-title" kicker="ORGANIZIMI" title="Pika, Qendra dhe niveli kombëtar." />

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

      <section id="faqja-zyrtare" className="vs-section vs-band-dark" aria-labelledby="faqja-zyrtare-title">
        <div className="vs-inner">
          <SectionHead
            id="faqja-zyrtare-title"
            kicker="FAQJA ZYRTARE"
            title="Përmbajtja e Lëvizjes është në faqen e saj."
          >
            Ky koncept nuk e zëvendëson faqen zyrtare dhe nuk kopjon përmbajtje prej saj. Çdo lidhje hapet në
            skedë të re.
          </SectionHead>

          <ul className="vs-grid vs-levizja-official">
            {OFFICIAL_SECTIONS.map((item) => (
              <li key={item.link}>
                <OfficialLink className="vs-card vs-card-link vs-icon-card" href={OFFICIAL_LINKS[item.link]}>
                  <span className="vs-icon" aria-hidden="true">
                    <ShellIcon name={item.icon} size={24} />
                  </span>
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
            Për anëtarësim zyrtar vlejnë statuti dhe procedurat e miratuara nga Lëvizja; një llogari këtu nuk
            të bën anëtar.
          </SectionHead>

          {/* Order is the order of the row: each stage leads to the next along the line between the icons. */}
          <ol className="vs-flow">
            {MEMBERSHIP_FLOW.map((stage) => (
              <li key={stage.title}>
                <span className="vs-flow-icon" aria-hidden="true">
                  <ShellIcon name={stage.icon} size={28} />
                </span>
                <h3>{stage.title}</h3>
                <p>{stage.text}</p>
              </li>
            ))}
          </ol>

          <div className="vs-levizja-aside">
            <div className="vs-card vs-levizja-activate">
              <span className="vs-chip vs-chip-red">Anëtar ekzistues</span>
              <h3>Je tashmë anëtar?</h3>
              <p>
                Mos apliko sërish: kërko që anëtarësia jote të lidhet me llogarinë. Një person i autorizuar e
                krahason me regjistrin dhe vendos, me arsye të shkruar.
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
                Koordinimi, financat, privatësia dhe auditimi janë leje teknike, secila vetëm për Qendrat dhe
                modulet e caktuara.
              </p>
            </div>
          </div>
        </div>
      </section>

      <JoinBand session={session} next={next} />
    </PublicFrame>
  );
}
