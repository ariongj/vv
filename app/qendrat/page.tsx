import type { Metadata } from "next";
import { SafeLink as Link } from "../components/SafeLink";
import { PublicFrame } from "../components/SiteChrome";
import { getAccountNextStep, getPublicSession } from "../components/publicSession";
import { JoinBand } from "../components/site/JoinBand";
import { OfficialLink } from "../components/site/OfficialLink";
import { PageHero } from "../components/site/PageHero";
import { SectionHead } from "../components/site/SectionHead";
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

/** The anchor of a centre's card, such as #qendra-prishtina, for the jump links above the list. */
const centreAnchor = (centreId: string) => centreId.replace(/^center-/u, "qendra-");

/**
 * What a Qendra does in this platform, each with the page where a visitor sees more of it. These lines
 * describe the concept's workflow, not the movement's rules.
 */
const CENTRE_WORK = [
  {
    href: "/perfshihu#anetaresohu",
    title: "Shqyrton aplikimet",
    text: "Koordinatori i Qendrës lexon aplikimet nga komuna dhe vendos me një arsye të shkruar. Përgjigjen e gjen në portal.",
  },
  {
    href: "/ngjarjet",
    title: "Mban takime",
    text: "Takimet e Qendrës janë në portal, për anëtarët e saj dhe, kur janë publike, edhe për ata që kanë aplikuar aty. Ngjarjet kombëtare janë publike te faqja Ngjarjet.",
  },
  {
    href: "/perfshihu#ide",
    title: "U përgjigjet ideve",
    text: "Anëtarët sjellin ide dhe propozime nga portali. Ekipi i Qendrës i lexon dhe përgjigjja shfaqet nën idenë.",
  },
  {
    href: "/njoftime",
    title: "Njofton anëtarët",
    text: "Njoftimet e Qendrës mbërrijnë vetëm te anëtarët e saj, në portal. Njoftimet kombëtare janë publike te faqja Njoftime.",
  },
] as const;

