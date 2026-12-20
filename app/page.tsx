import { SafeLink as Link } from "./components/SafeLink";
import { PublicFrame } from "./components/SiteChrome";
import { CenterFinder, PublicInteractiveSections } from "./components/PublicInteractiveSections";
import { HeroEnrollmentForm } from "./components/HeroEnrollmentForm";
import { MovementProfile } from "./components/site/MovementProfile";
import { getAccountNextStep, getPublicSession } from "./components/publicSession";
import { Art, type ArtName } from "./components/Art";
import { ShellIcon, type ShellIconName } from "./components/ShellIcon";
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

/**
 * The ways to take part, each leading to its part of the Përfshihu page or to a page of its own. A way
 * shows an illustration, or a coloured tile with an icon where no illustration fits; the tiles sit in the
 * middle column of the grid on a wide screen.
 */
const WAYS: ReadonlyArray<{
  href: string;
  title: string;
  text: string;
  media: { art: ArtName } | { icon: ShellIconName; tone: "ink" | "red" };
}> = [
  {
    href: "/perfshihu#anetaresohu",
    title: "Anëtarësohu",
    text: "Krijo llogarinë dhe apliko te Qendra e komunës tënde.",
    media: { art: "stenda" },
  },
  {
    href: "/perfshihu#aktivizo",
    title: "Aktivizo anëtarësinë",
    text: "Je në regjistrin e mëparshëm? Lidhe anëtarësinë me llogarinë.",
    media: { icon: "key", tone: "ink" },
  },
  {
    href: "/perfshihu#vullnetar",
    title: "Bëhu vullnetar",
    text: "Si anëtar aktiv, shëno interesin për një mundësi në portal.",
    media: { art: "vullnetaret" },
  },
  {
    href: "/ngjarjet",
    title: "Merr pjesë në ngjarje",
    text: "Takimet publike, me regjistrim në portal.",
    media: { art: "mbremja" },
  },
  {
    href: "/perfshihu#kontribuo",
    title: "Kontribut vullnetar",
    text: "Shumën e zgjedh ti; të drejtat e tua nuk ndryshojnë.",
    media: { icon: "heart", tone: "red" },
  },
  {
    href: "/perfshihu#ide",
    title: "Ide dhe konsultime",
    text: "Me anëtarësi aktive, sill propozime dhe voto.",
    media: { art: "ideja" },
  },
];

/** The icon of each stage of the application on the home page's flow, by the stage's title. */
const FLOW_ICONS: Record<string, ShellIconName> = {
  "Hap llogarinë": "user",
  "Plotëso aplikimin": "clipboard",
  "Shqyrtimi nga Qendra": "users",
  "Përdor portalin": "home",
};

