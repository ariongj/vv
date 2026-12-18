// The meetings, as the portal's events module shows them: the coming ones by day,
// the month as a calendar, and the member's own registrations with the meetings
// their organiser cancelled and those already held. A meeting opens on its own
// screen, where the member registers or gives up the place. The address
// /events?view=calendar opens on the month.

import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { AccessibilityInfo, View } from "react-native";

import { groupByDay, kosovoOffsetMinutes, monthKeyHeading } from "@/app/portal/calendar-model";
import { type CancelledEvent, type MemberEvent, UNDER_WAY_MS } from "@/app/portal/portal-data";

import { MonthCalendar } from "~/components/events-month";
import {
  CalendarButton,
  CancelledRow,
  DayGroup,
  EventRow,
  MonthHeading,
  PastRow,
  SearchBox,
} from "~/components/events-parts";
import { shareEventsCalendar } from "~/lib/events-calendar";
import { matchesQuery, PRIVACY_NOTE, PROMOTED_MESSAGE } from "~/lib/events-model";
import { usePortal } from "~/lib/portal";
import { Empty, Failed, Loading, Notice, Screen, Segmented, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { space } from "~/ui/theme";

type Shown = "upcoming" | "calendar" | "mine";
const VIEWS: readonly { value: Shown; label: string }[] = [
  { value: "upcoming", label: "Në vijim" },
  { value: "calendar", label: "Kalendari" },
  { value: "mine", label: "Të miat" },
];

export default function Events() {
  const { data, loading, error, refresh, refreshing, now } = usePortal();
  const params = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<Shown>(params.view === "calendar" ? "calendar" : "upcoming");
  const [asked, setAsked] = useState(params.view);
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState("");
  const [selectedDay, setSelectedDay] = useState("");
  // The registrations as last shown, to notice a place on the waiting list that turned into a place at the meeting.
  const [shownRsvps, setShownRsvps] = useState(data.rsvps);
  const [promoted, setPromoted] = useState<string[]>([]);

  // The month asked for by an address while the meetings are open.
  if (params.view !== asked) {
    setAsked(params.view);
    if (params.view === "calendar") {
      setView("calendar");
      setSelectedDay("");
    }
  }
  // The request is spent once shown, so a later address asking for the month is noticed again.
  useEffect(() => {
    if (params.view) router.setParams({ view: undefined });
  }, [params.view]);

  // A place freed while the screen is open is said at the top; the member's own changes never cause one.
  if (data.rsvps !== shownRsvps) {
    const before = new Map(shownRsvps.map((item) => [item.event_id, item.status]));
    const freed = data.rsvps
      .filter((item) => item.status === "going" && before.get(item.event_id) === "waitlist")
      .map((item) => item.event_id);
    setShownRsvps(data.rsvps);
    if (freed.length) setPromoted(freed);
  }

  if (loading) return <Loading label="Po ngarkohen ngjarjet…" />;
  if (error && !data.events.length && !data.cancelledEvents.length && !data.pastEvents.length)
    return <Failed message={error.message} onRetry={() => void refresh()} />;

  const statusOf = (id: string) => data.rsvps.find((item) => item.event_id === id)?.status ?? "";
  const isMine = (id: string) => ["going", "waitlist"].includes(statusOf(id));
  // A meeting is listed while it is coming or under way; a list read a while ago drops what has ended since.
  const items = data.events.filter((item) => item.event_date + UNDER_WAY_MS > now);
  const mine = items.filter((item) => isMine(item.id));
  const cancelled = new Map<string, CancelledEvent>(
    data.cancelledEvents
      .filter((item) => !items.some((event) => event.id === item.id))
      .map((item) => [item.id, item]),
  );
  const matches = (item: MemberEvent) => matchesQuery(item, query);
  const visible = (view === "mine" ? [...mine, ...cancelled.values()] : items).filter(matches);
  const past =
    view === "mine" ? [...data.pastEvents].sort((a, b) => b.event_date - a.event_date).filter(matches) : [];
  // The meetings ahead with a place held, for one calendar file with all of them.
  const ahead = mine.filter((item) => statusOf(item.id) === "going" && item.event_date > now);
  const searching = Boolean(query.trim());
  // Times are written in Kosovo time; a phone set to another zone is told so.
  const otherZone = [now, ...items.map((item) => item.event_date)].some(
    (at) => -new Date(at).getTimezoneOffset() !== kosovoOffsetMinutes(at),
  );
  const promotedTitles = promoted
    .map((id) => data.events.find((item) => item.id === id)?.title)
    .filter((title): title is string => Boolean(title));

  function show(next: Shown) {
    setView(next);
    setSelectedDay("");
  }

  function showMonth(key: string) {
    setMonth(key);
    setSelectedDay("");
    AccessibilityInfo.announceForAccessibility(monthKeyHeading(key));
  }

  const row = (event: MemberEvent) => {
    const gone = cancelled.get(event.id);
    if (gone) return <CancelledRow key={event.id} event={gone} />;
    return <EventRow key={event.id} event={event} status={statusOf(event.id)} now={now} />;
  };

  if (!items.length && !cancelled.size && !data.pastEvents.length)
    return (
      <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
        <QaBanner />
        {error ? <Notice tone="warning" title="Të dhënat nuk u rifreskuan" body={error.message} /> : null}
        <Empty
          art="takimi"
          title="Nuk ka asnjë ngjarje të ardhshme për ty."
          body="Kur Qendra jote publikon një takim, e gjen këtu dhe në kalendar."
          action={{ label: "Kthehu te përmbledhja", onPress: () => router.navigate("/") }}
        />
      </Screen>
    );

  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()} keyboard>
      <QaBanner />
      {error ? <Notice tone="warning" title="Të dhënat nuk u rifreskuan" body={error.message} /> : null}
      {promoted.length ? (
        <Notice
          tone="success"
          title={PROMOTED_MESSAGE}
          body={promotedTitles.length ? promotedTitles.map((title) => `«${title}»`).join(", ") : undefined}
          action={{ label: "E kuptova", onPress: () => setPromoted([]) }}
        />
      ) : null}

      <Segmented label="Shfaq ngjarjet" options={VIEWS} value={view} onChange={show} />

      {view !== "calendar" ? <SearchBox value={query} onChange={setQuery} /> : null}
      {otherZone ? (
        <T variant="small" ink="muted">
          Oraret janë sipas orës së Kosovës.
        </T>
      ) : null}

      {view === "upcoming" && cancelled.size && !searching ? (
        <Notice
          tone="warning"
          icon="ban"
          title={
            cancelled.size === 1
              ? `U anulua «${[...cancelled.values()][0].title}»`
              : "U anuluan takime ku ishe regjistruar"
          }
          body="E gjen te «Të miat», me arsyen e organizatorit."
          action={{ label: "Shiko te «Të miat»", onPress: () => show("mine") }}
        />
      ) : null}

      {view === "mine" && ahead.length > 1 ? (
        <CalendarButton
          label="Shto të gjitha në kalendar"
          hint="Një skedar kalendari me çdo takim ku ke vend"
          run={() => shareEventsCalendar(ahead.map((item) => item.id))}
        />
      ) : null}

      {view === "calendar" ? (
        <MonthCalendar
          items={items}
          statusOf={statusOf}
          now={now}
          month={month}
          onMonth={showMonth}
          selectedDay={selectedDay}
          onSelectDay={setSelectedDay}
        />
      ) : visible.length ? (
        groupByDay(visible, now).map((group) => (
          <View key={group.monthKey} style={{ gap: space.md }}>
            <MonthHeading>{group.heading}</MonthHeading>
            {group.days.map((day) => (
              <DayGroup key={day.dayKey} heading={day.heading}>
                {day.items.map(row)}
              </DayGroup>
            ))}
          </View>
        ))
      ) : (
        <Empty
          art={searching ? "ideja" : view === "mine" ? "mbremja" : "takimi"}
          title={
            searching
              ? "Asnjë ngjarje nuk përputhet me kërkimin."
              : view === "mine"
                ? "Nuk je regjistruar ende në asnjë ngjarje të ardhshme."
                : "Nuk ka asnjë ngjarje të ardhshme për ty."
          }
          body={searching ? "Provo një fjalë tjetër nga titulli, vendi ose organizatori." : undefined}
          action={
            searching
              ? { label: "Pastro kërkimin", onPress: () => setQuery("") }
              : view === "mine"
                ? { label: "Shiko ngjarjet e ardhshme", onPress: () => show("upcoming") }
                : { label: "Kthehu te përmbledhja", onPress: () => router.navigate("/") }
          }
        />
      )}

      {past.length ? (
        <View style={{ gap: space.md }}>
          <MonthHeading>Të kaluarat</MonthHeading>
          {past.map((event) => (
            <PastRow key={event.id} event={event} />
          ))}
        </View>
      ) : null}

      <Notice icon="lock" title="Regjistrimi yt nuk shfaqet publikisht." body={PRIVACY_NOTE} />
    </Screen>
  );
}
