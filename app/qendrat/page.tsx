import type { Metadata } from "next";
import { SafeLink as Link } from "../components/SafeLink";
import { PublicFrame } from "../components/SiteChrome";
import { getAccountNextStep, getPublicSession } from "../components/publicSession";
import { CentreMap } from "../components/site/CentreMap";
import { JoinBand } from "../components/site/JoinBand";
import { OfficialLink } from "../components/site/OfficialLink";
import { PageHero } from "../components/site/PageHero";
import { SectionHead } from "../components/site/SectionHead";
import { Art, type ArtName } from "../components/Art";
import { sitePageMetadata } from "../components/site/metadata";
import { OFFICIAL_LINKS, PUBLISHED_STATUTE_PDF } from "@/lib/official-links";
import { DEMO_CENTERS } from "@/lib/organization";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return sitePageMetadata({
    path: "/qendrat",
    title: "Qendrat — Platforma e Anëtarësimit",
    description:
      "Qendrat dhe Pikat e listës provuese të kësaj platforme dhe si aplikon në Qendrën e komunës tënde. Nuk është regjistri zyrtar i Lëvizjes.",
  });
}

/** Read after the link to the statute PDF: where it leads and that it opens a new tab. */
const STATUTE_PDF_NOTE = "dokument PDF në faqen e KQZ-së, hapet në skedë të re";

/** The anchor of a centre's row, such as #qendra-prishtina, for the links of the map in the first screen. */
const centreAnchor = (centreId: string) => centreId.replace(/^center-/u, "qendra-");
const CENTRE_ANCHORS = Object.fromEntries(DEMO_CENTERS.map((centre) => [centre.id, centreAnchor(centre.id)]));

/**
 * What a Qendra does in this platform, each with the page where a visitor sees more of it. These lines
 * describe the concept's workflow, not the movement's rules.
 */
const CENTRE_WORK: ReadonlyArray<{ href: string; title: string; text: string; art: ArtName }> = [
  {
    href: "/perfshihu#anetaresohu",
    title: "Shqyrton aplikimet",
    text: "Vendos për çdo aplikim nga komuna, me arsye të shkruar.",
    art: "punetoria",
  },
  {
    href: "/ngjarjet",
    title: "Mban takime",
    text: "Për anëtarët dhe, kur janë publike, për ata që kanë aplikuar aty.",
    art: "takimi",
  },
  {
    href: "/perfshihu#ide",
    title: "U përgjigjet ideve",
    text: "Përgjigjja e ekipit shfaqet nën idenë, në portal.",
    art: "ideja",
  },
  {
    href: "/njoftime",
    title: "Njofton anëtarët",
    text: "Në portal, vetëm për anëtarët e saj; ato kombëtare janë publike.",
    art: "njoftimet",
  },
];

