// One meeting: its picture, title, day and time, place, organiser, who may come and
// how many places are left, the member's own registration and the way to change it,
// and the way into the phone's calendar. Registration closes when the meeting starts.
// A meeting the organiser cancelled shows their reason; one already held shows what
// it was. An id the member's data does not hold says the meeting was not found.

import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { type ReactNode, useRef, useState } from "react";
import { View } from "react-native";

import {
  type CancelledEvent,
  eventAudience,
  type MemberEvent,
  placesLeft,
  rsvpState,
  UNDER_WAY_MS,
} from "@/app/portal/portal-data";
import { formatNumber } from "@/lib/format";

import { placeOf } from "~/components/EventCard";
import { CalendarButton, FactLine, PlacesBar } from "~/components/events-parts";
import { shareEventCalendar } from "~/lib/events-calendar";
import {
  CANCELLED_CALENDAR_HINT,
  cancelQuestion,
  FEW_PLACES,
  findEvent,
  NO_DESCRIPTION,
  organizerOf,
  type Outcome,
  PRIVACY_NOTE,
  PROMOTED_MESSAGE,
  refusedOutcome,
  registerLabel,
  savedOutcome,
  WAITLIST_HINT,
} from "~/lib/events-model";
import { usePortal } from "~/lib/portal";
import { eventWhen } from "~/lib/words";
import { Art, eventArt } from "~/ui/Art";
import { Badge, Button, Card, Empty, Failed, Loading, Notice, Screen, Section, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { space } from "~/ui/theme";
import { ask } from "~/ui/ask";

const backToList = () => router.navigate("/events");

export default function EventScreen() {
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(rawId) ? (rawId[0] ?? "") : (rawId ?? "");
  const { data, loading, error, refresh, refreshing } = usePortal();
  const found = findEvent(data, id);

  if (loading && !found) return <Loading label="Po ngarkohet ngjarja…" />;
  if (!found) {
    if (error) return <Failed message={error.message} onRetry={() => void refresh()} />;
    return (
      <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
        <Empty
          art="takimi"
          title="Ngjarja nuk u gjet"
          body="Kjo ngjarje nuk është më në listën tënde. Mund të ketë kaluar ose të jetë anuluar më herët."
          action={{ label: "Shiko ngjarjet", onPress: backToList }}
        />
      </Screen>
    );
  }

  return (
    <Screen padded={false} refreshing={refreshing} onRefresh={() => void refresh()}>
      <View style={{ opacity: found.kind === "open" ? 1 : 0.6 }}>
        <Art name={eventArt(found.event.title)} aspectRatio={16 / 9} rounded={0} />
      </View>
      <View style={{ padding: space.lg, gap: space.lg }}>
        <QaBanner />
        {error ? <Notice tone="warning" title="Të dhënat nuk u rifreskuan" body={error.message} /> : null}
        {found.kind === "open" ? (
          <OpenEvent event={found.event} />
        ) : found.kind === "cancelled" ? (
          <CancelledEventView event={found.event} />
        ) : (
          <PastEventView event={found.event} />
        )}
      </View>
    </Screen>
  );
}

/** The title with the badges above it. */
function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      {children ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{children}</View> : null}
      <T variant="title" selectable>
        {title}
      </T>
    </View>
  );
}

/** When, where, who organises it and who may come; places only while they can still be taken. */
function Facts({ event, places }: { event: MemberEvent; places: boolean }) {
  const organizer = organizerOf(event);
  const left = placesLeft(event);
  return (
    <Card style={{ gap: space.md }}>
      <FactLine icon="calendar" label="Kur" value={eventWhen(event)} />
      <FactLine icon="pin" label="Ku" value={placeOf(event)} />
      {organizer ? <FactLine icon="structure" label="Organizon" value={organizer} /> : null}
      <FactLine icon="users" label="Kush mund të vijë" value={eventAudience(event)} />
      {places && event.capacity ? (
        <>
          <FactLine
            icon="clipboard"
            label="Vende"
            value={
              left === null
                ? `${formatNumber(event.capacity)} gjithsej`
                : `${formatNumber(left)} të lira nga ${formatNumber(event.capacity)}`
            }
          />
          <PlacesBar event={event} />
        </>
      ) : null}
    </Card>
  );
}

function Description({ text }: { text?: string | null }) {
  const description = text?.trim();
  return (
    <Section title="Rreth takimit">
      <T ink={description ? "ink" : "muted"} selectable>
        {description || NO_DESCRIPTION}
      </T>
    </Section>
  );
}

/** Asks before a registration or a place on the waiting list is given up; a browser has no native dialog. */
function confirmCancel(waiting: boolean, onConfirm: () => void) {
  const question = cancelQuestion(waiting);
  ask(
    question.title,
    question.body,
    { cancel: question.keep, confirm: question.confirm, destructive: true },
    onConfirm,
  );
}

