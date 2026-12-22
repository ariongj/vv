import { SafeLink as Link } from "./components/SafeLink";
import { PublicFrame } from "./components/SiteChrome";
import {
  CenterFinder,
  PublicInteractiveSections,
  type PublishedItems,
} from "./components/PublicInteractiveSections";
import { HeroEnrollmentForm } from "./components/HeroEnrollmentForm";
import { getAccountNextStep, getPublicSession } from "./components/publicSession";
import { Art, type ArtName } from "./components/Art";
import { ShellIcon, type ShellIconName } from "./components/ShellIcon";
import { isHostingerRuntime } from "./chatgpt-auth";
import { CARD_FIELDS, addressValue, addressedProblem } from "./login/addressed-problem";
import { HomeHeroMap } from "./components/site/HomeHeroMap";
import { MovementStory } from "./components/site/MovementStory";
import { OfficialLink } from "./components/site/OfficialLink";
import { PortalScreen, type PortalScreenName } from "./components/site/PortalScreen";
import { publicContent } from "@/lib/content";
import { formatMoney } from "@/lib/format";
import { publicEvents, publicNotices } from "@/lib/public-site";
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
 * shows an illustration, or a coloured tile with an icon where no illustration fits. Their sizes in the
 * mosaic follow from their place in this list (site-home.css).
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
    text: "Apliko te Qendra e komunës tënde.",
    media: { art: "stenda" },
  },
  {
    href: "/ngjarjet",
    title: "Eja në takim",
    text: "Takimet publike, të hapura për të gjithë.",
    media: { art: "mbremja" },
  },
  {
    href: "/perfshihu#vullnetar",
    title: "Bëhu vullnetar",
    text: "Shëno interesin tënd si anëtar aktiv.",
    media: { art: "vullnetaret" },
  },
  {
    href: "/perfshihu#ide",
    title: "Sill një ide",
    text: "Propozo dhe voto si anëtar aktiv.",
    media: { art: "ideja" },
  },
  {
    href: "/perfshihu#aktivizo",
    title: "Aktivizo anëtarësinë",
    text: "Je tashmë në regjistër? Lidhe me llogarinë.",
    media: { icon: "key", tone: "ink" },
  },
  {
    href: "/perfshihu#kontribuo",
    title: "Kontribuo",
    text: "Vullnetarisht, sa të duash ti.",
    media: { icon: "heart", tone: "red" },
  },
];

/** What each panel of the story shows, in the order of its texts in lib/content.ts. */
const PANELS: ReadonlyArray<{ screen: PortalScreenName; art: ArtName; tone: "light" | "ink" | "red" }> = [
  { screen: "qendra", art: "aplikimi", tone: "light" },
  { screen: "pergjigjja", art: "njoftimet", tone: "ink" },
  { screen: "takimi", art: "takimi", tone: "red" },
  { screen: "vota", art: "votimi", tone: "light" },
];

type HomeSearch = {
  q?: string | string[];
  komuna?: string | string[];
  problem?: string | string[];
  field?: string | string[];
  wait?: string | string[];
};

/** The upcoming events and the notices, or null when they could not be read; the page stands without them. */
async function readPublished(): Promise<PublishedItems | null> {
  try {
    const [events, notices] = await Promise.all([publicEvents(), publicNotices()]);
    return { events, content: notices.items };
  } catch {
    return null;
  }
}

