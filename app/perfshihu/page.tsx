import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Art, eventArt, type ArtName } from "../components/Art";
import { SafeLink as Link } from "../components/SafeLink";
import { ShellIcon, type ShellIconName } from "../components/ShellIcon";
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

/** Where the picture beside a part's heading is drawn: half the column on a wide screen, the width below. */
const PART_ART_SIZES = "(max-width: 900px) calc(100vw - 40px), (max-width: 1200px) 40vw, 480px";

/** The road of an application, in the order a person meets it. It follows the wizard and the portal. */
const APPLICATION_ROAD: readonly { title: string; text: string; icon: ShellIconName }[] = [
  { title: "Krijo llogarinë", text: "Ruan aplikimin dhe të lejon ta ndjekësh.", icon: "user" },
  {
    title: "Plotëso aplikimin",
    text: "Qendra, Pika dhe deklaratat. Asgjë nuk dorëzohet pa e rishikuar ti.",
    icon: "clipboard",
  },
  {
    title: "Shqyrtimi në Qendër",
    text: "Koordinatori e lexon; nëse i duhet një sqarim, ta kërkon në portal.",
    icon: "users",
  },
  {
    title: "Vendimi, me arsye",
    text: "E gjen në portal. Pas aprovimit hapen votimet, idetë dhe vullnetarizmi.",
    icon: "document",
  },
];

/** A line of what a step asks for or how it goes, with its icon. */
type Check = { title: string; text: string; icon: ShellIconName };

/** What linking an existing membership asks for. The facts follow the activation form. */
const ACTIVATION_NEEDS: readonly Check[] = [
  {
    title: "Numri yt i anëtarit",
    text: "Siç është në regjistër. Referenca e një aplikimi nuk është numër anëtari.",
    icon: "key",
  },
  {
    title: "Emaili në regjistër",
    text: "Mund të jetë i ndryshëm nga emaili i llogarisë.",
    icon: "database",
  },
  {
    title: "Miratimi nga një person",
    text: "Lidhjen e miraton një person i autorizuar; vendimin e sheh në portal.",
    icon: "shield",
  },
];

/**
 * How volunteering works in the portal, as app/portal/Volunteer.tsx does it: the same sample opportunities
 * for everyone, and only the member's interest is stored. No console module lists the interests yet.
 */
const VOLUNTEERING: readonly Check[] = [
  {
    title: "Zgjidh një mundësi",
    text: "Mundësitë shembull të konceptit janë te Vullnetarizmi në portal, të njëjtat për të gjithë.",
    icon: "search",
  },
  {
    title: "Shpreh interes",
    text: "Regjistrohet vetëm interesi yt; e tërheq po aty.",
    icon: "heart",
  },
  {
    title: "Ende pa orar",
    text: "Ekipi i Qendrës nuk merr ende listë interesash dhe orari nuk caktohet.",
    icon: "calendar",
  },
];

/** The requests a person sends from Kërkesat e mia in the portal. The facts follow app/portal/Requests.tsx. */
const PRIVACY_REQUESTS: readonly Check[] = [
  {
    title: "Kërko një kopje",
    text: "Ekipi përgatit kopjen e të dhënave të tua dhe të njofton kur është gati.",
    icon: "document",
  },
  {
    title: "Kërko korrigjim",
    text: "Trego çfarë është e pasaktë; e ndryshon një person i autorizuar, pasi ta verifikojë.",
    icon: "clipboard",
  },
  {
    title: "Bëj një pyetje",
    text: "E lexon vetëm ekipi i autorizuar i privatësisë.",
    icon: "shield",
  },
  {
    title: "Tërhiqu nga anëtarësimi",
    text: "E shqyrton një person. Asgjë nuk fshihet menjëherë.",
    icon: "logout",
  },
];

