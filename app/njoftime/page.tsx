import type { Metadata } from "next";
import { Art } from "../components/Art";
import { SafeLink as Link } from "../components/SafeLink";
import { PublicFrame, type PublicSession } from "../components/SiteChrome";
import { getAccountNextStep, getPublicSession } from "../components/publicSession";
import { JoinBand } from "../components/site/JoinBand";
import { OfficialLink } from "../components/site/OfficialLink";
import { PageHero } from "../components/site/PageHero";
import { SectionHead } from "../components/site/SectionHead";
import { sitePageMetadata } from "../components/site/metadata";
import { signInPath } from "../login/destination";
import { NoticeList } from "./NoticeList";
import { OFFICIAL_LINKS } from "@/lib/official-links";
import { publicNoticeList } from "@/lib/public-site";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return sitePageMetadata({
    path: "/njoftime",
    title: "Njoftime — Platforma e Anëtarësimit",
    description:
      "Njoftimet publike që koordinatorët publikojnë në nivel kombëtar, më të rejat në krye. Të dhëna fiktive për testim.",
  });
}

/** How a notice reaches this page and how it leaves it, worded from what the console does. */
const PUBLISHING: Array<{ title: string; text: string }> = [
  { title: "Drafti nuk del këtu", text: "Deri në publikim nuk shfaqet as në këtë faqe, as në portal." },
  {
    title: "Publikimi lë gjurmë",
    text: "E publikon një koordinator dhe shënohet në regjistrin e auditimit.",
  },
  { title: "Tërheqja e heq", text: "Njoftimi del nga lista dhe faqja e tij nuk hapet më." },
];

/**
 * Where the notices meant for one person are read: the portal, after sign-in. Staff write them in the
 * console, in Përmbajtja when one of their roles opens it and on the console's front page otherwise.
 */
function ownNotices(session: PublicSession | null) {
  if (session?.admin)
    return session.adminModules.includes("cms")
      ? { href: "/admin#cms", label: "Hap Përmbajtjen në administratë" }
      : { href: "/admin", label: "Hap administratën" };
  if (session) return { href: "/portal#notifications", label: "Njoftimet e tua në portal" };
  return { href: signInPath("/portal#notifications"), label: "Hyr për njoftimet e portalit" };
}

/** The notices to list, or null when they could not be read; the page then says so instead of failing. */
async function readNotices() {
  try {
    return await publicNoticeList();
  } catch {
    return null;
  }
}

export default async function NoticesPage() {
  const [session, next, notices] = await Promise.all([
    getPublicSession("/njoftime"),
    getAccountNextStep(),
    readNotices(),
  ]);
  const items = notices?.items ?? [];
  const own = ownNotices(session);

  return (
    <PublicFrame session={session} current="/njoftime" className="vs-page-njoftime">
      <PageHero
        title="Çfarë ka të re."
        lead="Njoftimet publike, për të gjithë. Tekste shembull me të dhëna fiktive, jo njoftime të Lëvizjes."
        art="njoftimet"
      >
        {items.length > 0 && (
          <a className="button" href="#njoftimet">
            Lexo njoftimet <span aria-hidden="true">↓</span>
          </a>
        )}
        <OfficialLink className="text-link" href={OFFICIAL_LINKS.news}>
          Lajmet zyrtare
        </OfficialLink>
      </PageHero>

      <section id="njoftimet" className="vs-section" aria-labelledby="njoftimet-title">
        <div className="vs-inner">
          <SectionHead id="njoftimet-title" title="Më të rejat në krye." />

          {items.length > 0 ? (
            <>
              <NoticeList notices={items} />
              {notices?.more && (
                <p className="vs-njoftime-more">
                  Këtu janë më të rejat. Një njoftim më i vjetër, pa u tërhequr, hapet ende nga adresa e vet.
                </p>
              )}
            </>
          ) : notices ? (
            <div className="vs-empty">
              <h3>Ende nuk ka njoftime publike.</h3>
              <p>Kur publikohet një njoftim për të gjithë, ai shfaqet këtu.</p>
            </div>
          ) : (
            <div className="vs-empty">
              <h3>Njoftimet nuk u lexuan tani.</h3>
              <p>Pjesa tjetër e faqes funksionon. Rifreskoje faqen pas pak.</p>
              <div className="vs-actions">
                <a className="button button-outline" href="/njoftime">
                  Rifresko faqen
                </a>
              </div>
            </div>
          )}

          <div className="vs-note vs-njoftime-note">
            <p>
              Lajmet dhe qëndrimet e Lëvizjes i publikon vetëm faqja zyrtare; kjo platformë nuk kopjon prej
              saj.{" "}
              <OfficialLink className="vs-link" href={OFFICIAL_LINKS.news}>
                Lajmet zyrtare
              </OfficialLink>
            </p>
          </div>
        </div>
      </section>

      <section
        id="si-publikohen"
        className="vs-section vs-band-paper vs-split"
        aria-labelledby="si-publikohen-title"
      >
        <div className="vs-split-picture">
          <Art name="aplikimi" sizes="(max-width: 900px) 100vw, 42vw" />
        </div>
        <div className="vs-inner">
          <div className="vs-split-copy">
            <h2 id="si-publikohen-title">Të tuat janë në portal.</h2>
            <p className="vs-intro">
              Njoftimet e një Qendre i lexojnë anëtarët e saj në portal; këtu dalin vetëm ato kombëtare.
            </p>
            <dl className="vs-facts vs-facts-stack">
              {PUBLISHING.map((item) => (
                <div key={item.title}>
                  <dt>{item.title}</dt>
                  <dd>{item.text}</dd>
                </div>
              ))}
            </dl>
            <div className="vs-actions">
              <Link className="button" href={own.href}>
                {own.label} <span aria-hidden="true">→</span>
              </Link>
              {!session?.admin && (
                <Link className="text-link" href="/perfshihu#ekipi">
                  Për ekipet e Qendrave
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <JoinBand session={session} next={next} />
    </PublicFrame>
  );
}