/** The icon beside each part of the portal the portal section names, by its title. */
const CAPABILITY_ICONS: Record<string, ShellIconName> = {
  Njoftime: "bell",
  Ngjarje: "calendar",
  "Ide dhe propozime": "lightbulb",
  Vullnetarizëm: "heart",
};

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
      <section className="lp-hero vs-home-hero" aria-labelledby="hero-title">
        <div className="lp-inner vs-home-hero-grid">
          <div className="lp-hero-copy">
            <p className="section-kicker">KONCEPT DEMONSTRUES · TË DHËNA FIKTIVE</p>
            <h1 id="hero-title">Apliko, takohu, merr pjesë.</h1>
            <p className="lp-lead">Anëtarësimi, Qendra jote dhe takimet, me një llogari.</p>
            <div className="lp-hero-actions">
              {forward ? (
                <Link className="button" href={forward.href}>
                  {forward.label} <span aria-hidden="true">→</span>
                </Link>
              ) : signedIn ? (
                <a className="button" href="#fillo">
                  Llogaria jote <span aria-hidden="true">↓</span>
                </a>
              ) : (
                <>
                  <a className="button" href="#fillo">
                    Fillo aplikimin <span aria-hidden="true">↓</span>
                  </a>
                  <Link className="text-link" href="/login?return_to=/portal">
                    Kam një llogari
                  </Link>
                </>
              )}
            </div>
          </div>
          <div className="vs-frame vs-home-hero-art">
            <Art
              name="takimi"
              eager
              sizes="(max-width: 760px) calc(100vw - 40px), (max-width: 1200px) 52vw, 640px"
            />
          </div>
          <aside className="vs-home-concept" aria-label="Çfarë është kjo faqe">
            <p>
              <strong>Koncept demonstrues</strong>: një llogari këtu nuk të bën anëtar. Platformë anëtarësimi
              për Lëvizjen VETËVENDOSJE!, për testim publik, me regjistra fiktivë të anëtarësisë.{" "}
              <a href="#rreth-levizjes">Rreth Lëvizjes</a> ·{" "}
              <OfficialLink href={OFFICIAL_LINKS.home} note="hapet në skedë të re">
                Faqja zyrtare e Lëvizjes
              </OfficialLink>
            </p>
          </aside>
        </div>
      </section>

      {/* The account card, or the way forward of a signed-in account; every "Fillo aplikimin" leads here. */}
      <section className="vs-home-start" aria-labelledby="account-card-title">
        <div className="lp-inner vs-home-start-grid">
          <div className="vs-frame vs-frame-left vs-home-start-art">
            <Art name="aplikimi" sizes="(max-width: 1040px) 90vw, 620px" />
          </div>
          <HeroEnrollmentForm
            session={session}
            next={forward}
            passwordAccounts={passwordAccounts}
            initialProblem={cardProblem}
          />
        </div>
      </section>

      <MovementProfile />
      <section className="vs-section vs-home-ways" id="menyrat" aria-labelledby="ways-title">
        <div className="vs-inner">
          <SectionHead id="ways-title" kicker="PËRFSHIHU" title="Mënyrat për t'u përfshirë." />
          <ul className="vs-home-ways-list">
            {WAYS.map((way) => (
              <li key={way.href}>
                <Link className="vs-home-way" href={way.href}>
                  {"art" in way.media ? (
                    <Art
                      name={way.media.art}
                      className="vs-home-way-art"
                      sizes="(max-width: 620px) 104px, (max-width: 1040px) 45vw, 380px"
                    />
                  ) : (
                    <span
                      className={`vs-home-way-tile vs-home-way-tile-${way.media.tone}`}
                      aria-hidden="true"
                    >
                      <ShellIcon name={way.media.icon} size={48} />
                    </span>
                  )}
                  <div className="vs-home-way-body">
                    <h3>{way.title}</h3>
                    <p>{way.text}</p>
                  </div>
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
          <div className="lp-heading">
            <span className="section-kicker">SI FUNKSIONON</span>
            <h2 id="process-title">Nga kërkesa te përgjigjja.</h2>
          </div>
          {/* Order is the order of the row: each stage leads to the next along the line between the icons. */}
          <ol className="vs-flow">
            {publicContent.sq.steps.map(([title, text]) => (
              <li key={title}>
                <span className="vs-flow-icon" aria-hidden="true">
                  <ShellIcon name={FLOW_ICONS[title] ?? "dot"} size={28} />
                </span>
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
              Në aplikim zgjedh Qendrën e komunës dhe Pikën e lagjes: ato përcaktojnë kush e shqyrton
              kërkesën. Statuti parashikon edhe{" "}
              <Link className="vs-home-diaspora" href="/qendrat#mergata">
                organizim në mërgatë
              </Link>
              .
            </p>
            <div className="vs-frame vs-frame-dark vs-home-centres-art">
              <Art name="qendra" sizes="(max-width: 1040px) 90vw, 560px" />
            </div>
            <dl className="lp-levels vs-home-levels">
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
                <dd>Organet qendrore</dd>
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
            <p>Përgjigjja për aplikimin, takimet dhe, me anëtarësi aktive, konsultimet.</p>
            <ul className="lp-capabilities vs-home-capabilities">
              {publicContent.sq.capabilities.slice(0, 4).map(([title]) => (
                <li key={title}>
                  <ShellIcon name={CAPABILITY_ICONS[title] ?? "dot"} size={22} />
                  {title}
                </li>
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
          <div className="vs-home-portal-visual">
            <div className="vs-frame vs-frame-left vs-frame-ink">
              <Art name="njoftimet" sizes="(max-width: 1040px) 90vw, 560px" />
            </div>
            <figure className="lp-preview vs-home-portal-card">
              <figcaption>Shembull ilustrues i portalit, me të dhëna fiktive</figcaption>
              <div className="lp-preview-place">
                <small>Vendosja organizative</small>
                <strong>Qendra Prishtinë</strong>
                <span>Pika Dardani</span>
              </div>
              <div className="lp-preview-grid">
                <div>
                  <small>Statusi</small>
                  <strong>Në shqyrtim</strong>
                </div>
                <div>
                  <small>Ngjarja e radhës</small>
                  <strong>Takimi i Pikës</strong>
                </div>
              </div>
            </figure>
          </div>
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
              Është vullnetar dhe shuma nuk i ndryshon të drejtat. Nuk është paketë anëtarësimi dhe këtu nuk
              kryhet pagesë.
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
