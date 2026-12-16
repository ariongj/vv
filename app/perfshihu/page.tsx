import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SafeLink as Link } from "../components/SafeLink";
import { PublicFrame, type AccountNextStep, type PublicSession } from "../components/SiteChrome";
import { getAccountNextStep, getPublicSession } from "../components/publicSession";
import { JoinBand } from "../components/site/JoinBand";
import { OfficialLink } from "../components/site/OfficialLink";
import { PageHero } from "../components/site/PageHero";
import { SectionHead } from "../components/site/SectionHead";
import { sitePageMetadata } from "../components/site/metadata";
import { isHostingerRuntime } from "../chatgpt-auth";
import { signInPath } from "../login/destination";
import { JumpLinks } from "./JumpLinks";
import {
  accountStanding,
  consoleHref,
  memberStanding,
  PORTAL_CALENDAR,
  portalEventHref,
  portalHref,
  readerOf,
  shortcuts,
  type Reader,
  type Standing,
} from "./access";
import { calendarHref, eventPagePath } from "@/lib/event-address";
import { dateParts, formatTime } from "@/lib/format";
import { OFFICIAL_LINKS, PUBLISHED_STATUTE_PDF } from "@/lib/official-links";
import { publicEvents, type PublicEvent } from "@/lib/public-site";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return sitePageMetadata({
    path: "/perfshihu",
    title: "Përfshihu — Platforma e Anëtarësimit",
    description:
      "Anëtarësimi, aktivizimi, vullnetarizmi, ngjarjet, idetë, votimet, kontributi vullnetar dhe privatësia, në një vend. Koncept me të dhëna fiktive.",
  });
}

/** Read after the link to the statute PDF: where it leads and that it opens a new tab. */
const STATUTE_PDF_NOTE = "dokument PDF në faqen e KQZ-së, hapet në skedë të re";

/** The parts of this page, for the links under the hero. */
const PARTS = [
  { id: "anetaresohu", label: "Anëtarësimi" },
  { id: "aktivizo", label: "Aktivizimi" },
  { id: "vullnetar", label: "Vullnetarizmi" },
  { id: "ngjarjet", label: "Ngjarjet" },
  { id: "ide", label: "Idetë dhe votimet" },
  { id: "kontribuo", label: "Kontributi" },
  { id: "privatesia", label: "Privatësia" },
  { id: "ekipi", label: "Për ekipet" },
] as const;

/** The road of an application, in the order a person meets it. It follows the wizard and the portal. */
const APPLICATION_ROAD = [
  {
    title: "Krijo llogarinë",
    text: "Llogaria e ruan aplikimin dhe të lejon ta ndjekësh më vonë.",
  },
  {
    title: "Plotëso aplikimin",
    text: "Zgjidh Qendrën dhe Pikën, plotëso të dhënat dhe lexo deklaratat. Asgjë nuk dorëzohet pa e rishikuar ti.",
  },
  {
    title: "Shqyrtimi në Qendër",
    text: "Koordinatori i Qendrës e lexon aplikimin. Nëse i duhet një sqarim, ta kërkon në portal.",
  },
  {
    title: "Vendimi, me arsye",
    text: "Vendimin dhe arsyen e shkruar i gjen në portal. Pas aprovimit hapen votimet, idetë dhe vullnetarizmi.",
  },
] as const;

/** What linking an existing membership asks for. The facts follow the activation form. */
const ACTIVATION_NEEDS = [
  {
    title: "Numri yt i anëtarit",
    text: "Ashtu siç është në regjistrin e anëtarëve. Referenca e një aplikimi nuk është numër anëtari.",
  },
  {
    title: "Emaili në regjistër",
    text: "Emaili me të cilin je regjistruar si anëtar. Mund të jetë i ndryshëm nga emaili i llogarisë.",
  },
  {
    title: "Miratimi nga një person",
    text: "Lidhjen e miraton një person i autorizuar. Vendimin e sheh te aktivizimi dhe në portal.",
  },
] as const;

/**
 * How volunteering works in the portal, as app/portal/Volunteer.tsx does it: the same sample opportunities
 * for everyone, and only the member's interest is stored. No console module lists the interests yet.
 */
const VOLUNTEERING = [
  {
    title: "Zgjidh një mundësi",
    text: "Mundësitë shembull të konceptit janë te Vullnetarizmi në portal, të njëjtat për të gjithë.",
  },
  {
    title: "Shpreh interes",
    text: "Regjistrohet vetëm interesi yt. Mund ta tërheqësh po aty, në portal.",
  },
  {
    title: "Ende pa orar",
    text: "Në këtë version ekipi i Qendrës nuk merr listë interesash dhe orari nuk caktohet. Interesi shënohet në regjistrin e auditimit.",
  },
] as const;

