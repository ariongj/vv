import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SafeLink as Link } from "../../components/SafeLink";
import { PublicFrame } from "../../components/SiteChrome";
import { getAccountNextStep, getPublicSession } from "../../components/publicSession";
import { JoinBand } from "../../components/site/JoinBand";
import { OfficialLink } from "../../components/site/OfficialLink";
import { PageHero } from "../../components/site/PageHero";
import { SectionHead } from "../../components/site/SectionHead";
import { sitePageMetadata } from "../../components/site/metadata";
import { NoticeList, noticeDateTime, noticeExcerpt, noticeLanguageName, noticePath } from "../NoticeList";
import { formatDate } from "@/lib/format";
import { OFFICIAL_LINKS } from "@/lib/official-links";
import { publicNotice, publicNoticeList } from "@/lib/public-site";

export const dynamic = "force-dynamic";

type NoticeAddress = { params: Promise<{ id: string }> };

/** How many other notices the foot of a notice suggests; the rest are on /njoftime. */
const OTHERS_IN_VIEW = 3;

export async function generateMetadata({ params }: NoticeAddress): Promise<Metadata> {
  const notice = await publicNotice((await params).id);
  if (!notice)
    return {
      title: "Njoftimi nuk u gjet — Platforma e Anëtarësimit",
      robots: { index: false, follow: false },
    };
  return sitePageMetadata({
    path: noticePath(notice.id),
    title: `${notice.title} — Platforma e Anëtarësimit`,
    // The opening of the text, and what it is: the seeded notices say so only in their last paragraph.
    description: `${noticeExcerpt(notice.body, 120)} Tekst shembull me të dhëna fiktive.`,
  });
}

export default async function NoticePage({ params }: NoticeAddress) {
  const { id } = await params;
  const [notice, session, next, notices] = await Promise.all([
    publicNotice(id),
    getPublicSession("/njoftime"),
    getAccountNextStep(),
    // Only a suggestion: when it cannot be read, the notice is shown without it.
    publicNoticeList(OTHERS_IN_VIEW + 1).then(
      (list) => list.items,
      () => [],
    ),
  ]);
  // An unknown id, a draft, a withdrawn notice or a Centre's own notice is not a public page.
  if (!notice) notFound();
  const others = notices.filter((item) => item.id !== notice.id).slice(0, OTHERS_IN_VIEW);
  const language = noticeLanguageName(notice.language);
  const written = <time dateTime={noticeDateTime(notice.updated_at)}>{formatDate(notice.updated_at)}</time>;

  return (
    <PublicFrame session={session} current="/njoftime" className="vs-page-njoftim">
      <article aria-labelledby="page-title">
        <PageHero
          kicker="NJOFTIM PUBLIK"
          title={language ? <span lang={notice.language}>{notice.title}</span> : notice.title}
          lead={
            <>
              Përditësuar më {written}. Njoftim i platformës për të gjithë, në nivel kombëtar.
              {language && ` Teksti është në ${language}.`}
            </>
          }
        >
          <Link className="text-link" href="/njoftime">
            <span aria-hidden="true">←</span> Lista e njoftimeve
          </Link>
        </PageHero>

        <section className="vs-section" aria-labelledby="njoftim-teksti-title">
          <div className="vs-inner vs-njoftim-layout">
            <div className="vs-njoftim-text">
              <h2 id="njoftim-teksti-title" className="sr-only">
                Teksti i njoftimit
              </h2>
              {/* Plain text as the coordinator wrote it: line breaks kept, never read as HTML. */}
              <div className="vs-pre-line vs-njoftim-body" lang={notice.language}>
                {notice.body}
              </div>
              <p className="vs-njoftim-back">
                <Link className="text-link" href="/njoftime">
                  <span aria-hidden="true">←</span> Lista e njoftimeve
                </Link>
              </p>
            </div>

            <aside className="vs-njoftim-aside" aria-labelledby="njoftim-rreth-title">
              <h3 id="njoftim-rreth-title">Për këtë njoftim</h3>
              <dl className="vs-njoftim-facts">
                <div>
                  <dt>Përditësuar</dt>
                  <dd>{written}</dd>
                </div>
                <div>
                  <dt>Shfaqet</dt>
                  <dd>
                    Në faqen publike, për të gjithë. Në portal, te «Materiale për anëtarët», për anëtarët
                    aktivë.
                  </dd>
                </div>
                <div>
                  <dt>Publikohet</dt>
                  <dd>Nga një koordinator, te Përmbajtja në konsolën e ekipit.</dd>
                </div>
                {language && (
                  <div>
                    <dt>Gjuha</dt>
                    <dd>Teksti është në {language}, pa përkthim automatik.</dd>
                  </div>
                )}
              </dl>
              <div className="vs-note">
                <strong>Tekst shembull.</strong>
                <p>
                  Njoftim i shkruar për testimin e platformës, me të dhëna fiktive. Nuk është njoftim i
                  Lëvizjes.
                </p>
              </div>
              <p className="vs-njoftim-official">
                <OfficialLink className="vs-link" href={OFFICIAL_LINKS.news}>
                  Lajmet zyrtare
                </OfficialLink>
              </p>
            </aside>
          </div>
        </section>
      </article>

      {others.length > 0 && (
        <section className="vs-section vs-band-paper vs-njoftim-more" aria-labelledby="te-tjera-title">
          <div className="vs-inner">
            <SectionHead id="te-tjera-title" kicker="NJOFTIME TË TJERA" title="Lexo edhe këto." />
            <NoticeList notices={others} />
            <div className="vs-actions">
              <Link className="text-link" href="/njoftime">
                Lista e njoftimeve <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>
      )}

      <JoinBand session={session} next={next} />
    </PublicFrame>
  );
}