export default async function Home({ searchParams }: { searchParams: Promise<HomeSearch> }) {
  const [session, next, params, published] = await Promise.all([
    getPublicSession(),
    getAccountNextStep(),
    searchParams,
    readPublished(),
  ]);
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
      <section className="hm-hero" aria-labelledby="hero-title">
        <div className="lp-inner hm-hero-grid">
          <div className="hm-hero-copy">
            <p className="section-kicker">KONCEPT DEMONSTRUES · TË DHËNA FIKTIVE</p>
            <h1 id="hero-title">
              <span>Vendi yt</span> <span>është këtu.</span>
            </h1>
          </div>
          <HomeHeroMap signedIn={signedIn} next={forward} />
        </div>
        <aside className="lp-inner hm-concept" aria-label="Çfarë është kjo faqe">
          <p>
            Platformë anëtarësimi për Lëvizjen VETËVENDOSJE!, në testim publik. Një llogari këtu{" "}
            <strong>nuk të bën anëtar</strong>.{" "}
            <OfficialLink href={OFFICIAL_LINKS.home} note="hapet në skedë të re">
              Faqja zyrtare e Lëvizjes
            </OfficialLink>
          </p>
        </aside>
      </section>

      {/* The portal shows itself: each panel slides over the one before it, with a real screen on it. */}
      <section className="hm-story" id="si-funksionon" aria-labelledby="process-title">
        <div className="lp-inner">
          <h2 id="process-title">Nga kërkesa te vota, në telefonin tënd.</h2>
          <ol className="hm-panels">
            {publicContent.sq.steps.map(([title, text], place) => {
              const panel = PANELS[place];
              return (
                <li key={title} className={`hm-panel hm-panel-${panel.tone}`}>
                  <div className="hm-panel-copy">
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                  <div className="hm-panel-picture">
                    <Art name={panel.art} sizes="(max-width: 980px) calc(100vw - 40px), 760px" />
                    <PortalScreen name={panel.screen} />
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="hm-story-foot">
            {/* The portal is for members; an administrative account is sent to its console instead. */}
            <Link
              className="button"
              href={session?.admin ? "/admin" : signedIn ? "/portal" : "/login?return_to=/portal"}
            >
              {session?.admin ? "Hap administratën" : signedIn ? "Hap portalin" : "Hyr në portal"}{" "}
              <span aria-hidden="true">→</span>
            </Link>
            <p>Ekranet janë nga portali i testimit, me persona fiktivë.</p>
          </div>
        </div>
      </section>

      <section className="hm-ways" id="menyrat" aria-labelledby="ways-title">
        <div className="lp-inner">
          <h2 id="ways-title">Zgjidh si përfshihesh.</h2>
          <ul className="hm-mosaic">
            {WAYS.map((way) => (
              <li key={way.href}>
                <Link
                  className={`hm-tile${"art" in way.media ? "" : ` hm-tile-${way.media.tone}`}`}
                  href={way.href}
                >
                  {"art" in way.media ? (
                    <Art name={way.media.art} sizes="(max-width: 760px) calc(100vw - 40px), 50vw" />
                  ) : (
                    <span className="hm-tile-icon" aria-hidden="true">
                      <ShellIcon name={way.media.icon} size={56} />
                    </span>
                  )}
                  <div className="hm-tile-copy">
                    <h3>{way.title}</h3>
                    <p>{way.text}</p>
                  </div>
                  <span className="hm-tile-arrow" aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <PublicInteractiveSections
        published={published}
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

      <MovementStory />

      <section className="lp-dark centers-section hm-centres" id="qendrat" aria-labelledby="centers-title">
        <div className="hm-centres-picture">
          <Art name="qendra" sizes="(max-width: 980px) 100vw, 50vw" />
        </div>
        <div className="lp-inner hm-centres-grid">
          <div className="hm-centres-copy">
            <h2 id="centers-title">Pika në lagje. Qendra në komunë.</h2>
            <p>
              Ato i zgjedh në aplikim, dhe ato të përgjigjen. Jeton jashtë? Shiko{" "}
              <Link className="vs-home-diaspora" href="/qendrat#mergata">
                organizimin në mërgatë
              </Link>
              .
            </p>
            <p className="lp-source">
              Sipas{" "}
              <OfficialLink
                href={PUBLISHED_STATUTE_PDF}
                note="dokument PDF në faqen e KQZ-së, hapet në skedë të re"
              >
                statutit të publikuar nga KQZ-ja, nenet 5 dhe 65
              </OfficialLink>
              , me ndryshimet e 26 dhjetorit 2021. Lëvizja duhet ta konfirmojë tekstin para çdo përdorimi
              zyrtar.{" "}
              <OfficialLink href={OFFICIAL_LINKS.centres} note="hapet në skedë të re">
                Qendrat e vërteta
              </OfficialLink>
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

      {/* The account card, or the way forward of a signed-in account; every "Fillo aplikimin" leads here. */}
      <section className="hm-start" aria-labelledby="account-card-title">
        <div className="lp-inner hm-start-grid">
          <div className="hm-start-picture">
            <p>Fillo këtu.</p>
            <Art name="kuvendi" sizes="(max-width: 980px) 100vw, 55vw" />
          </div>
          <HeroEnrollmentForm
            session={session}
            next={forward}
            passwordAccounts={passwordAccounts}
            initialProblem={cardProblem}
            initialMunicipality={typeof params.komuna === "string" ? params.komuna : ""}
          />
        </div>
      </section>

      <section
        className="lp-dark contribution-section hm-give"
        id="kontributet"
        aria-labelledby="contribution-title"
      >
        <div className="lp-inner hm-give-grid">
          <div>
            <h2 id="contribution-title">Kontributi është zgjedhja jote.</h2>
            <p>Është vullnetar dhe shuma nuk i ndryshon të drejtat. Këtu nuk kryhet pagesë.</p>
          </div>
          <ul className="hm-amounts" aria-label="Shuma të sugjeruara, të gjitha vullnetare">
            {SUGGESTED_AMOUNTS.map((amount) => (
              <li key={amount}>{formatMoney(amount)}</li>
            ))}
          </ul>
          <div className="hm-give-actions">
            <Link href="/donacione" className="button button-white">
              Shiko parapamjen <span aria-hidden="true">→</span>
            </Link>
            <Link href="/legal#contributions" className="text-link">
              Rregullat e kontributeve
            </Link>
          </div>
        </div>
      </section>

      <section className="lp-section lp-faq" id="pyetje" aria-labelledby="faq-title">
        <div className="lp-inner lp-split">
          <h2 id="faq-title">Pyetje të shpeshta.</h2>
          <div className="lp-faq-list">
            {publicContent.sq.faqs.map(([question, answer]) => (
              <details key={question}>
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
    </PublicFrame>
  );
}