/** The requests a person sends from Kërkesat e mia in the portal. The facts follow app/portal/Requests.tsx. */
const PRIVACY_REQUESTS = [
  {
    title: "Kërko një kopje",
    text: "Ekipi i privatësisë përgatit kopjen e të dhënave që ruhen për ty dhe të njofton kur është gati.",
  },
  {
    title: "Kërko korrigjim",
    text: "Trego cila e dhënë është e pasaktë ose mungon. Ndryshimin e bën një person i autorizuar, pasi ta verifikojë.",
  },
  {
    title: "Bëj një pyetje",
    text: "Pyetjen ose shqetësimin tënd e lexon vetëm ekipi i autorizuar i privatësisë.",
  },
  {
    title: "Tërhiqu nga anëtarësimi",
    text: "Kërkesë që e shqyrton një person. Asgjë nuk fshihet menjëherë dhe llogaria mbetet e hapur deri në përgjigje.",
  },
] as const;

/** The roles of the console, as app/admin/AdminClient.tsx describes them. */
const TEAM_ROLES = [
  {
    title: "Koordinimi",
    text: "Aplikimet, aktivizimet, ngjarjet, njoftimet, votimet, idetë dhe përmbajtja publike e Qendrave të caktuara.",
  },
  {
    title: "Financat",
    text: "Regjistri i kontributeve dhe eksportet financiare, pa qasje në ide private ose në vendime anëtarësimi.",
  },
  {
    title: "Privatësia",
    text: "Kërkesat për të dhënat dhe auditimi përkatës, pa qasje në financa ose në vendime anëtarësimi.",
  },
  {
    title: "Auditimi",
    text: "Pamje e gjerë vetëm për lexim. Liron rezultatet e një votimi që e ka hapur një person tjetër.",
  },
] as const;

/** How many of the soonest public events this page shows; the calendar on /ngjarjet holds them all. */
const EVENTS_IN_VIEW = 3;

/** The soonest public events, or null when they could not be read; the section then says so. */
async function readEvents() {
  try {
    return (await publicEvents()).slice(0, EVENTS_IN_VIEW);
  } catch {
    return null;
  }
}

