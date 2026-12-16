import type { Metadata } from "next";
import { SafeLink as Link } from "../components/SafeLink";
import { PublicFrame, type PublicSession } from "../components/SiteChrome";
import { getAccountNextStep, getPublicSession } from "../components/publicSession";
import { JoinBand } from "../components/site/JoinBand";
import { PageHero } from "../components/site/PageHero";
import { SectionHead } from "../components/site/SectionHead";
import { sitePageMetadata } from "../components/site/metadata";
import { signInPath } from "../login/destination";
import { portalEventHref, readerOf, type Reader } from "../perfshihu/access";
import { calendarHref, eventAnchor } from "@/lib/event-address";
import { dateParts, formatDate, formatNumber, formatTime, type DateParts } from "@/lib/format";
import { publicEvents, type PublicEvent } from "@/lib/public-site";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return sitePageMetadata({
    path: "/ngjarjet",
    title: "Ngjarjet — Platforma e Anëtarësimit",
    description:
      "Ngjarjet publike të ardhshme në nivel kombëtar dhe si regjistrohesh në to. Të dhëna fiktive për testim.",
  });
}

/**
 * Where the events lead the person reading, with the words for registering and for opening the list. `href`
 * is the list; `eventHref` is the link of one event.
 */
type EventsAction = { href: string; register: string; open: string; eventHref: (id: string) => string };

/**
 * Registration happens in the portal, and any account may register for a public event. The link of each
 * event opens that event's row in the portal's Ngjarjet, where its "Regjistrohu" is; a visitor signs in
 * first and comes back to that row. Staff never registers and never gets a portal link: its accounts go to
 * the console's events module when one of their roles opens it, and to the console's front page when none
 * does.
 */
function eventsAction(session: PublicSession | null, reader: Reader): EventsAction {
  if (session?.admin) {
    const console = session.adminModules.includes("events")
      ? {
          href: "/admin#events",
          register: "Hap ngjarjet në administratë",
          open: "Hap ngjarjet në administratë",
        }
      : { href: "/admin", register: "Hap administratën", open: "Hap administratën" };
    return { ...console, eventHref: () => console.href };
  }
  const list = session ? "/portal#events" : signInPath("/portal#events");
  const eventHref = (id: string) => portalEventHref(reader, id) ?? list;
  return session
    ? { href: list, eventHref, register: "Regjistrohu në portal", open: "Hap ngjarjet në portal" }
    : { href: list, eventHref, register: "Hyr për t’u regjistruar", open: "Hyr në portal" };
}

/** The upcoming events, or null when they could not be read; the page then says so instead of failing. */
async function readEvents() {
  try {
    return await publicEvents();
  } catch {
    return null;
  }
}

type Day = Pick<DateParts, "year" | "month" | "day">;
const sameDay = (a: Day, b: Day) => a.year === b.year && a.month === b.month && a.day === b.day;