/** The roles of the console, as app/admin/AdminClient.tsx describes them. */
const TEAM_ROLES: readonly Check[] = [
  {
    title: "Koordinimi",
    text: "Aplikimet, aktivizimet, ngjarjet, njoftimet, votimet, idetë dhe faqet publike të Qendrave të caktuara.",
    icon: "structure",
  },
  {
    title: "Financat",
    text: "Kontributet dhe eksportet, pa ide private dhe pa vendime anëtarësimi.",
    icon: "banknote",
  },
  {
    title: "Privatësia",
    text: "Kërkesat për të dhënat, pa financa dhe pa vendime anëtarësimi.",
    icon: "lock",
  },
  {
    title: "Auditimi",
    text: "Vetëm lexim. Liron rezultatet e një votimi që e ka hapur dikush tjetër.",
    icon: "search",
  },
];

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
      <PageHero
        kicker="PËRFSHIHU"
        title="Mënyrat për t’u përfshirë."
        lead={heroLead(reader, forward)}
        art="stenda"
      >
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
                <Link className="vs-card vs-card-link vs-icon-card vs-perfshihu-way" href={way.href}>
                  <span className="vs-perfshihu-way-top">
                    <span className="vs-icon">
                      <ShellIcon name={way.icon} size={24} />
                    </span>
                    <StandingChip standing={way.standing} />
                  </span>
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
          <PartIntro art="aplikimi">
            <SectionHead
              id="anetaresohu-title"
              kicker="ANËTARËSIMI"
              title="Apliko në Qendrën e komunës tënde."
            >
              Aplikimin e shqyrton një person. Llogaria vetë nuk të bën anëtar dhe nuk e dorëzon aplikimin.
            </SectionHead>
          </PartIntro>
          <ol className="vs-flow vs-perfshihu-flow">
            {APPLICATION_ROAD.map((stage) => (
              <li key={stage.title}>
                <span className="vs-flow-icon">
                  <ShellIcon name={stage.icon} size={28} />
                </span>
                <h3>{stage.title}</h3>
                <p>{stage.text}</p>
              </li>
            ))}
          </ol>
          <div className="vs-perfshihu-pair">
            <ApplicationPanel reader={reader} forward={forward} />
            <div className="vs-note">
              <strong>Ky është koncept testimi.</strong>
              <p>
                Të dhëna fiktive, jo anëtarësim zyrtar. Për anëtarësim zyrtar vlejnë statuti dhe procedurat e
                miratuara nga Lëvizja.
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
          <PartIntro art="njoftimet" start>
            <SectionHead id="aktivizo-title" kicker="ANËTARËT EKZISTUES" title="Je anëtar që më parë?">
              Je në regjistrin e anëtarëve, por pa llogari këtu? Mos apliko nga e para: lidhe anëtarësinë me
              llogarinë tënde.
            </SectionHead>
          </PartIntro>
          <div className="vs-perfshihu-pair">
            <Checks items={ACTIVATION_NEEDS} />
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
          <PartIntro art="vullnetaret">
            <SectionHead id="vullnetar-title" kicker="VULLNETARIZMI" title="Shpreh interes për të ndihmuar.">
              Për anëtarët aktivë, në portal. Në këtë koncept ruhet vetëm interesi yt.
            </SectionHead>
          </PartIntro>
          <div className="vs-perfshihu-pair">
            <Checks items={VOLUNTEERING} />
            <VolunteerPanel reader={reader} forward={forward} />
          </div>
        </div>
      </section>

      <section id="ngjarjet" className="vs-section" aria-labelledby="ngjarjet-title" tabIndex={-1}>
        <div className="vs-inner">
          <SectionHead id="ngjarjet-title" kicker="NGJARJET" title="Shiko kalendarin dhe regjistrohu.">
            Takimet publike kombëtare, sipas datës. Për regjistrim mjafton llogaria; anëtarët shohin në portal
            edhe takimet e Qendrës së tyre.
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
            Për anëtarët aktivë, në portal. Përgjigjen dhe rezultatin i gjen po aty.
          </SectionHead>
          <ul className="vs-grid vs-perfshihu-duo">
            <li>
              <Feature
                art="ideja"
                title="Ide dhe propozime"
                standing={memberStanding(reader)}
                text="Dërgo një propozim te ekipi i Qendrës; përgjigja shfaqet nën idenë."
                points={[
                  "Pa përmendur persona me emër.",
                  "Kujt i ndihmon dhe ku.",
                  "Vetëm për ekipin, ose publike pa emrin tënd.",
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
                art="votimi"
                title="Votime dhe konsultime"
                standing={memberStanding(reader)}
                text="Voto ku ke të drejtë pjesëmarrjeje; në telefon, te “Voto”, në shiritin e poshtëm të portalit."
                points={[
                  "Njoftimi në portal të çon drejt te fleta e votimit.",
                  "Para votës e sheh nëse është e fshehtë apo me emër.",
                  "Pas dorëzimit vota nuk ndryshohet; një kod vërteton pjesëmarrjen.",
                  "Rezultatet dalin vetëm si numra të përbashkët, pas mbylljes.",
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
          <div className="vs-perfshihu-intro vs-perfshihu-intro-start">
            <SectionHead id="kontribuo-title" kicker="KONTRIBUTI VULLNETAR" title="Mbështet, nëse dëshiron.">
              Shumën e zgjedh ti.
            </SectionHead>
            <span className="vs-perfshihu-tile">
              <ShellIcon name="heart" size={56} />
            </span>
          </div>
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
            I dërgon dhe i ndjek te Kërkesat e mia në portal; secilën e shqyrton një person. Kanalet e
            njoftimeve i zgjedh te Profili dhe privatësia.
          </SectionHead>
          <IconCards items={PRIVACY_REQUESTS} />
          <PrivacyActions reader={reader} />
          <p className="vs-note vs-perfshihu-after">
            Mjedis testimi: kjo nuk është procedurë zyrtare dhe përdor vetëm të dhëna fiktive.
          </p>
        </div>
      </section>

      <section id="ekipi" className="vs-section vs-band-dark" aria-labelledby="ekipi-title" tabIndex={-1}>
        <div className="vs-inner">
          <PartIntro art="punetoria" start dark>
            <SectionHead
              id="ekipi-title"
              kicker="PËR EKIPET E QENDRAVE"
              title="Konsola e ekipit, sipas rolit."
            >
              Secili rol sheh vetëm modulet e veta, brenda Qendrave që i janë caktuar.
            </SectionHead>
          </PartIntro>
          <IconCards items={TEAM_ROLES} />
          <div className="vs-perfshihu-pair vs-perfshihu-team">
            <div className="vs-note">
              <strong>Rolet i cakton serveri.</strong>
              <p>
                Askush nuk ia jep vetes një rol. Llogaria e konsolës është e ndarë nga ajo e anëtarit, dhe
                veprimet e ekipit ruhen në regjistrin e auditimit.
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

/**
 * The head of a part with its picture beside it. `start` puts the picture before the words on a wide screen;
 * `dark` draws its frame for the dark band. Below the head on a narrow screen, as a short banner.
 */
function PartIntro({
  art,
  start = false,
  dark = false,
  children,
}: {
  art: ArtName;
  start?: boolean;
  dark?: boolean;
  children: ReactNode;
}) {
  const frame = ["vs-frame", start ? "vs-frame-left" : "", dark ? "vs-frame-dark" : "", "vs-perfshihu-art"]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={start ? "vs-perfshihu-intro vs-perfshihu-intro-start" : "vs-perfshihu-intro"}>
      {children}
      <div className={frame}>
        <Art name={art} sizes={PART_ART_SIZES} />
      </div>
    </div>
  );
}

/** What a step asks for, a line each with its icon. */
function Checks({ items }: { items: readonly Check[] }) {
  return (
    <ul className="vs-perfshihu-checks">
      {items.map((item) => (
        <li key={item.title}>
          <span className="vs-icon">
            <ShellIcon name={item.icon} size={22} />
          </span>
          <strong>{item.title}</strong>
          <span>{item.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Cards that each open with an icon, a title and one line. */
function IconCards({ items }: { items: readonly Check[] }) {
  return (
    <ul className="vs-grid">
      {items.map((item) => (
        <li key={item.title}>
          <div className="vs-card vs-icon-card">
            <span className="vs-icon">
              <ShellIcon name={item.icon} size={24} />
            </span>
            <h3>{item.title}</h3>
            <p>{item.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** The opening paragraph, worded for where the reader stands. */
function heroLead(reader: Reader, forward: AccountNextStep | null) {
  if (reader === "member")
    return "Je anëtar. Votimet, ngjarjet, idetë dhe vullnetarizmi të presin në portal.";
  if (reader === "staff")
    return "Je kyçur me llogari administrative. Rrugët e anëtarëve i ndjek në konsolë, sipas roleve të tua.";
  if (reader === "account")
    return `${forward ? `${forward.title} ` : ""}Në ngjarjet publike regjistrohesh që tani; votimet, idetë dhe vullnetarizmi hapen me anëtarësinë aktive.`;
  return "Apliko, lidh anëtarësinë që ke, regjistrohu në ngjarje dhe, si anëtar, voto e sill ide.";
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
  if (reader === "staff") return "Llogaria administrative nuk voton dhe nuk regjistrohet si anëtare.";
  if (reader === "member") return undefined;
  if (reader === "account") return "Votimet hapen kur anëtarësia jote të jetë aktive.";
  return "Kalendari shihet pa hyrë; për të tjerat të duhet llogaria.";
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
        <p>Aplikimet i shqyrton koordinatori, brenda Qendrave që i janë caktuar.</p>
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
      <p>Karta e llogarisë është në faqen kryesore. Me llogari, vazhdo aty ku e le.</p>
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
        <p>Kërkesat për aktivizim i miraton një person i autorizuar.</p>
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
        <p>Nëse ke aplikuar nga kjo llogari, aktivizimi nuk të duhet: aplikimin e ndjek në portal.</p>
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
        <p>Mundësitë dhe interesat e tua janë te Vullnetarizmi në portal.</p>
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
      <p>Interesin e regjistrojnë anëtarët aktivë, pas hyrjes.</p>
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
        <p>Provo përsëri më vonë, ose hap kalendarin te faqja Ngjarjet.</p>
      </div>
    );
  if (!events.length)
    return (
      <div className="vs-empty">
        <h3>Nuk ka ngjarje publike të ardhshme tani.</h3>
        <p>Kur ekipi publikon një takim kombëtar, ai del te faqja Ngjarjet.</p>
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
              <div className="vs-perfshihu-event-media">
                <Art name={eventArt(event.title)} className="vs-perfshihu-event-art" sizes="120px" />
                {parts && (
                  <time className="vs-date" dateTime={new Date(event.event_date).toISOString()}>
                    <strong>{parts.day}</strong>
                    <span>{parts.monthShort}</span>
                    <small>{parts.year}</small>
                  </time>
                )}
              </div>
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
          Anëtarësia nuk kërkohet. Lidhja e secilit takim të çon, pas hyrjes, te ai takim në portal;
          regjistrimi yt nuk shfaqet publikisht.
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
        Te secili takim sheh sa vende kanë mbetur dhe konfirmon, ose hyn në listën e pritjes. Pamja Kalendari
        i tregon sipas muajit. Nëse nuk vjen dot, anuloje dhe vendi i kalon personit të radhës.
      </p>
    </Panel>
  );
}

/** A card of a part of the portal that only active members use, with the way to it at its foot. */
function Feature({
  art,
  title,
  standing,
  text,
  points,
  foot,
}: {
  art: ArtName;
  title: string;
  standing: Standing;
  text: string;
  points: readonly string[];
  foot: ReactNode;
}) {
  return (
    <div className="vs-card vs-perfshihu-feature">
      <Art
        name={art}
        className="vs-perfshihu-feature-art"
        sizes="(max-width: 760px) calc(100vw - 40px), (max-width: 1200px) 46vw, 580px"
      />
      <div className="vs-perfshihu-feature-body">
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
        <p>Pa llogari, ose me llogarinë tënde për t’i ndjekur regjistrat në portal.</p>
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
      <p>Regjistrat e testimit i ndjek te Kontributet në portal.</p>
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
        <p className="vs-perfshihu-small">Kërkesat i shqyrton roli i privatësisë në konsolë.</p>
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
        <p>Modulet që të hapen varen nga rolet e tua.</p>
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
          : "Për konsolën dil dhe hyr me llogarinë administrative që ta ka caktuar serveri."}
      </p>
      <div className="vs-actions">
        <Link className="button" href="/login?mode=admin&return_to=/admin">
          Hyr në konsolë <span aria-hidden="true">→</span>
        </Link>
      </div>
    </div>
  );
}