export default async function GetInvolvedPage() {
  const [session, next, events] = await Promise.all([
    getPublicSession("/perfshihu"),
    getAccountNextStep(),
    readEvents(),
  ]);
  const reader = readerOf(session, next);
  const forward = session ? next : null;
  const passwordAccounts = isHostingerRuntime();

  return (
    <PublicFrame session={session} current="/perfshihu">
      <PageHero kicker="PËRFSHIHU" title="Mënyrat për t’u përfshirë." lead={heroLead(reader, forward)}>
        <HeroActions reader={reader} forward={forward} />
      </PageHero>

      <nav className="vs-perfshihu-jump" aria-label="Në këtë faqe">
        <div className="vs-inner">
          <span className="vs-perfshihu-jump-label" aria-hidden="true">
            Në këtë faqe
          </span>
          <JumpLinks parts={PARTS} />
        </div>
      </nav>

      <section id="shpejt" className="vs-section" aria-labelledby="shpejt-title">
        <div className="vs-inner">
          <SectionHead
            id="shpejt-title"
            kicker={reader === "staff" ? "NË KONSOLË" : "SHKURTORE"}
            title="Ato që bëhen më shpesh."
          >
            {shortcutsIntro(reader)}
          </SectionHead>
          <ul className="vs-grid vs-perfshihu-ways">
            {shortcuts(reader, session).map((way) => (
              <li key={way.title}>
                <Link className="vs-card vs-card-link vs-perfshihu-way" href={way.href}>
                  <StandingChip standing={way.standing} />
                  <h3>{way.title}</h3>
                  <p>{way.text}</p>
                  <span className="vs-card-arrow" aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        id="anetaresohu"
        className="vs-section vs-band-paper"
        aria-labelledby="anetaresohu-title"
        tabIndex={-1}
      >
        <div className="vs-inner">
          <SectionHead id="anetaresohu-title" kicker="ANËTARËSIMI" title="Apliko në Qendrën e komunës tënde.">
            Aplikimi bëhet me llogari dhe e shqyrton një person. Llogaria vetë nuk të bën anëtar dhe nuk e
            dorëzon aplikimin.
          </SectionHead>
          <ul className="vs-perfshihu-road">
            {APPLICATION_ROAD.map((stage) => (
              <li key={stage.title}>
                <h3>{stage.title}</h3>
                <p>{stage.text}</p>
              </li>
            ))}
          </ul>
          <div className="vs-perfshihu-pair">
            <ApplicationPanel reader={reader} forward={forward} />
            <div className="vs-note">
              <strong>Ky është koncept testimi.</strong>
              <p>
                Aplikimi këtu përdor të dhëna fiktive dhe nuk është anëtarësim zyrtar. Për anëtarësim zyrtar
                vlejnë statuti dhe procedurat e miratuara nga Lëvizja.
              </p>
              <p>
                Statuti i publikuar, me rishikimin e 26 dhjetorit 2021, nuk është teksti aktual i verifikuar:
                Lëvizja duhet ta konfirmojë para çdo përdorimi zyrtar.
              </p>
              <p className="vs-perfshihu-note-links">
                <OfficialLink className="vs-link" href={PUBLISHED_STATUTE_PDF} note={STATUTE_PDF_NOTE}>
                  Statuti i publikuar nga KQZ-ja
                </OfficialLink>
                <OfficialLink className="vs-link" href={OFFICIAL_LINKS.statute}>
                  Statuti në faqen zyrtare
                </OfficialLink>
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="aktivizo" className="vs-section" aria-labelledby="aktivizo-title" tabIndex={-1}>
        <div className="vs-inner">
          <SectionHead id="aktivizo-title" kicker="ANËTARËT EKZISTUES" title="Je anëtar që më parë?">
            Nëse je në regjistrin e anëtarëve, por nuk ke llogari në këtë platformë, mos apliko nga e para:
            lidhe anëtarësinë që ke me llogarinë tënde.
          </SectionHead>
          <div className="vs-perfshihu-pair">
            <ul className="vs-perfshihu-checks">
              {ACTIVATION_NEEDS.map((need) => (
                <li key={need.title}>
                  <strong>{need.title}</strong>
                  <span>{need.text}</span>
                </li>
              ))}
            </ul>
            <ActivationPanel reader={reader} forward={forward} passwordAccounts={passwordAccounts} />
          </div>
        </div>
      </section>

      <section
        id="vullnetar"
        className="vs-section vs-band-paper"
        aria-labelledby="vullnetar-title"
        tabIndex={-1}
      >
        <div className="vs-inner">
          <SectionHead id="vullnetar-title" kicker="VULLNETARIZMI" title="Shpreh interes për të ndihmuar.">
            Vullnetarizmi është për anëtarët aktivë dhe bëhet në portal. Në këtë koncept ruhet vetëm interesi
            yt për një mundësi shembull; orari nuk caktohet ende.
          </SectionHead>
          <div className="vs-perfshihu-pair">
            <ul className="vs-perfshihu-checks">
              {VOLUNTEERING.map((item) => (
                <li key={item.title}>
                  <strong>{item.title}</strong>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
            <VolunteerPanel reader={reader} forward={forward} />
          </div>
        </div>
      </section>

      <section id="ngjarjet" className="vs-section" aria-labelledby="ngjarjet-title" tabIndex={-1}>
        <div className="vs-inner">
          <SectionHead id="ngjarjet-title" kicker="NGJARJET" title="Shiko kalendarin dhe regjistrohu.">
            Takimet publike të nivelit kombëtar janë te faqja Ngjarjet, sipas datës. Regjistrimi bëhet në
            portal dhe për to mjafton llogaria. Anëtarët shohin aty edhe takimet e Qendrës së tyre.
          </SectionHead>
          <div className="vs-perfshihu-pair">
            <UpcomingEvents events={events} reader={reader} />
            <EventsPanel reader={reader} session={session} />
          </div>
        </div>
      </section>

      <section id="ide" className="vs-section vs-band-paper" aria-labelledby="ide-title" tabIndex={-1}>
        <div className="vs-inner">
          <SectionHead id="ide-title" kicker="IDE DHE VOTIME" title="Sill ide dhe voto në konsultime.">
            Idetë dhe votimet janë për anëtarët aktivë dhe bëhen në portal. Përgjigjen për idenë dhe
            rezultatin e votimit i gjen po aty.
          </SectionHead>
          <ul className="vs-grid vs-perfshihu-duo">
            <li>
              <Feature
                title="Ide dhe propozime"
                standing={memberStanding(reader)}
                text="Dërgo një propozim te ekipi i Qendrës dhe ndiq përgjigjen, që shfaqet nën idenë."
                points={[
                  "Përshkruaj problemin pa përmendur persona me emër.",
                  "Trego kujt i ndihmon dhe ku.",
                  "Zgjidh nëse ideja mbetet vetëm për ekipin apo mund të publikohet pa emrin tënd.",
                ]}
                foot={memberFoot(reader, {
                  href: portalHref(reader, "ideas"),
                  member: "Shkruaj një ide",
                  visitor: "Hyr te idetë",
                  staff: "Idetë e anëtarëve i lexon koordinimi në konsolë.",
                })}
              />
            </li>
            <li>
              <Feature
                title="Votime dhe konsultime"
                standing={memberStanding(reader)}
                text="Voto në konsultimet ku ke të drejtë pjesëmarrjeje; në telefon i gjen te “Voto”, në shiritin e poshtëm të portalit. Para se të votosh, shihet nëse vota është e fshehtë apo me emër."
                points={[
                  "Kur hapet një votim për ty, njoftimi në portal të çon drejt te fleta e tij.",
                  "Pas dorëzimit vota nuk ndryshohet dhe nuk tërhiqet.",
                  "Një kod vërteton pjesëmarrjen tënde.",
                  "Rezultatet publikohen vetëm si numra të përbashkët, pasi të mbyllet votimi.",
                ]}
                foot={memberFoot(reader, {
                  href: portalHref(reader, "voting"),
                  member: "Shiko votimet e hapura",
                  visitor: "Hyr për të votuar",
                  staff: "Votimet i organizon koordinimi në konsolë.",
                })}
              />
            </li>
          </ul>
          <p className="vs-note vs-perfshihu-after">
            Konsultimet në këtë platformë janë në mjedis testimi dhe nuk janë zgjedhje statutore.
          </p>
        </div>
      </section>

      <section id="kontribuo" className="vs-section" aria-labelledby="kontribuo-title" tabIndex={-1}>
        <div className="vs-inner">
          <SectionHead id="kontribuo-title" kicker="KONTRIBUTI VULLNETAR" title="Mbështet, nëse dëshiron.">
            Shumën e zgjedh ti. Kontributi nuk krijon anëtarësi, nuk ndryshon të drejtat e tua dhe nuk jep
            privilegje.
          </SectionHead>
          <div className="vs-perfshihu-pair">
            <ul className="vs-perfshihu-principles">
              <li>Pa detyrim për anëtarësim.</li>
              <li>Pa ndryshim të të drejtave.</li>
              <li>Pa pagesë reale në këtë mjedis testimi.</li>
            </ul>
            <ContributionPanel reader={reader} session={session} />
          </div>
        </div>
      </section>

      <section
        id="privatesia"
        className="vs-section vs-band-paper"
        aria-labelledby="privatesia-title"
        tabIndex={-1}
      >
        <div className="vs-inner">
          <SectionHead
            id="privatesia-title"
            kicker="TË DHËNAT E TUA"
            title="Të dhënat e tua dhe kërkesat për to."
          >
            Kërkesat për të dhënat e tua i dërgon dhe i ndjek te Kërkesat e mia në portal. Çdo kërkesë e
            shqyrton një person; aty sheh statusin, afatin e përgjigjes dhe përgjigjen e ekipit. Kanalet e
            njoftimeve i zgjedh te Profili dhe privatësia.
          </SectionHead>
          <ul className="vs-grid">
            {PRIVACY_REQUESTS.map((request) => (
              <li key={request.title}>
                <div className="vs-card">
                  <h3>{request.title}</h3>
                  <p>{request.text}</p>
                </div>
              </li>
            ))}
          </ul>
          <PrivacyActions reader={reader} />
          <p className="vs-note vs-perfshihu-after">
            Mjedis testimi: kjo nuk është procedurë zyrtare dhe përdor vetëm të dhëna fiktive.
          </p>
        </div>
      </section>

      <section id="ekipi" className="vs-section vs-band-dark" aria-labelledby="ekipi-title" tabIndex={-1}>
        <div className="vs-inner">
          <SectionHead id="ekipi-title" kicker="PËR EKIPET E QENDRAVE" title="Konsola e ekipit, sipas rolit.">
            Koordinimi, financat, privatësia dhe auditimi punojnë në të njëjtën konsolë. Secili rol sheh vetëm
            modulet e veta, brenda Qendrave që i janë caktuar.
          </SectionHead>
          <ul className="vs-grid">
            {TEAM_ROLES.map((role) => (
              <li key={role.title}>
                <div className="vs-card">
                  <h3>{role.title}</h3>
                  <p>{role.text}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="vs-perfshihu-pair vs-perfshihu-team">
            <div className="vs-note">
              <strong>Rolet i cakton serveri.</strong>
              <p>
                Askush nuk ia jep vetes një rol. Llogaria e konsolës është e ndarë nga llogaria e anëtarit,
                dhe veprimet e ekipit ruhen në regjistrin e auditimit.
              </p>
            </div>
            <TeamActions reader={reader} session={session} />
          </div>
        </div>
      </section>

      <JoinBand session={session} next={next} />
    </PublicFrame>
  );
}

/** The opening paragraph, worded for where the reader stands. */
function heroLead(reader: Reader, forward: AccountNextStep | null) {
  if (reader === "member")
    return "Je anëtar. Votimet, ngjarjet, idetë dhe vullnetarizmi të presin në portal; nga këtu hyn drejt te secila.";
  if (reader === "staff")
    return "Je kyçur me llogari administrative. Kjo faqe tregon rrugët e anëtarëve; ti i ndjek ato në konsolë, sipas roleve që të janë caktuar.";
  if (reader === "account")
    return `${forward ? `${forward.title} ` : ""}Në ngjarjet publike regjistrohesh që tani me llogarinë tënde; votimet, idetë dhe vullnetarizmi hapen kur anëtarësia jote të jetë aktive.`;
  return "Apliko për anëtarësim, lidh anëtarësinë që ke, regjistrohu në ngjarje dhe, si anëtar, voto e sill ide. Secila rrugë të çon drejt te pjesa e duhur e platformës.";
}

function HeroActions({ reader, forward }: { reader: Reader; forward: AccountNextStep | null }) {
  if (reader === "visitor")
    return (
      <>
        <Link className="button" href="/#fillo">
          Fillo aplikimin <span aria-hidden="true">→</span>
        </Link>
        <Link className="text-link" href={signInPath("/portal")}>
          Hyr në portal
        </Link>
      </>
    );
  const primary = forward ?? { href: "/admin", label: "Hap administratën" };
  return (
    <>
      <Link className="button" href={primary.href}>
        {primary.label} <span aria-hidden="true">→</span>
      </Link>
      {reader === "staff" ? (
        <a className="text-link" href="#ekipi">
          Për ekipet e Qendrave <span aria-hidden="true">↓</span>
        </a>
      ) : reader === "member" ? (
        <Link className="text-link" href="/portal#voting">
          Voto në konsultime
        </Link>
      ) : (
        forward?.secondary && (
          <Link className="text-link" href={forward.secondary.href}>
            {forward.secondary.label}
          </Link>
        )
      )}
    </>
  );
}

function shortcutsIntro(reader: Reader) {
  if (reader === "staff")
    return "Llogaria administrative nuk voton dhe nuk regjistrohet si anëtare. Këto të çojnë te modulet që hapin rolet e tua.";
  if (reader === "member") return "Secila hapet drejt në portal, te pjesa e saj.";
  if (reader === "account")
    return "Kalendarin, regjistrimet dhe përgjigjet i ke që tani. Votimet hapen kur anëtarësia jote të jetë aktive.";
  return "Kalendarin e sheh pa hyrë. Për të tjerat të duhet llogaria: hyr një herë dhe portali hapet aty ku e kërkove.";
}

function StandingChip({ standing }: { standing: Standing }) {
  return <span className={standing.open ? "vs-chip vs-perfshihu-open" : "vs-chip"}>{standing.label}</span>;
}

/** The panel beside a section's content: where the reader stands and the way forward from there. */
function Panel({
  title,
  standing,
  children,
  actions,
}: {
  title: string;
  standing?: Standing;
  /** One or more paragraphs. */
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="vs-card vs-perfshihu-panel">
      {standing && <StandingChip standing={standing} />}
      <h3>{title}</h3>
      {children}
      {actions && <div className="vs-actions">{actions}</div>}
    </div>
  );
}

function ApplicationPanel({ reader, forward }: { reader: Reader; forward: AccountNextStep | null }) {
  if (reader === "staff")
    return (
      <Panel
        title="Aplikimet shqyrtohen në konsolë."
        actions={
          <Link className="button button-outline" href="/admin">
            Hap administratën <span aria-hidden="true">→</span>
          </Link>
        }
      >
        <p>
          Llogaria administrative nuk aplikon si anëtare. Aplikimet i shqyrton koordinatori, brenda Qendrave
          që i janë caktuar.
        </p>
      </Panel>
    );
  if (forward)
    return (
      <Panel
        title={forward.title}
        actions={
          <>
            <Link className="button" href={forward.href}>
              {forward.label} <span aria-hidden="true">→</span>
            </Link>
            {forward.secondary && (
              <Link className="text-link" href={forward.secondary.href}>
                {forward.secondary.label}
              </Link>
            )}
          </>
        }
      >
        <p>{forward.body}</p>
      </Panel>
    );
  return (
    <Panel
      title="Fillo me llogarinë."
      actions={
        <>
          <Link className="button" href="/#fillo">
            Krijo llogarinë <span aria-hidden="true">→</span>
          </Link>
          <Link className="text-link" href={signInPath("/apliko")}>
            Hyr dhe vazhdo aplikimin
          </Link>
        </>
      }
    >
      <p>Karta e llogarisë është në faqen kryesore. Nëse ke llogari, hyr dhe vazhdo aplikimin aty ku e le.</p>
    </Panel>
  );
}

function ActivationPanel({
  reader,
  forward,
  passwordAccounts,
}: {
  reader: Reader;
  forward: AccountNextStep | null;
  passwordAccounts: boolean;
}) {
  if (reader === "staff")
    return (
      <Panel
        title="Aktivizimet miratohen në konsolë."
        actions={
          <Link className="button button-outline" href="/admin">
            Hap administratën <span aria-hidden="true">→</span>
          </Link>
        }
      >
        <p>
          Llogaria administrative nuk ka anëtarësi për të lidhur. Kërkesat për aktivizim i miraton një person
          i autorizuar.
        </p>
      </Panel>
    );
  if (reader === "member")
    return (
      <Panel title="Anëtarësia jote është aktive." standing={{ label: "E lidhur me llogarinë", open: true }}>
        <p>Kjo llogari është anëtare, ndaj nuk ka çfarë të aktivizohet.</p>
      </Panel>
    );
  // getAccountNextStep() leads an account whose activation awaits a decision back to /aktivizo.
  if (reader === "account" && forward?.href === "/aktivizo")
    return (
      <Panel
        title={forward.title}
        actions={
          <Link className="button" href="/aktivizo">
            {forward.label} <span aria-hidden="true">→</span>
          </Link>
        }
      >
        <p>{forward.body}</p>
      </Panel>
    );
  if (reader === "account")
    return (
      <Panel
        title="Aktivizimi është për anëtarët pa llogari."
        actions={
          <Link className="button button-outline" href="/aktivizo">
            Hap aktivizimin <span aria-hidden="true">→</span>
          </Link>
        }
      >
        <p>
          Je në regjistrin e anëtarëve? Hap aktivizimin. Nëse ke aplikuar nga kjo llogari, aktivizimi nuk të
          duhet: aplikimin e ndjek në portal.
        </p>
      </Panel>
    );
  return (
    <Panel
      title="Hyr, pastaj lidhe anëtarësinë."
      actions={
        <Link className="button" href={signInPath("/aktivizo")}>
          Aktivizo anëtarësinë <span aria-hidden="true">→</span>
        </Link>
      }
    >
      <p>
        {passwordAccounts
          ? "Nëse nuk ke ende llogari, në faqen e hyrjes zgjidh “Krijo llogari”. Pas hyrjes hapet aktivizimi."
          : "Pas hyrjes hapet drejt aktivizimi."}
      </p>
    </Panel>
  );
}

function VolunteerPanel({ reader, forward }: { reader: Reader; forward: AccountNextStep | null }) {
  const standing = memberStanding(reader);
  if (reader === "staff")
    return (
      <Panel title="Për llogaritë e anëtarëve.">
        <p>Llogaria administrative nuk regjistron interes si anëtare.</p>
      </Panel>
    );
  if (reader === "member")
    return (
      <Panel
        title="Zgjidh një mundësi."
        standing={standing}
        actions={
          <Link className="button" href="/portal#volunteer">
            Hap vullnetarizmin <span aria-hidden="true">→</span>
          </Link>
        }
      >
        <p>Mundësitë shembull dhe interesat e tua janë te Vullnetarizmi në portal.</p>
      </Panel>
    );
  if (reader === "account")
    return (
      <Panel
        title="Hapet kur anëtarësia jote të jetë aktive."
        standing={standing}
        actions={
          <a className="text-link" href="#anetaresohu">
            Ku je me anëtarësinë <span aria-hidden="true">↑</span>
          </a>
        }
      >
        <p>{forward ? `${forward.title} ` : ""}Vullnetarizmi, idetë dhe votimet janë për anëtarët aktivë.</p>
      </Panel>
    );
  return (
    <Panel
      title="Shiko mundësitë në portal."
      standing={standing}
      actions={
        <Link className="button" href={portalHref(reader, "volunteer")}>
          Hyr te vullnetarizmi <span aria-hidden="true">→</span>
        </Link>
      }
    >
      <p>Pas hyrjes hapet Vullnetarizmi në portal. Interesin e regjistrojnë anëtarët aktivë.</p>
    </Panel>
  );
}

/**
 * The soonest public events, each leading to its place in the calendar on /ngjarjet and, for anyone who may
 * register, to its own row in the portal.
 */
function UpcomingEvents({ events, reader }: { events: PublicEvent[] | null; reader: Reader }) {
  if (!events)
    return (
      <div className="vs-empty">
        <h3>Ngjarjet nuk u lexuan tani.</h3>
        <p>Provo përsëri pak më vonë, ose hap kalendarin te faqja Ngjarjet.</p>
      </div>
    );
  if (!events.length)
    return (
      <div className="vs-empty">
        <h3>Nuk ka ngjarje publike të ardhshme tani.</h3>
        <p>
          Kur ekipi publikon një takim kombëtar, ai del te faqja Ngjarjet. Anëtarët shohin në portal edhe
          takimet e Qendrës së tyre.
        </p>
      </div>
    );
  return (
    <div className="vs-perfshihu-upcoming">
      <ul className="vs-perfshihu-events" aria-label="Ngjarjet më të afërta">
        {events.map((event) => {
          const parts = dateParts(event.event_date);
          const register = portalEventHref(reader, event.id);
          return (
            <li key={event.id} className="vs-perfshihu-event">
              {parts && (
                <time className="vs-date" dateTime={new Date(event.event_date).toISOString()}>
                  <strong>{parts.day}</strong>
                  <span>{parts.monthShort}</span>
                  <small>{parts.year}</small>
                </time>
              )}
              <div>
                <h3>
                  <Link className="vs-perfshihu-event-link" href={eventPagePath(event.id)}>
                    {event.title}
                  </Link>
                </h3>
                <p>
                  {parts
                    ? `${parts.weekdayName}, ora ${formatTime(event.event_date)}`
                    : "Ora njoftohet më vonë"}
                  {" · "}
                  {event.location || "Vendi njoftohet më vonë"}
                </p>
                {register && (
                  <Link className="text-link vs-perfshihu-event-register" href={register}>
                    {reader === "visitor" ? "Hyr për t’u regjistruar" : "Regjistrohu në portal"}
                    <span className="sr-only">: {event.title}</span>
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="vs-perfshihu-small">
        <a className="text-link" href={calendarHref()}>
          Shto ngjarjet publike në kalendarin tënd <span aria-hidden="true">↓</span>
        </a>
        <span className="vs-perfshihu-hint">Skedar që e hap kalendari i telefonit ose i kompjuterit.</span>
      </p>
    </div>
  );
}

function EventsPanel({ reader, session }: { reader: Reader; session: PublicSession | null }) {
  const calendar = (
    <Link className="button" href="/ngjarjet">
      Hap kalendarin <span aria-hidden="true">→</span>
    </Link>
  );
  if (reader === "staff" && session) {
    const events = session.adminModules.includes("events");
    return (
      <Panel
        title="Ngjarjet ndiqen në konsolë."
        actions={
          <>
            {calendar}
            <Link className="text-link" href={consoleHref(session, "events")}>
              {events ? "Hap ngjarjet në administratë" : "Hap administratën"}
            </Link>
          </>
        }
      >
        <p>
          {events
            ? "Draftet, publikimi dhe numri i të regjistruarve janë te moduli Ngjarjet i konsolës."
            : "Ngjarjet i menaxhon koordinimi dhe i lexon auditimi; rolet e tua nuk e hapin këtë modul."}
        </p>
      </Panel>
    );
  }
  if (reader === "visitor")
    return (
      <Panel
        title="Regjistrohu me llogarinë tënde."
        standing={accountStanding(reader)}
        actions={
          <>
            {calendar}
            <Link className="text-link" href={portalHref(reader, "events")}>
              Hyr për t’u regjistruar
            </Link>
          </>
        }
      >
        <p>
          Për takimet publike mjafton llogaria; anëtarësia nuk kërkohet. Lidhja e secilit takim të çon, pas
          hyrjes, te ai takim në portal. Regjistrimi yt nuk shfaqet publikisht.
        </p>
      </Panel>
    );
  return (
    <Panel
      title="Regjistrohu në portal."
      standing={accountStanding(reader)}
      actions={
        <>
          <Link className="button" href={PORTAL_CALENDAR}>
            Hap kalendarin <span aria-hidden="true">→</span>
          </Link>
          <Link className="text-link" href="/portal#events">
            Hap Ngjarjet në portal
          </Link>
        </>
      }
    >
      <p>
        Lidhja e secilit takim të çon te ai takim në portal. Aty sheh sa vende kanë mbetur dhe konfirmon
        pjesëmarrjen, ose hyn në listën e pritjes kur vendet plotësohen. Pamja Kalendari i tregon takimet
        sipas muajit, dhe Regjistrimet e mia ato ku je regjistruar ose në pritje. Nëse nuk vjen dot, anuloje
        regjistrimin dhe vendi i kalon personit të radhës.
      </p>
    </Panel>
  );
}

/** A card of a part of the portal that only active members use, with the way to it at its foot. */
function Feature({
  title,
  standing,
  text,
  points,
  foot,
}: {
  title: string;
  standing: Standing;
  text: string;
  points: readonly string[];
  foot: ReactNode;
}) {
  return (
    <div className="vs-card vs-perfshihu-feature">
      <StandingChip standing={standing} />
      <h3>{title}</h3>
      <p>{text}</p>
      <ul className="vs-perfshihu-points">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      <div className="vs-perfshihu-foot">{foot}</div>
    </div>
  );
}

/** The foot of a member-only card: the link for a member or a visitor, and a plain line for the rest. */
function memberFoot(
  reader: Reader,
  words: { href: string; member: string; visitor: string; staff: string },
): ReactNode {
  if (reader === "member" || reader === "visitor")
    return (
      <Link className="text-link" href={words.href}>
        {reader === "member" ? words.member : words.visitor} <span aria-hidden="true">→</span>
      </Link>
    );
  return (
    <p className="vs-perfshihu-small">
      {reader === "staff" ? words.staff : "Hapet kur anëtarësia jote të jetë aktive."}
    </p>
  );
}

function ContributionPanel({ reader, session }: { reader: Reader; session: PublicSession | null }) {
  const rules = (
    <Link className="text-link" href="/legal#contributions">
      Rregullat e kontributeve
    </Link>
  );
  if (reader === "staff" && session) {
    const finance = session.adminModules.includes("finance");
    return (
      <Panel
        title="Llogaria administrative nuk kontribuon si anëtare."
        actions={
          <>
            <Link className="button button-outline" href={consoleHref(session, "finance")}>
              {finance ? "Hap Financat në administratë" : "Hap administratën"}{" "}
              <span aria-hidden="true">→</span>
            </Link>
            {rules}
          </>
        }
      >
        <p>
          {finance
            ? "Kontributet e anëtarëve i ndjek te Financat."
            : "Kontributet e anëtarëve i ndjekin rolet e financave dhe të auditimit."}
        </p>
      </Panel>
    );
  }
  if (reader === "visitor")
    return (
      <Panel
        title="Si mysafir ose me llogari."
        actions={
          <>
            <Link className="button" href="/donacione">
              Hap Donacionet <span aria-hidden="true">→</span>
            </Link>
            {rules}
          </>
        }
      >
        <p>
          Te Donacionet zgjedh mënyrën: pa llogari, ose me llogarinë tënde për t’i ndjekur regjistrat në
          portal.
        </p>
      </Panel>
    );
  return (
    <Panel
      title="Regjistrat e tu janë në portal."
      actions={
        <>
          <Link className="button" href="/donacione">
            Hap Donacionet <span aria-hidden="true">→</span>
          </Link>
          <Link className="text-link" href="/portal#contributions">
            Kontributet e mia
          </Link>
          {rules}
        </>
      }
    >
      <p>Te Donacionet zgjedh shumën. Regjistrat e tu të testimit i ndjek te Kontributet në portal.</p>
    </Panel>
  );
}

function PrivacyActions({ reader }: { reader: Reader }) {
  const rules = (
    <Link className="text-link" href="/legal#privacy">
      Rregullat e privatësisë
    </Link>
  );
  if (reader === "staff")
    return (
      <div className="vs-perfshihu-row">
        <p className="vs-perfshihu-small">
          Kërkesat e privatësisë i shqyrton roli i privatësisë në konsolë. Llogaria administrative nuk ka
          profil anëtari.
        </p>
        <div className="vs-actions">
          <Link className="button button-outline" href="/admin">
            Hap administratën <span aria-hidden="true">→</span>
          </Link>
          {rules}
        </div>
      </div>
    );
  return (
    <div className="vs-actions">
      <Link className="button" href={portalHref(reader, "requests")}>
        {reader === "visitor" ? "Hyr te Kërkesat e mia" : "Hap Kërkesat e mia në portal"}{" "}
        <span aria-hidden="true">→</span>
      </Link>
      {rules}
    </div>
  );
}

function TeamActions({ reader, session }: { reader: Reader; session: PublicSession | null }) {
  if (reader === "staff" && session)
    return (
      <div className="vs-perfshihu-team-actions">
        <p>Je kyçur me llogari administrative. Modulet që të hapen varen nga rolet e tua.</p>
        <div className="vs-actions">
          <Link className="button" href="/admin">
            Hap administratën <span aria-hidden="true">→</span>
          </Link>
          {session.adminModules.includes("events") && (
            <Link className="text-link" href="/admin#events">
              Ngjarjet në administratë
            </Link>
          )}
          {session.adminModules.includes("finance") && (
            <Link className="text-link" href="/admin#finance">
              Financat në administratë
            </Link>
          )}
        </div>
      </div>
    );
  return (
    <div className="vs-perfshihu-team-actions">
      <p>
        {reader === "visitor"
          ? "Konsola hapet vetëm me llogarinë administrative që ta ka caktuar serveri."
          : "Je kyçur me llogari anëtari. Për konsolën dil dhe hyr me llogarinë administrative që ta ka caktuar serveri."}
      </p>
      <div className="vs-actions">
        <Link className="button" href="/login?mode=admin&return_to=/admin">
          Hyr në konsolë <span aria-hidden="true">→</span>
        </Link>
      </div>
    </div>
  );
}