/** Today and tomorrow on the calendar of Kosovo, so an event can say that it is close. */
function nearDays() {
  const today = dateParts(Date.now());
  if (!today) return null;
  const next = new Date(Date.UTC(today.year, today.month - 1, today.day + 1));
  const tomorrow = { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
  return { today, tomorrow };
}

type DatedEvent = { event: PublicEvent; parts: DateParts };
type Month = { key: string; year: number; month: number; title: string; events: DatedEvent[] };

/** The events by calendar month, in the order they come. */
function byMonth(events: readonly PublicEvent[]): Month[] {
  const months = new Map<string, Month>();
  for (const event of events) {
    const parts = dateParts(event.event_date);
    if (!parts) continue;
    const key = `${parts.year}-${parts.month}`;
    const month = months.get(key) ?? {
      key,
      year: parts.year,
      month: parts.month,
      title: `${parts.monthName} ${parts.year}`,
      events: [],
    };
    month.events.push({ event, parts });
    months.set(key, month);
  }
  return [...months.values()];
}

/** The days of a month in weeks from Monday; null fills the days that belong to the months around it. */
function monthWeeks(year: number, month: number) {
  const cells: Array<number | null> = [];
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  for (let blank = (firstWeekday + 6) % 7; blank > 0; blank--) cells.push(null);
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  for (let day = 1; day <= length; day++) cells.push(day);
  while (cells.length % 7) cells.push(null);
  const weeks: Array<Array<number | null>> = [];
  for (let start = 0; start < cells.length; start += 7) weeks.push(cells.slice(start, start + 7));
  return weeks;
}

const WEEKDAYS = [
  { short: "Hën", name: "e hënë" },
  { short: "Mar", name: "e martë" },
  { short: "Mër", name: "e mërkurë" },
  { short: "Enj", name: "e enjte" },
  { short: "Pre", name: "e premte" },
  { short: "Sht", name: "e shtunë" },
  { short: "Die", name: "e diel" },
];

/** The month view beside the list shows the first months that have events; the list holds them all. */
const MONTHS_IN_VIEW = 3;

/** How registration works, in the order a person meets it. The facts follow the portal's Events. */
const HOW_IT_WORKS = [
  {
    title: "Hyr me llogarinë tënde",
    text: "Për takimet publike mjafton llogaria; anëtarësia nuk kërkohet. Llogaria vetë nuk të bën anëtar.",
  },
  {
    title: "Regjistrohu te Ngjarjet",
    text: "Lidhja e takimit këtu e hap atë takim në portal, te Ngjarjet; aty shtyp “Regjistrohu”. Konfirmimi shfaqet menjëherë. Ekipi që e organizon takimin sheh vetëm sa veta janë regjistruar dhe sa presin; regjistrimi yt shënohet në regjistrin e auditimit.",
  },
  {
    title: "Ruaje në kalendar",
    text: "“Shto në kalendar” e ruan takimin në kalendarin e telefonit ose të kompjuterit. Pasi regjistrohesh, skedari që merr në portal ka edhe një kujtesë një ditë para takimit. Skedari nuk përditësohet vetë; ndryshimet i gjen këtu dhe në portal.",
  },
  {
    title: "Vendet e lira dhe lista e pritjes",
    text: "Portali tregon sa vende kanë mbetur para se të regjistrohesh. Kur janë plotësuar, butoni të fut në listën e pritjes; nëse lirohet një vend, regjistrimi yt konfirmohet vetë.",
  },
  {
    title: "Njoftimet",
    text: "Kur konfirmohesh nga lista e pritjes ose kur takimi anulohet, njoftimi të vjen në portal dhe të çon drejt te takimi.",
  },
  {
    title: "Anulimi",
    text: "Nëse nuk vjen dot, anuloje regjistrimin në portal. Vendi yt i kalon personit të radhës në listën e pritjes.",
  },
];

export default async function EventsPage() {
  const [session, next, events] = await Promise.all([
    getPublicSession("/ngjarjet"),
    getAccountNextStep(),
    readEvents(),
  ]);
  const action = eventsAction(session, readerOf(session, next));
  const months = byMonth(events ?? []);
  const near = nearDays();
  const inView = months.slice(0, MONTHS_IN_VIEW);

  return (
    <PublicFrame session={session} current="/ngjarjet">
      <PageHero
        kicker="NGJARJET PUBLIKE"
        title="Ngjarjet e ardhshme."
        lead="Takimet publike në nivel kombëtar, sipas datës. Regjistrimi bëhet në portal: për takimet publike mjafton llogaria, anëtarësia nuk kërkohet."
      >
        {months.length ? (
          <>
            <a className="button" href="#kalendari">
              Shiko kalendarin <span aria-hidden="true">↓</span>
            </a>
            <Link className="text-link" href={action.href}>
              {action.register} <span aria-hidden="true">→</span>
            </Link>
          </>
        ) : (
          <>
            <Link className="button" href={action.href}>
              {action.open} <span aria-hidden="true">→</span>
            </Link>
            <Link className="text-link" href="/njoftime">
              Lexo njoftimet
            </Link>
          </>
        )}
      </PageHero>

      <section id="kalendari" className="vs-section" aria-labelledby="kalendari-title">
        <div className="vs-inner">
          <SectionHead id="kalendari-title" kicker="KALENDARI" title="Takimet publike, sipas datës.">
            Takimet publike të nivelit kombëtar që nuk kanë kaluar ende. Te secili gjen datën, orën, vendin
            dhe vendet gjithsej, dhe mund ta shtosh në kalendarin tënd.
          </SectionHead>

          {months.length ? (
            <div className="vs-ngjarjet-layout">
              <div className="vs-ngjarjet-agenda">
                <p className="vs-ngjarjet-tools">
                  <a className="text-link" href={calendarHref()}>
                    Shto të gjitha në kalendarin tënd <span aria-hidden="true">↓</span>
                  </a>
                  <span className="vs-ngjarjet-hint">
                    Skedar .ics që e hap kalendari i telefonit ose i kompjuterit.
                  </span>
                </p>

                {months.map((month) => (
                  <div className="vs-ngjarjet-month" key={month.key}>
                    <h3 id={`muaji-${month.key}`}>{month.title}</h3>
                    <ul className="vs-ngjarjet-list" aria-labelledby={`muaji-${month.key}`}>
                      {month.events.map(({ event, parts }) => {
                        const anchor = eventAnchor(event.id);
                        const moment = new Date(event.event_date).toISOString();
                        const soon = !near
                          ? null
                          : sameDay(parts, near.today)
                            ? "Sot"
                            : sameDay(parts, near.tomorrow)
                              ? "Nesër"
                              : null;
                        const description = event.description.trim();
                        return (
                          <li key={event.id} id={anchor} className="vs-ngjarjet-event">
                            <article aria-labelledby={`${anchor}-title`}>
                              <time className="vs-date" dateTime={moment} aria-hidden="true">
                                <strong>{parts.day}</strong>
                                <span>{parts.monthShort}</span>
                                <small>{parts.year}</small>
                              </time>
                              <div className="vs-ngjarjet-head">
                                {soon && <span className="vs-chip vs-chip-red">{soon}</span>}
                                <h4 id={`${anchor}-title`}>{event.title}</h4>
                              </div>
                              <dl className="vs-ngjarjet-facts">
                                <div>
                                  <dt>Kur</dt>
                                  <dd>
                                    <time dateTime={moment}>
                                      {formatDate(event.event_date, "weekday")}, ora{" "}
                                      {formatTime(event.event_date)}
                                    </time>
                                  </dd>
                                </div>
                                <div>
                                  <dt>Ku</dt>
                                  <dd>{event.location.trim() || "Vendi njoftohet më vonë"}</dd>
                                </div>
                                <div>
                                  <dt>Kapaciteti</dt>
                                  <dd>{formatNumber(event.capacity)} vende</dd>
                                </div>
                              </dl>
                              <p className="vs-pre-line vs-ngjarjet-text">
                                {description || "Organizatori nuk ka shtuar ende përshkrim."}
                              </p>
                              <div className="vs-actions vs-ngjarjet-actions">
                                <Link className="button" href={action.eventHref(event.id)}>
                                  {action.register}
                                  <span className="sr-only">: {event.title}</span>
                                </Link>
                                <a className="text-link" href={calendarHref(event.id)}>
                                  Shto në kalendar
                                  <span className="sr-only">: {event.title}</span>
                                </a>
                              </div>
                            </article>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}

                <div className="vs-note vs-ngjarjet-note">
                  <strong>Takimet e Qendrës tënde janë në portal.</strong>
                  <p>
                    Anëtarët shohin në portal edhe takimet e Qendrës dhe të Pikës së tyre, si dhe ato vetëm
                    për anëtarë. Këtu janë vetëm takimet publike të nivelit kombëtar.
                  </p>
                  <p>Takimet në këtë faqe janë shembuj me të dhëna fiktive, jo ftesa të vërteta.</p>
                </div>
              </div>

              <aside className="vs-ngjarjet-aside" aria-labelledby="pamja-e-muajit">
                <h3 id="pamja-e-muajit">Pamja e muajit</h3>
                <p>Ditët me takim janë me të kuqe. Zgjidh një ditë për të shkuar te takimi.</p>
                {inView.map((month) => {
                  const days = new Map<number, DatedEvent[]>();
                  for (const item of month.events)
                    days.set(item.parts.day, [...(days.get(item.parts.day) ?? []), item]);
                  return (
                    <table className="vs-ngjarjet-cal" key={month.key}>
                      <caption>{month.title}</caption>
                      <thead>
                        <tr>
                          {WEEKDAYS.map((weekday) => (
                            <th scope="col" key={weekday.short}>
                              <abbr title={weekday.name}>{weekday.short}</abbr>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {monthWeeks(month.year, month.month).map((week) => (
                          <tr key={week.find((day) => day !== null)}>
                            {week.map((day, column) => {
                              const key = WEEKDAYS[column].short;
                              if (day === null) return <td key={key} />;
                              const today =
                                near && sameDay({ year: month.year, month: month.month, day }, near.today)
                                  ? "date"
                                  : undefined;
                              const onDay = days.get(day);
                              return (
                                <td key={key}>
                                  {onDay ? (
                                    <a href={`#${eventAnchor(onDay[0].event.id)}`} aria-current={today}>
                                      {day}
                                      <span className="sr-only">
                                        {` ${onDay[0].parts.monthName}: `}
                                        {onDay.map((item) => item.event.title).join("; ")}
                                      </span>
                                    </a>
                                  ) : (
                                    <span aria-current={today}>{day}</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })}
                {months.length > inView.length && <p>Muajt pasardhës janë te lista.</p>}
              </aside>
            </div>
          ) : events ? (
            <div className="vs-empty">
              <h3>Nuk ka takime publike të ardhshme.</h3>
              <p>
                Kur publikohet një takim publik i nivelit kombëtar, ai shfaqet këtu me datën, orën dhe vendin.
                Anëtarët i gjejnë takimet e Qendrës së tyre në portal.
              </p>
              <div className="vs-actions">
                <Link className="button" href={action.href}>
                  {action.open} <span aria-hidden="true">→</span>
                </Link>
                <Link className="text-link" href="/njoftime">
                  Lexo njoftimet
                </Link>
              </div>
            </div>
          ) : (
            <div className="vs-empty">
              <h3>Takimet nuk u lexuan tani.</h3>
              <p>
                Pjesa tjetër e faqes funksionon. Rifreskoje faqen pas pak; takimet i gjen edhe në portal, te
                Ngjarjet.
              </p>
              <div className="vs-actions">
                <a className="button button-outline" href="/ngjarjet">
                  Rifresko faqen
                </a>
                <Link className="text-link" href={action.href}>
                  {action.open}
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      <section id="regjistrimi" className="vs-section vs-band-paper" aria-labelledby="regjistrimi-title">
        <div className="vs-inner">
          <SectionHead id="regjistrimi-title" kicker="REGJISTRIMI" title="Si regjistrohesh në një takim.">
            Regjistrimi bëhet në portal, te Ngjarjet, dhe aty e ndjek deri në ditën e takimit. Pamja Kalendari
            atje i tregon sipas muajit takimet që sheh llogaria jote.
          </SectionHead>
          {session?.admin && (
            <div className="vs-note vs-ngjarjet-staff">
              <strong>Je kyçur me llogari administrative.</strong>
              <p>
                Llogaritë administrative nuk regjistrohen në takime. Takimet i përgatit dhe i publikon
                koordinatori, te Ngjarjet në administratë.
              </p>
            </div>
          )}
          <ul className="vs-grid vs-ngjarjet-steps">
            {HOW_IT_WORKS.map((item) => (
              <li key={item.title}>
                <div className="vs-card">
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <JoinBand session={session} next={next} />
    </PublicFrame>
  );
}
