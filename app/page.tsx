import { SafeLink as Link } from "./components/SafeLink";
import { PublicFrame } from "./components/SiteChrome";
import { CenterFinder, PublicInteractiveSections } from "./components/PublicInteractiveSections";
import { HeroEnrollmentForm } from "./components/HeroEnrollmentForm";
import { getAccountNextStep, getPublicSession } from "./components/publicSession";
import { isHostingerRuntime } from "./chatgpt-auth";
import { CARD_FIELDS, addressValue, addressedProblem } from "./login/addressed-problem";
import { OfficialLink } from "./components/site/OfficialLink";
import { SectionHead } from "./components/site/SectionHead";
import { publicContent } from "@/lib/content";
import { formatMoney } from "@/lib/format";
import { OFFICIAL_LINKS, PUBLISHED_STATUTE_PDF } from "@/lib/official-links";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Platforma e Anëtarësimit",
  description:
    "Hapësirë për aplikimin, Qendrën, Pikën dhe pjesëmarrjen. Koncept demonstrues për Lëvizjen VETËVENDOSJE!, me të dhëna fiktive.",
  alternates: { canonical: "/" },
};

const SUGGESTED_AMOUNTS = [5, 12, 20];

/** The ways to take part, each leading to its part of the Përfshihu page or to a page of its own. */
const WAYS = [
  {
    href: "/perfshihu#anetaresohu",
    title: "Anëtarësohu",
    text: "Krijo llogarinë dhe plotëso aplikimin. E shqyrton Qendra e komunës tënde; vendimin, me arsyen e shkruar, e gjen në portal.",
  },
  {
    href: "/perfshihu#aktivizo",
    title: "Aktivizo anëtarësinë",
    text: "Je anëtar që nga regjistri i mëparshëm? Lidhe anëtarësinë me llogarinë tënde, pa aplikuar nga e para.",
  },
  {
    href: "/perfshihu#vullnetar",
    title: "Bëhu vullnetar",
    text: "Si anëtar aktiv, shiko mundësitë shembull në portal dhe shëno interesin tënd. Ruhet vetëm interesi, dhe mund ta tërheqësh.",
  },
  {
    href: "/ngjarjet",
    title: "Merr pjesë në ngjarje",
    text: "Takimet publike me datë, orë dhe vend. Regjistrimi bëhet nga portali, me llogarinë tënde.",
  },
  {
    href: "/perfshihu#ide",
    title: "Ide dhe konsultime",
    text: "Me anëtarësi aktive, paraqit propozime, ndiq shqyrtimin e tyre dhe voto në konsultimet ku ke të drejtë.",
  },
  {
    href: "/perfshihu#kontribuo",
    title: "Kontribut vullnetar",
    text: "Nëse dëshiron, mbështet me një shumë që e zgjedh vetë. Kontributi nuk ndryshon të drejtat e tua dhe këtu nuk kryhet pagesë.",
  },
] as const;

type HomeSearch = {
  q?: string | string[];
  problem?: string | string[];
  field?: string | string[];
  wait?: string | string[];
};