export default async function CentersPage() {
  const [session, next] = await Promise.all([getPublicSession("/qendrat"), getAccountNextStep()]);
  // A visitor applies from the account card on the home page; a signed-in person follows their own step,
  // so the centre cards offer "Apliko" to visitors only.
  const forward = session ? next : null;

  return (
    <PublicFrame session={session} current="/qendrat">
      <PageHero
        kicker="QENDRAT · LISTË PROVUESE"
        title="Qendrat dhe Pikat."
        lead="Aplikimin e shqyrton Qendra e komunës ku jeton. Këtu janë Qendrat e listës provuese, Pikat e tyre dhe çfarë bën një Qendër në këtë platformë."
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
        <a className="text-link" href="#lista">
          Shiko Qendrat <span aria-hidden="true">↓</span>
        </a>
        <a className="text-link" href="#mergata">
          Jeton jashtë Kosovës? <span aria-hidden="true">↓</span>
        </a>
        <OfficialLink className="text-link" href={OFFICIAL_LINKS.centres}>
          Qendrat në faqen zyrtare
        </OfficialLink>
      </PageHero>

      <section id="lista" className="vs-section" aria-labelledby="lista-title">
        <div className="vs-inner">
          <SectionHead id="lista-title" kicker="LISTA PROVUESE" title="Qendrat sipas komunës.">
            Çdo Qendër mbulon një komunë dhe ka Pika në lagje dhe fshatra. Në aplikim zgjedh Qendrën e komunës
            ku jeton dhe Pikën e lagjes: ato përcaktojnë ekipin që e shqyrton kërkesën dhe takimet që sheh në
            portal.
          </SectionHead>

          <div className="vs-note vs-qendrat-note">
            <strong>Listë provuese për testim, jo regjistri zyrtar i Lëvizjes.</strong>
            <p>
              Emrat e Qendrave ndjekin komunat, ndërsa Pikat janë ilustruese. Adresa dhe kontakti i Qendrës
              publikohen vetëm pasi të miratohet regjistri zyrtar. Qendrat e vërteta i gjen në{" "}
              <OfficialLink className="vs-link" href={OFFICIAL_LINKS.centres}>
                faqen zyrtare të Qendrave
              </OfficialLink>
              .
            </p>
            {!forward && (
              <p>
                «Apliko» të çon te karta e llogarisë në ballinë. Aty zgjedh komunën ku jeton, dhe aplikimi
                shkon te Qendra e saj.
              </p>
            )}
          </div>

          <nav className="vs-qendrat-jump" aria-labelledby="qendrat-jump-title">
            <p className="vs-qendrat-jump-title" id="qendrat-jump-title">
              Kalo te Qendra
            </p>
            <ul>
              {DEMO_CENTERS.map((centre) => (
                <li key={centre.id}>
                  <a href={`#${centreAnchor(centre.id)}`}>{centre.municipality}</a>
                </li>
              ))}
            </ul>
          </nav>

          <ul className="vs-grid vs-qendrat-list">
            {DEMO_CENTERS.map((centre) => {
              const anchor = centreAnchor(centre.id);
              return (
                <li key={centre.id}>
                  <article
                    className="vs-card vs-qendrat-centre"
                    id={anchor}
                    aria-labelledby={`${anchor}-title`}
                  >
                    <span className="vs-qendrat-mark" aria-hidden="true" />
                    <h3 id={`${anchor}-title`}>Qendra {centre.municipality}</h3>
                    <p>
                      Shqyrton aplikimet për këtë komunë, mban takime dhe u përgjigjet ideve të anëtarëve.
                    </p>
                    <div className="vs-qendrat-points">
                      <h4 id={`${anchor}-points`}>
                        Pikat <span className="vs-qendrat-points-tag">ilustruese</span>
                      </h4>
                      <ul aria-labelledby={`${anchor}-points`}>
                        {centre.points.map((point) => (
                          <li key={point.id}>{point.name}</li>
                        ))}
                      </ul>
                    </div>
                    {!forward && (
                      <Link className="vs-qendrat-apply" href="/#fillo">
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
        </div>
      </section>

      <section id="roli" className="vs-section vs-band-dark" aria-labelledby="roli-title">
        <div className="vs-inner">
          <SectionHead id="roli-title" kicker="NË KËTË PLATFORMË" title="Çfarë bën një Qendër.">
            Qendra është vendi ku aplikimi yt merr përgjigje dhe ku anëtarët e një komune takohen. Ekipi i saj
            punon vetëm me Qendrën e vet: konsola i hap secilit rol vetëm pjesët që i takojnë.
          </SectionHead>

          <ul className="vs-grid vs-qendrat-work">
            {CENTRE_WORK.map((item) => (
              <li key={item.href}>
                <Link className="vs-card vs-card-link" href={item.href}>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                  <span className="vs-card-arrow" aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="vs-actions">
            <Link className="text-link" href="/perfshihu#ekipi">
              Konsola për ekipet e Qendrave <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>

      <section id="mergata" className="vs-section vs-band-paper" aria-labelledby="mergata-title">
        <div className="vs-inner">
          <SectionHead id="mergata-title" kicker="MËRGATA" title="Jeton jashtë Kosovës?">
            Statuti i publikuar parashikon edhe organizim në mërgatë, por ky koncept ende nuk i modelon
            Qendrat jashtë vendit. Në këtë platformë aplikon përmes Qendrës së një komune në Kosovë.
          </SectionHead>

          <div className="vs-qendrat-abroad">
            <ul className="vs-grid vs-qendrat-abroad-cards">
              <li>
                <article className="vs-card" aria-labelledby="mergata-apliko-title">
                  <span className="vs-chip vs-chip-red">Si aplikon</span>
                  <h3 id="mergata-apliko-title">Përmes një komune në Kosovë.</h3>
                  <p>
                    Krijo llogarinë si çdokush tjetër. Në aplikim zgjedh shtetin ku jeton dhe komunën në
                    Kosovë përmes së cilës aplikon. Kërkesën e shqyrton Qendra e asaj komune.
                  </p>
                </article>
              </li>
              <li>
                <article className="vs-card" aria-labelledby="mergata-mungon-title">
                  <span className="vs-chip">Çfarë nuk ka ende</span>
                  <h3 id="mergata-mungon-title">Qendra jashtë vendit.</h3>
                  <p>
                    Ky koncept nuk ka Qendra, Pika ose ekipe të mërgatës, as adresa apo kontakte jashtë
                    vendit. Si anëtar, në portal sheh takimet dhe njoftimet e Qendrës përmes së cilës
                    aplikove, si dhe ato kombëtare.
                  </p>
                </article>
              </li>
            </ul>

            <div className="vs-note">
              <strong>Burimi: statuti i publikuar, me rishikimin e 26 dhjetorit 2021.</strong>
              <p>
                Organizimin në mërgatë e përmend statuti që e publikon KQZ-ja. Nuk është teksti aktual i
                verifikuar i statutit: Lëvizja duhet ta konfirmojë organizimin në mërgatë para çdo përdorimi
                zyrtar.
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
