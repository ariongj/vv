import type { Metadata } from "next";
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
const PUBLISHING = [
  {
    title: "Drafti nuk del këtu.",
    text: "Një njoftim i ri ruhet si draft dhe rishikohet në konsolë. Derisa të publikohet, nuk shfaqet as këtu, as në portal.",
  },
  {
    title: "Publikimi lë gjurmë.",
    text: "Njoftimin e publikon një koordinator, dhe çdo publikim shënohet në regjistrin e auditimit. Një draft i ri mbi të nuk e ndryshon tekstin që lexon këtu.",
  },
  {
    title: "Tërheqja e heq.",
    text: "Kur koordinatori e tërheq një njoftim, ai del nga kjo listë dhe faqja e tij nuk hapet më.",
  },
  {
    title: "Qendrat njoftojnë në portal.",
    text: "Njoftimet dhe materialet e një Qendre i lexojnë anëtarët e saj në portal. Këtu dalin vetëm njoftimet për publikun në nivel kombëtar.",
  },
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
        kicker="NJOFTIME"
        title="Njoftimet publike."
        lead="Njoftimet që koordinatorët e platformës publikojnë për të gjithë, më të rejat në krye. Në këtë koncept janë tekste shembull me të dhëna fiktive, jo njoftime të Lëvizjes."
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
          <SectionHead id="njoftimet-title" kicker="TË PUBLIKUARA" title="Më të rejat në krye.">
            Hap një njoftim për ta lexuar të plotë ose për ta printuar. Data tregon kur u shkrua versioni që
            është publik.
          </SectionHead>

          {items.length > 0 ? (
            <>
              <NoticeList notices={items} />
              {notices?.more && (
                <p className="vs-njoftime-more">
                  Lista tregon vetëm njoftimet më të reja. Një njoftim më i vjetër, nëse nuk është tërhequr,
                  hapet ende nga adresa e vet.
                </p>
              )}
            </>
          ) : notices ? (
            <div className="vs-empty">
              <h3>Ende nuk ka njoftime publike.</h3>
              <p>
                Kur një koordinator publikon një njoftim për të gjithë, ai shfaqet këtu. Ndërkohë, lajmet e
                Lëvizjes i gjen në faqen e saj zyrtare.
              </p>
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
            <strong>Lajmet e Lëvizjes janë në faqen e saj.</strong>
            <p>
              Lajmet dhe qëndrimet e Lëvizjes i publikon vetëm faqja zyrtare. Kjo platformë nuk kopjon
              përmbajtje prej saj.{" "}
              <OfficialLink className="vs-link" href={OFFICIAL_LINKS.news}>
                Lajmet zyrtare
              </OfficialLink>
            </p>
          </div>
        </div>
      </section>

      <section id="si-publikohen" className="vs-section vs-band-paper" aria-labelledby="si-publikohen-title">
        <div className="vs-inner">
          <SectionHead id="si-publikohen-title" kicker="SI PUBLIKOHEN" title="Nga drafti te kjo faqe.">
            Njoftimet i shkruajnë koordinatorët në konsolën e ekipit, te Përmbajtja. Këtu del vetëm ajo që
            është publikuar për të gjithë.
          </SectionHead>

          <ul className="vs-grid">
            {PUBLISHING.map((item) => (
              <li key={item.title}>
                <div className="vs-card">
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="vs-actions">
            <Link className="button button-outline" href={own.href}>
              {own.label} <span aria-hidden="true">→</span>
            </Link>
            {!session?.admin && (
              <Link className="text-link" href="/perfshihu#ekipi">
                Për ekipet e Qendrave
              </Link>
            )}
          </div>
        </div>
      </section>

      <JoinBand session={session} next={next} />
    </PublicFrame>
  );
}
