import { SafeLink as Link } from "./components/SafeLink";
import { ConceptBar, PublicFooter, PublicHeader } from "./components/SiteChrome";
import { PublicInteractiveSections } from "./components/PublicInteractiveSections";
import { HeroEnrollmentForm } from "./components/HeroEnrollmentForm";
import { publicContent } from "@/lib/content";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Platforma e Anëtarësimit",
  description:
    "Hapësirë për aplikimin, Qendrën, Pikën dhe pjesëmarrjen. Koncept demonstrues për Lëvizjen VETËVENDOSJE!, me të dhëna fiktive.",
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <main className="landing-page landing-v2">
      <ConceptBar />
      <PublicHeader />

      <section className="landing-hero" aria-labelledby="hero-title">
        <div className="landing-hero-copy">
          <span className="hero-index">ANËTARËSIMI</span>
          <p className="eyebrow">
            <span /> Lidhja jote me Qendrën dhe Pikën
          </p>
          <h1 id="hero-title">Hapësira jote për anëtarësim dhe angazhim.</h1>
          <p className="hero-lead">
            Ndiq aplikimin, ruaj lidhjen me Qendrën dhe gjej takimet ku mund të marrësh pjesë. Llogaria jote
            mbledh kërkesat, njoftimet dhe konsultimet që të përkasin.
          </p>
          <div className="hero-actions">
            <Link className="button" href="/login?mode=register&return_to=/apliko">
              Fillo aplikimin <span aria-hidden="true">→</span>
            </Link>
            <Link className="text-link" href="/login">
              Kam një llogari
            </Link>
          </div>
          <div className="hero-trust-row">
            <span>Llogari personale</span>
            <span>Ecuria e aplikimit</span>
            <span>Pëlqime të veçanta</span>
          </div>
        </div>
        <div className="landing-hero-entry">
          <HeroEnrollmentForm />
        </div>
      </section>

      <section className="platform-spine" aria-label="Struktura e platformës">
        <div>
          <small>ANËTARI</small>
          <strong>Llogari dhe aplikim</strong>
        </div>
        <i aria-hidden="true">→</i>
        <div>
          <small>PIKA</small>
          <strong>Lagjja dhe komuniteti</strong>
        </div>
        <i aria-hidden="true">→</i>
        <div>
          <small>QENDRA</small>
          <strong>Komuna dhe koordinimi</strong>
        </div>
        <i aria-hidden="true">→</i>
        <div>
          <small>KOMBËTAR</small>
          <strong>Informim dhe pjesëmarrje</strong>
        </div>
      </section>

      <section className="movement-context section-shell" aria-labelledby="movement-title">
        <div>
          <span className="section-kicker">LËVIZJA VETËVENDOSJE!</span>
          <h2 id="movement-title">Organizim dhe pjesëmarrje.</h2>
        </div>
        <div>
          <p>
            Në statutin e saj, Lëvizja e lidh organizimin politik me pjesëmarrjen në vendimmarrje dhe me
            parimet e barazisë e drejtësisë sociale. Kjo platformë propozon një hapësirë për administrimin e
            anëtarësimit dhe komunikimin me strukturat.
          </p>
          <a className="text-link" href="https://www.vetevendosje.org/" target="_blank" rel="noreferrer">
            Njihu me Lëvizjen në faqen zyrtare ↗
          </a>
          <small>
            Koncept demonstrues për vlerësim. Nuk zëvendëson faqen, statutin ose procedurat zyrtare të
            Lëvizjes.
          </small>
        </div>
      </section>

      <section className="organization-story">
        <div className="organization-copy">
          <span className="section-kicker">ORGANIZIMI I LËVIZJES</span>
          <h2>Pika, Qendra dhe niveli qendror.</h2>
          <p>
            Statuti i publikuar i Lëvizjes VETËVENDOSJE! parashikon organizim në tri nivele dhe organizim në
            mërgatë. Këtu, Qendra dhe Pika e zgjedhur e lidhin aplikimin me ekipin përkatës dhe përcaktojnë
            cilat njoftime shfaqen në portal.
          </p>
          <Link className="text-link" href="/login?mode=register&return_to=/apliko">
            Zgjidh vendin tënd në organizim →
          </Link>
          <p className="content-source">
            Burim:{" "}
            <a
              href="https://kqz-ks.org/wp-content/uploads/2023/10/32.-Levizja-VETEEENDOSJE_Statuti.pdf"
              target="_blank"
              rel="noreferrer"
            >
              Statuti i publikuar nga KQZ-ja, nenet 5 dhe 65 ↗
            </a>
            . Regjistri dhe përgjegjësitë në këtë platformë janë për testim.
          </p>
        </div>
        <div className="organization-visual" aria-label="Pema organizative">
          <div className="org-national">
            <small>NIVELI KOMBËTAR</small>
            <strong>Organet qendrore të Lëvizjes</strong>
          </div>
          <div className="org-connectors">
            <i />
            <i />
            <i />
          </div>
          <div className="org-centers">
            <article>
              <small>QENDRA</small>
              <strong>Prishtinë</strong>
              <span>3 Pika</span>
            </article>
            <article>
              <small>QENDRA</small>
              <strong>Prizren</strong>
              <span>3 Pika</span>
            </article>
            <article>
              <small>QENDRA</small>
              <strong>Gjilan</strong>
              <span>3 Pika</span>
            </article>
          </div>
          <div className="org-points">
            <span>Pika Dardani</span>
            <span>Pika Qendër</span>
            <span>Pika Arbëri</span>
          </div>
          <p>Strukturë provizore QA · regjistri përfundimtar kërkon miratim.</p>
        </div>
      </section>

      <section className="section-shell landing-process" id="si-funksionon">
        <div className="process-intro">
          <div>
            <span className="section-kicker">RRUGËTIMI I ANËTARIT</span>
            <h2>Nga kërkesa te përgjigjja.</h2>
          </div>
          <p>
            Formulari ka gjashtë hapa të shkurtër. Këto janë katër fazat e procesit, nga krijimi i llogarisë
            te shqyrtimi dhe përdorimi i portalit.
          </p>
        </div>
        <div className="process-grid">
          {publicContent.sq.steps.map(([title, text]) => (
            <article key={title}>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
              <b aria-hidden="true">↘</b>
            </article>
          ))}
        </div>
      </section>

      <section className="portal-story">
        <div className="portal-preview" aria-label="Parapamje e portalit të anëtarit">
          <header>
            <div>
              <span>VV</span>
              <div>
                <small>PORTALI IM</small>
                <strong>Hapësira jote e anëtarit.</strong>
              </div>
            </div>
            <i>Shembull ilustrues</i>
          </header>
          <div className="preview-affiliation">
            <small>VENDOSJA ORGANIZATIVE</small>
            <strong>Qendra Prishtinë</strong>
            <span>Pika Dardani</span>
          </div>
          <div className="preview-grid">
            <article>
              <span>NGJARJA E RADHËS</span>
              <strong>Takimi i Pikës</strong>
              <small>Data dhe vendi i takimit</small>
            </article>
            <article>
              <span>STATUSI</span>
              <strong>Në shqyrtim</strong>
              <small>Ecuria e kërkesës</small>
            </article>
            <article>
              <span>VOTIM</span>
              <strong>Konsultimet</strong>
              <small>Sipas të drejtës së pjesëmarrjes</small>
            </article>
            <article>
              <span>NJOFTIME</span>
              <strong>Mesazhet e tua</strong>
              <small>Sipas Qendrës dhe Pikës</small>
            </article>
          </div>
        </div>
        <div className="portal-copy">
          <span className="section-kicker light">PORTALI I ANËTARIT</span>
          <h2>Llogaria jote vazhdon edhe pas aplikimit.</h2>
          <p>
            Shiko përgjigjen për aplikimin dhe regjistrimet në takime. Pas aktivizimit të anëtarësisë, ndiq
            mundësitë e angazhimit dhe konsultimet për të cilat ke të drejtë pjesëmarrjeje.
          </p>
          <div className="capability-list">
            {publicContent.sq.capabilities.slice(0, 4).map(([title]) => (
              <span key={title}>{title}</span>
            ))}
          </div>
          <Link className="button button-white" href="/login">
            Hyr në portal →
          </Link>
        </div>
      </section>

      <PublicInteractiveSections />

      <section className="contribution-section" id="kontributet">
        <div className="contribution-copy">
          <span className="section-kicker light">KONTRIBUTE VULLNETARE</span>
          <h2>Kontributi është zgjedhja jote.</h2>
          <p>
            €5, €12 dhe €20 janë kontribute vullnetare, jo paketa anëtarësimi. Mund të vazhdosh edhe pa
            kontribut. Në këtë version nuk kryhet pagesë reale dhe shuma nuk ndryshon të drejtat.
          </p>
          <Link href="/login" className="button button-white">
            Shiko portalin →
          </Link>
        </div>
        <div className="contribution-options">
          {[5, 12, 20].map((amount) => (
            <article key={amount}>
              <span>ZGJEDHJE VULLNETARE</span>
              <strong>€{amount}</strong>
              <small>Pa privilegje shtesë</small>
            </article>
          ))}
          <article className="custom-option">
            <span>SHUMË TJETËR</span>
            <strong>Ti vendos</strong>
            <small>Regjistrim provues, pa pagesë</small>
          </article>
        </div>
      </section>

      <section className="section-shell faq-section" id="pyetje">
        <span className="section-kicker">PYETJE TË SHPESHTA</span>
        <h2>Çfarë duhet të dish para aplikimit.</h2>
        <div className="faq-list">
          {publicContent.sq.faqs.map(([question, answer], index) => (
            <details key={question} open={index === 0}>
              <summary>
                <span>{question}</span>
                <b aria-hidden="true">+</b>
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="landing-final-cta">
        <div>
          <span>GATI PËR HAPIN E PARË?</span>
          <h2>Aplikimi yt fillon me një llogari.</h2>
        </div>
        <Link className="button" href="/login?mode=register&return_to=/apliko">
          Vazhdo te aplikimi →
        </Link>
      </section>
      <PublicFooter />
    </main>
  );
}