export default async function CentersPage() {
  const [session, next] = await Promise.all([getPublicSession("/qendrat"), getAccountNextStep()]);
  // A visitor applies from the account card on the home page; a signed-in person follows their own step,
  // so the centre cards offer "Apliko" to visitors only.
  const forward = session ? next : null;

  return (
    <PublicFrame session={session} current="/qendrat">
      <PageHero
        kicker="LISTË PROVUESE"
        title="Gjej Qendrën tënde."
        lead="Aplikimin e shqyrton Qendra e komunës ku jeton."
        figure={<CentreMap anchorOf={CENTRE_ANCHORS} />}
      >
        {forward ? (
          <Link className="button" href={forward.href}>
            {forward.label} <span aria-hidden="true">→</span>
          </Link>
        ) : (
          <Link className="button" href="/#fillo">
            Fillo aplikimin <span aria-hidden="true">→</span>
          </Link>
        )}
        <a className="text-link" href="#mergata">
          Jeton jashtë Kosovës? <span aria-hidden="true">↓</span>
        </a>
      </PageHero>

      <section id="lista" className="vs-section" aria-labelledby="lista-title">
        <div className="vs-inner">
          <SectionHead id="lista-title" title="Qendrat dhe Pikat.">
            Çdo Qendër mbulon një komunë dhe ka Pika në lagje dhe fshatra.
          </SectionHead>

          <ul className="vs-qendrat-list">
            {DEMO_CENTERS.map((centre) => {
              const anchor = centreAnchor(centre.id);
              return (
                <li key={centre.id}>
                  <article className="vs-qendrat-centre" id={anchor} aria-labelledby={`${anchor}-title`}>
                    <h3 id={`${anchor}-title`}>
                      <span className="sr-only">Qendra </span>
                      {centre.municipality}
                    </h3>
                    <ul aria-label={`Pikat e testimit, Qendra ${centre.municipality}`}>
                      {centre.points.map((point) => (
                        <li key={point.id}>{point.name}</li>
                      ))}
                    </ul>
                    {!forward && (
                      <Link
                        className="vs-qendrat-apply"
                        href={`/?komuna=${encodeURIComponent(centre.municipality)}#fillo`}
                      >
                        <span>
                          Apliko<span className="sr-only"> te Qendra {centre.municipality}</span>
                        </span>
                        <span aria-hidden="true">→</span>
                      </Link>
                    )}
                  </article>
                </li>
              );
            })}
          </ul>

          <div className="vs-note vs-qendrat-note">
            <strong>Listë provuese për testim, jo regjistri zyrtar i Lëvizjes.</strong>
            <p>
              Pikat janë ilustruese, pa adresa e kontakte. Qendrat e vërteta i gjen në{" "}
              <OfficialLink className="vs-link" href={OFFICIAL_LINKS.centres}>
                faqen zyrtare të Qendrave
              </OfficialLink>
              .
            </p>
          </div>
        </div>
      </section>

      <section id="roli" className="vs-section vs-band-paper" aria-labelledby="roli-title">
        <div className="vs-inner">
          <SectionHead id="roli-title" title="Çfarë bën një Qendër.">
            Ekipi punon vetëm me Qendrën e vet, dhe secili rol sheh vetëm pjesët që i takojnë.
          </SectionHead>

          <ul className="vs-tiles vs-qendrat-work">
            {CENTRE_WORK.map((item) => (
              <li key={item.href}>
                <Link className="hm-tile" href={item.href}>
                  <Art name={item.art} sizes="(max-width: 760px) 100vw, 640px" />
                  <span className="hm-tile-arrow" aria-hidden="true">
                    →
                  </span>
                  <div className="hm-tile-copy">
                    <h3>{item.title}</h3>
                    <p>{item.text}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          <div className="vs-actions">
            <Link className="vs-home-link" href="/perfshihu#ekipi">
              Konsola për ekipet e Qendrave <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>

      <section id="mergata" className="vs-section vs-split" aria-labelledby="mergata-title">
        <div className="vs-split-picture">
          <Art name="aplikimi" sizes="(max-width: 900px) 100vw, 42vw" />
        </div>
        <div className="vs-inner">
          <div className="vs-split-copy">
            <h2 id="mergata-title">Jeton jashtë Kosovës?</h2>
            <p className="vs-intro">
              Apliko përmes një komune në Kosovë: në aplikim zgjedh shtetin ku jeton dhe komunën, dhe të
              shqyrton Qendra e saj. Në portal sheh takimet dhe njoftimet e saj dhe ato kombëtare.
            </p>
            <p className="vs-intro">Ky koncept ende nuk ka Qendra, Pika ose ekipe jashtë vendit.</p>
            <div className="vs-note vs-qendrat-source">
              <strong>Burimi: statuti i publikuar, me rishikimin e 26 dhjetorit 2021.</strong>
              <p>
                Organizimin në mërgatë e përmend statuti që e publikon KQZ-ja. Nuk është teksti aktual i
                verifikuar: Lëvizja duhet ta konfirmojë para çdo përdorimi zyrtar.
              </p>
              <div className="vs-qendrat-note-links">
                <OfficialLink className="text-link" href={PUBLISHED_STATUTE_PDF} note={STATUTE_PDF_NOTE}>
                  Statuti i publikuar nga KQZ-ja
                </OfficialLink>
                <OfficialLink className="text-link" href={OFFICIAL_LINKS.statute}>
                  Statuti në faqen zyrtare
                </OfficialLink>
              </div>
            </div>
          </div>
        </div>
      </section>

      <JoinBand session={session} next={next} />
    </PublicFrame>
  );
}