export default async function Home({ searchParams }: { searchParams: Promise<HomeSearch> }) {
  const [session, next, params] = await Promise.all([getPublicSession(), getAccountNextStep(), searchParams]);
  // A centre search sent without JavaScript arrives as ?q=; the list is filtered on the server.
  const centerQuery = (typeof params.q === "string" ? params.q : "").slice(0, 80);
  const signedIn = Boolean(session);
  const forward = session ? next : null;
  const passwordAccounts = isHostingerRuntime();
  // The account card sent without JavaScript and refused comes back here, to #fillo, with the kind of
  // refusal and the field it names; the card shows the message beside that field.
  const cardProblem =
    !session && passwordAccounts
      ? addressedProblem(
          addressValue(params.problem),
          addressValue(params.wait),
          "register",
          addressValue(params.field),
          CARD_FIELDS,
        )
      : null;

  return (
    <PublicFrame session={session} className="landing-page">
      <section className="lp-hero" aria-labelledby="hero-title">
        <div className="lp-inner lp-hero-grid">
          <div className="lp-hero-copy">
            <p className="section-kicker">KONCEPT DEMONSTRUES · TË DHËNA FIKTIVE</p>
            <h1 id="hero-title">Hapësira jote për anëtarësim dhe angazhim.</h1>
            <p className="lp-lead">
              Apliko për anëtarësim, lidhu me Qendrën dhe Pikën tënde dhe ndiq takimet e konsultimet nga një
              llogari e vetme.
            </p>
            {!signedIn && (
              <div className="lp-hero-actions">
                <a className="button lp-hero-start" href="#fillo">
                  Fillo aplikimin <span aria-hidden="true">↓</span>
                </a>
                <Link className="text-link" href="/login?return_to=/portal">
                  Kam një llogari
                </Link>
              </div>
            )}
            <aside className="lp-concept-note" aria-label="Çfarë është kjo faqe">
              <strong>Çfarë është kjo faqe?</strong>
              <p>
                Një koncept i platformës së anëtarësimit për Lëvizjen VETËVENDOSJE!, i hapur për testim
                publik. Çdo emër, numër dhe regjistër këtu është fiktiv, dhe një llogari ose një aplikim këtu
                nuk të bën anëtar.{" "}
                <OfficialLink href={OFFICIAL_LINKS.home} note="hapet në skedë të re">
                  Faqja zyrtare e Lëvizjes
                </OfficialLink>
              </p>
            </aside>
            {/* Red square, stripes and dots, as in the social image. Shown on wide screens only. */}
            <div className="vs-home-art" aria-hidden="true">
              <span className="vs-home-art-square" />
              <span className="vs-home-art-stripes" />
              <span className="vs-home-art-dots" />
            </div>
          </div>
          <HeroEnrollmentForm
            session={session}
            next={forward}
            passwordAccounts={passwordAccounts}
            initialProblem={cardProblem}
          />
        </div>
      </section>

      <section className="vs-section vs-home-ways" id="menyrat" aria-labelledby="ways-title">
        <div className="vs-inner">
          <SectionHead id="ways-title" kicker="PËRFSHIHU" title="Mënyrat për t'u përfshirë.">
            Përveç aplikimit, mund të bëhesh vullnetar, të vish në takime ose të sjellësh ide. Secila mënyrë
            të çon te pjesa e duhur e platformës.
          </SectionHead>
          <ul className="vs-home-ways-list">
            {WAYS.map((way) => (
              <li key={way.href}>
                <Link className="vs-card vs-card-link vs-home-way" href={way.href}>
                  <h3>{way.title}</h3>
                  <p>{way.text}</p>
                  <span className="vs-card-arrow" aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="vs-actions">
            <Link className="vs-home-link" href="/perfshihu">
              Hap faqen Përfshihu <span aria-hidden="true">→</span>
            </Link>
            <Link className="vs-home-link" href="/perfshihu#privatesia">
              Të dhënat e tua dhe privatësia <span aria-hidden="true">→</span>
            </Link>
            <Link className="vs-home-link" href="/perfshihu#ekipi">
              Konsola për ekipet e Qendrave <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="lp-section lp-process" id="si-funksionon" aria-labelledby="process-title">
        <div className="lp-inner">
          <div className="lp-heading lp-heading-split">
            <div>
              <span className="section-kicker">SI FUNKSIONON</span>
              <h2 id="process-title">Nga kërkesa te përgjigjja.</h2>
            </div>
            <p>
              Formulari është i shkurtër dhe i ndarë në hapa. Kështu ecën një kërkesë, nga krijimi i llogarisë
              deri te përdorimi i portalit.
            </p>
          </div>
          <ol className="lp-steps">
            {publicContent.sq.steps.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="lp-section lp-dark centers-section" id="qendrat" aria-labelledby="centers-title">
        <div className="lp-inner lp-split">
          <div className="lp-structure-copy">
            <span className="section-kicker light">ORGANIZIMI</span>
            <h2 id="centers-title">Pika, Qendra dhe niveli kombëtar.</h2>
            <p>
              Statuti i publikuar i Lëvizjes VETËVENDOSJE! parashikon organizim në Pika, në Qendra dhe në
              nivel kombëtar, si dhe{" "}
              <Link className="vs-home-diaspora" href="/qendrat#mergata">
                organizim në mërgatë
              </Link>
              . Në aplikim zgjedh Qendrën e komunës dhe Pikën e lagjes: ato përcaktojnë ekipin që e shqyrton
              kërkesën dhe njoftimet që sheh në portal.
            </p>
            <dl className="lp-levels">
              <div>
                <dt>Pika</dt>
                <dd>Lagjja ose fshati yt</dd>
              </div>
              <div>
                <dt>Qendra</dt>
                <dd>Komuna ku jeton</dd>
              </div>
              <div>
                <dt>Niveli kombëtar</dt>
                <dd>Organet qendrore të Lëvizjes</dd>
              </div>
            </dl>
            <p className="lp-source">
              Burimi:{" "}
              <OfficialLink
                href={PUBLISHED_STATUTE_PDF}
                note="dokument PDF në faqen e KQZ-së, hapet në skedë të re"
              >
                Statuti i publikuar nga KQZ-ja, nenet 5 dhe 65
              </OfficialLink>
              , me ndryshimet e 26 dhjetorit 2021. Lëvizja duhet ta konfirmojë tekstin para çdo përdorimi
              zyrtar. Qendrat e vërteta i gjen në{" "}
              <OfficialLink href={OFFICIAL_LINKS.centres} note="hapet në skedë të re">
                faqen zyrtare të Qendrave
              </OfficialLink>
              .
            </p>
          </div>
          <div className="vs-home-finder">
            <CenterFinder signedIn={signedIn} next={forward} initialQuery={centerQuery} />
            <Link className="vs-home-link" href="/qendrat">
              Të gjitha Qendrat dhe Pikat <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="lp-section portal-story" aria-labelledby="portal-title">
        <div className="lp-inner lp-split">
          <div className="portal-copy">
            <span className="section-kicker light">PORTALI I ANËTARIT</span>
            <h2 id="portal-title">Llogaria jote vazhdon edhe pas aplikimit.</h2>
            <p>
              Shiko përgjigjen për aplikimin dhe regjistrimet në takime. Me anëtarësi aktive, ndiq mundësitë e
              angazhimit dhe konsultimet për të cilat ke të drejtë pjesëmarrjeje.
            </p>
            <ul className="lp-capabilities">
              {publicContent.sq.capabilities.slice(0, 4).map(([title]) => (
                <li key={title}>{title}</li>
              ))}
            </ul>
            {/* The portal is for members; an administrative account is sent to its console instead. */}
            <Link
              className="button button-white"
              href={session?.admin ? "/admin" : signedIn ? "/portal" : "/login?return_to=/portal"}
            >
              {session?.admin ? "Hap administratën" : signedIn ? "Hap portalin" : "Hyr në portal"}{" "}
              <span aria-hidden="true">→</span>
            </Link>
          </div>
          <figure className="lp-preview">
            <figcaption>Shembull ilustrues i portalit, me të dhëna fiktive</figcaption>
            <div className="lp-preview-place">
              <small>Vendosja organizative</small>
              <strong>Qendra Prishtinë</strong>
              <span>Pika Dardani</span>
            </div>
            <div className="lp-preview-grid">
              <div>
                <small>Ngjarja e radhës</small>
                <strong>Takimi i Pikës</strong>
                <span>Data dhe vendi i takimit</span>
              </div>
              <div>
                <small>Statusi</small>
                <strong>Në shqyrtim</strong>
                <span>Ecuria e kërkesës</span>
              </div>
              <div>
                <small>Votim</small>
                <strong>Konsultimet</strong>
                <span>Sipas të drejtës së pjesëmarrjes</span>
              </div>
              <div>
                <small>Njoftime</small>
                <strong>Mesazhet e tua</strong>
                <span>Sipas Qendrës dhe Pikës</span>
              </div>
            </div>
          </figure>
        </div>
      </section>

      <PublicInteractiveSections
        signedIn={signedIn}
        staff={Boolean(session?.admin)}
        staffEvents={Boolean(session?.adminModules.includes("events"))}
      />
      {/* The whole calendar and every notice have pages of their own, read on the server, script or not. */}
      <div className="vs-home-more">
        <div className="lp-inner vs-home-more-inner">
          <Link className="vs-home-link" href="/ngjarjet">
            Të gjitha ngjarjet <span aria-hidden="true">→</span>
          </Link>
          <Link className="vs-home-link" href="/njoftime">
            Të gjitha njoftimet <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>

      <section
        className="lp-section lp-dark contribution-section"
        id="kontributet"
        aria-labelledby="contribution-title"
      >
        <div className="lp-inner lp-split">
          <div className="lp-contribution-copy">
            <span className="section-kicker light">KONTRIBUTE VULLNETARE</span>
            <h2 id="contribution-title">Kontributi është zgjedhja jote.</h2>
            <p>
              5 €, 12 € dhe 20 € janë kontribute vullnetare, jo paketa anëtarësimi. Mund të vazhdosh edhe pa
              kontribut. Në këtë version nuk kryhet asnjë pagesë dhe shuma nuk i ndryshon të drejtat.
            </p>
            <div className="lp-actions">
              <Link href="/donacione" className="button button-white">
                Shiko parapamjen e donacionit <span aria-hidden="true">→</span>
              </Link>
              <Link href="/legal#contributions" className="text-link">
                Rregullat e kontributeve
              </Link>
            </div>
          </div>
          <ul className="lp-amounts" aria-label="Shuma të sugjeruara, të gjitha vullnetare">
            {SUGGESTED_AMOUNTS.map((amount) => (
              <li key={amount}>
                <strong>{formatMoney(amount)}</strong>
                <span>Pa privilegje shtesë</span>
              </li>
            ))}
            <li>
              <strong>Shumë tjetër</strong>
              <span>Ti vendos, pa pagesë reale</span>
            </li>
          </ul>
        </div>
      </section>

      <section className="lp-section lp-faq" id="pyetje" aria-labelledby="faq-title">
        <div className="lp-inner lp-split">
          <div className="lp-heading">
            <span className="section-kicker">PYETJE TË SHPESHTA</span>
            <h2 id="faq-title">Çfarë duhet të dish para aplikimit.</h2>
          </div>
          <div className="lp-faq-list">
            {publicContent.sq.faqs.map(([question, answer], index) => (
              <details key={question} open={index === 0}>
                <summary>
                  <span>{question}</span>
                  <i aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-section lp-final" aria-labelledby="final-title">
        <div className="lp-inner">
          <div>
            <span className="section-kicker">{forward ? "LLOGARIA JOTE" : "GATI PËR TË FILLUAR?"}</span>
            <h2 id="final-title">{forward ? forward.title : "Aplikimi yt fillon me një llogari."}</h2>
          </div>
          {forward ? (
            <Link className="button" href={forward.href}>
              {forward.label} <span aria-hidden="true">→</span>
            </Link>
          ) : (
            <a className="button" href="#fillo">
              Krijo llogarinë <span aria-hidden="true">↑</span>
            </a>
          )}
        </div>
      </section>
    </PublicFrame>
  );
}