function OpenEvent({ event }: { event: MemberEvent }) {
  const { data, act, now } = usePortal();
  const status = data.rsvps.find((item) => item.event_id === event.id)?.status ?? "";
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [shownStatus, setShownStatus] = useState(status);
  const [promoted, setPromoted] = useState(false);
  const sending = useRef(false);

  // A place freed while the screen is open; the member's own changes never turn a wait into a place.
  if (status !== shownStatus) {
    setPromoted(shownStatus === "waitlist" && status === "going");
    setShownStatus(status);
  }

  const going = status === "going";
  const waiting = status === "waitlist";
  // Registration closes at the start; for four hours after it the meeting is under way and stays listed.
  const closed = event.event_date <= now;
  const underWay = closed && now < event.event_date + UNDER_WAY_MS;
  const state = rsvpState(status);
  const left = placesLeft(event);
  const full = left === 0;
  const few = !going && !closed && left !== null && left <= FEW_PLACES;

  async function change(next: "going" | "cancelled") {
    if (sending.current) return;
    sending.current = true;
    const before = status;
    setBusy(true);
    setOutcome(null);
    setPromoted(false);
    try {
      const answer = await act<{ status?: unknown }>({ action: "rsvp", eventId: event.id, status: next });
      const saved = typeof answer.status === "string" ? answer.status : next;
      setOutcome(savedOutcome(saved, before));
      void Haptics.notificationAsync(
        saved === "waitlist"
          ? Haptics.NotificationFeedbackType.Warning
          : Haptics.NotificationFeedbackType.Success,
      ).catch(() => undefined);
    } catch (caught) {
      setOutcome(refusedOutcome(caught, next));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <Heading title={event.title}>
        {underWay ? <Badge label="Po zhvillohet" tone="accent" icon="activity" /> : null}
        {state ? (
          <Badge label={state.label} tone={state.tone} icon={state.tone === "success" ? "check" : "clock"} />
        ) : null}
        {few ? (
          <Badge
            label={full ? "Vendet janë plotësuar" : "Kanë mbetur pak vende"}
            tone={full ? "warning" : "neutral"}
          />
        ) : null}
        {closed && !underWay ? <Badge label="Regjistrimet janë mbyllur" /> : null}
      </Heading>

      {promoted ? <Notice tone="success" title={PROMOTED_MESSAGE} /> : null}

      <Facts event={event} places={!closed} />

      <Card style={{ gap: space.md }}>
        <T variant="heading" accessibilityRole="header">
          Regjistrimi yt
        </T>
        {closed ? (
          <>
            {state ? <Badge label={state.label} tone={state.tone} /> : null}
            <T variant="small" ink="muted">
              {underWay
                ? "Takimi ka filluar, prandaj regjistrimi është mbyllur. Vendi dhe ora mbeten këtu për këdo që vonohet."
                : "Regjistrimet janë mbyllur."}
            </T>
          </>
        ) : (
          <>
            <T variant="small" ink="muted">
              {going
                ? "Ke një vend në këtë takim. Nëse nuk mund të vish, anuloje që vendi t'i kalojë personit të radhës."
                : waiting
                  ? WAITLIST_HINT
                  : full
                    ? `Vendet janë plotësuar. ${WAITLIST_HINT}`
                    : "Nuk je regjistruar ende. Regjistrimi mbyllet kur fillon takimi."}
            </T>
            {going || waiting ? (
              <Button
                kind="danger"
                icon="minusCircle"
                label={waiting ? "Hiq nga lista e pritjes" : "Anulo regjistrimin"}
                busy={busy}
                onPress={() => confirmCancel(waiting, () => void change("cancelled"))}
              />
            ) : (
              <Button
                icon={full ? "clock" : "check"}
                label={registerLabel(full, status)}
                busy={busy}
                onPress={() => void change("going")}
              />
            )}
          </>
        )}
        {outcome ? <Notice tone={outcome.tone} title={outcome.title} body={outcome.body} /> : null}
        {(going || waiting) && !closed ? (
          <CalendarButton
            label="Shto në kalendar"
            hint="Me një kujtesë një ditë më parë"
            run={() => shareEventCalendar(event.id)}
          />
        ) : null}
      </Card>

      <Description text={event.description} />

      <Notice icon="lock" title="Regjistrimi yt nuk shfaqet publikisht." body={PRIVACY_NOTE} />
    </>
  );
}

function CancelledEventView({ event }: { event: CancelledEvent }) {
  const reason = event.cancel_reason?.trim();
  return (
    <>
      <Heading title={event.title}>
        <Badge label="U anulua" tone="warning" icon="ban" />
      </Heading>
      <Notice
        tone="warning"
        icon="ban"
        title="Organizatori e anuloi këtë takim."
        body={reason ? `Arsyeja e organizatorit: ${reason}` : undefined}
      />
      <Facts event={event} places={false} />
      <View style={{ gap: space.sm }}>
        <CalendarButton label="Shëno anulimin në kalendar" run={() => shareEventCalendar(event.id, true)} />
        <T variant="small" ink="muted">
          {CANCELLED_CALENDAR_HINT}
        </T>
      </View>
      <Button kind="secondary" icon="calendar" label="Shiko takimet e tjera" onPress={backToList} />
      {event.description?.trim() ? <Description text={event.description} /> : null}
    </>
  );
}

function PastEventView({ event }: { event: MemberEvent }) {
  return (
    <>
      <Heading title={event.title}>
        <Badge label="Ishe regjistruar" />
      </Heading>
      <Notice icon="clock" title="Ky takim ka kaluar." />
      <Facts event={event} places={false} />
      <Description text={event.description} />
      <Button kind="secondary" icon="calendar" label="Shiko takimet e ardhshme" onPress={backToList} />
    </>
  );
}
