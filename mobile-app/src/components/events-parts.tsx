// The pieces of the meetings screens: a meeting as a row of the list, a cancelled
// one with the organiser's reason, one the member was registered for that has taken
// place, the days the list is grouped by, the search, how full a meeting is, a fact
// with its icon, and the way into the phone's calendar. Each row opens the meeting.

import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { type ReactNode, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";

import {
  type CancelledEvent,
  type MemberEvent,
  placesLeft,
  plural,
  rsvpState,
  UNDER_WAY_MS,
} from "@/app/portal/portal-data";
import { formatDate, formatNumber, formatTime } from "@/lib/format";

import { placeOf } from "~/components/EventCard";
import { calendarProblem, canShareCalendar } from "~/lib/events-calendar";
import { FEW_PLACES, organizerOf } from "~/lib/events-model";
import { eventWhen } from "~/lib/words";
import { Art, eventArt } from "~/ui/Art";
import { Icon, type IconName } from "~/ui/Icon";
import { Badge, Bar, Button, Card, Notice, T } from "~/ui/kit";
import { radius, space, type as typeScale, useTheme } from "~/ui/theme";

const openEvent = (id: string) => router.push({ pathname: "/event/[id]", params: { id } });

/** The place, and who organises the meeting when the console names a unit for it. */
export const placeLine = (event: MemberEvent) => {
  const organizer = organizerOf(event);
  return `${placeOf(event)}${organizer ? ` · Organizon ${organizer}` : ""}`;
};

/** The small picture of a meeting with its starting time under it; grey for a meeting cancelled or over. */
function Thumb({ event, muted = false }: { event: MemberEvent; muted?: boolean }) {
  return (
    <View style={{ width: 64, gap: 6, alignItems: "center" }}>
      <View style={{ width: 64, opacity: muted ? 0.5 : 1 }}>
        <Art name={eventArt(event.title)} aspectRatio={1} rounded={radius.lg} />
      </View>
      <T variant="smallStrong" ink={muted ? "muted" : "ink"}>
        {formatTime(event.event_date)}
      </T>
    </View>
  );
}

function RowFrame({
  event,
  muted,
  label,
  children,
}: {
  event: MemberEvent;
  muted?: boolean;
  label: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Card
      padded={false}
      onPress={() => openEvent(event.id)}
      accessibilityLabel={label}
      accessibilityHint="Hap ngjarjen"
    >
      <View style={{ flexDirection: "row", gap: space.md, padding: space.md, alignItems: "flex-start" }}>
        <Thumb event={event} muted={muted} />
        <View style={{ flex: 1, gap: 6 }}>{children}</View>
        <View style={{ alignSelf: "center" }}>
          <Icon name="chevron" size={18} color={colors.muted} />
        </View>
      </View>
    </Card>
  );
}

/** One coming meeting of the list: its state in badges, the title, and the place with its organiser. */
export function EventRow({ event, status, now }: { event: MemberEvent; status: string; now: number }) {
  const closed = event.event_date <= now;
  const underWay = closed && now < event.event_date + UNDER_WAY_MS;
  const state = rsvpState(status);
  const left = placesLeft(event);
  const full = left === 0;
  const few = status !== "going" && !closed && left !== null && left <= FEW_PLACES;
  const fewLabel = full ? "Vendet janë plotësuar" : "Kanë mbetur pak vende";
  const timing = underWay ? "Po zhvillohet" : closed ? "Regjistrimet janë mbyllur" : "";
  const label = [event.title, eventWhen(event), placeLine(event), state?.label, few ? fewLabel : "", timing]
    .filter(Boolean)
    .join(". ");
  return (
    <RowFrame event={event} label={label}>
      {state || few || timing ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {underWay ? <Badge label="Po zhvillohet" tone="accent" icon="activity" /> : null}
          {state ? (
            <Badge
              label={state.label}
              tone={state.tone}
              icon={state.tone === "success" ? "check" : "clock"}
            />
          ) : null}
          {few ? <Badge label={fewLabel} tone={full ? "warning" : "neutral"} /> : null}
          {closed && !underWay ? <Badge label="Regjistrimet janë mbyllur" /> : null}
        </View>
      ) : null}
      <T variant="bodyStrong" lines={3}>
        {event.title}
      </T>
      <T variant="small" ink="muted" lines={4}>
        {placeLine(event)}
      </T>
    </RowFrame>
  );
}

/** A meeting the member was registered or waiting for that its organiser cancelled, with their reason. */
export function CancelledRow({ event }: { event: CancelledEvent }) {
  const reason = event.cancel_reason?.trim();
  const label = [
    `U anulua: ${event.title}`,
    eventWhen(event),
    placeLine(event),
    reason ? `Arsyeja e organizatorit: ${reason}` : "",
  ]
    .filter(Boolean)
    .join(". ");
  return (
    <RowFrame event={event} muted label={label}>
      <Badge label="U anulua" tone="warning" icon="ban" />
      <T variant="bodyStrong" lines={3}>
        {event.title}
      </T>
      <T variant="small" ink="muted" lines={4}>
        {placeLine(event)}
      </T>
      {reason ? (
        <T variant="small" lines={4}>
          Arsyeja e organizatorit: {reason}
        </T>
      ) : null}
    </RowFrame>
  );
}

/** A meeting that has taken place and the member was registered for; attendance is not recorded. */
export function PastRow({ event }: { event: MemberEvent }) {
  const meta = `${formatDate(event.event_date, "weekday")} · ${placeOf(event)}`;
  return (
    <RowFrame event={event} muted label={`${event.title}. Ishe regjistruar. ${meta}`}>
      <Badge label="Ishe regjistruar" />
      <T variant="bodyStrong" lines={3}>
        {event.title}
      </T>
      <T variant="small" ink="muted" lines={2}>
        {meta}
      </T>
    </RowFrame>
  );
}

/** The heading of a month in the list. */
export function MonthHeading({ children }: { children: string }) {
  return (
    <T variant="heading" accessibilityRole="header">
      {children}
    </T>
  );
}

/** A day of the list, "Sot · e shtunë, 19 dhjetor", with its meetings under it. */
export function DayGroup({ heading, children }: { heading: string; children: ReactNode }) {
  const soon = heading.startsWith("Sot") || heading.startsWith("Nesër");
  return (
    <View style={{ gap: space.sm }}>
      <T variant="smallStrong" ink={soon ? "accent" : "muted"} accessibilityRole="header">
        {heading}
      </T>
      {children}
    </View>
  );
}

/** The search of the list, by title, place or organiser. */
export function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space.sm,
        backgroundColor: colors.surface,
        borderColor: colors.field,
        borderWidth: 1,
        borderRadius: radius.lg,
        paddingHorizontal: space.md,
        minHeight: 46,
      }}
    >
      <Icon name="search" size={18} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Titull, vend ose organizator"
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        accessibilityLabel="Kërko ngjarje sipas titullit, vendit ose organizatorit"
        maxLength={80}
        autoCorrect={false}
        autoCapitalize="none"
        autoComplete="off"
        returnKeyType="search"
        maxFontSizeMultiplier={1.4}
        style={[typeScale.body, { flex: 1, minWidth: 0, color: colors.ink, paddingVertical: 10 }]}
      />
      {value ? (
        <Pressable
          onPress={() => onChange("")}
          accessibilityRole="button"
          accessibilityLabel="Pastro kërkimin"
          hitSlop={12}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          <Icon name="close" size={18} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** The places of a meeting in words: those still free, or all of them where the server does not count. */
export function placesWords(event: Pick<MemberEvent, "capacity" | "going_count">) {
  const left = placesLeft(event);
  if (!event.capacity) return "";
  if (left === null) return `${formatNumber(event.capacity)} gjithsej`;
  if (left === 0) return "Asnjë vend i lirë";
  return `${formatNumber(left)} ${plural(left, "i lirë", "të lira")} nga ${formatNumber(event.capacity)}`;
}

/** How full a meeting is, as a bar under its places; only where the server counts them. */
export function PlacesBar({ event }: { event: Pick<MemberEvent, "capacity" | "going_count"> }) {
  const left = placesLeft(event);
  if (left === null || !event.capacity) return null;
  return (
    <Bar
      value={(event.capacity - left) / event.capacity}
      tone={left === 0 ? "warning" : "accent"}
      label={`Vende: ${placesWords(event)}`}
    />
  );
}

/** A fact of a meeting with its icon: when, where, who organises it, who may come. */
export function FactLine({
  icon,
  label,
  value,
  children,
}: {
  icon: IconName;
  label: string;
  value: string;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: radius.md,
          backgroundColor: colors.raised,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name={icon} size={18} color={colors.ink} />
      </View>
      <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`${label}: ${value}`}>
        <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
          {label}
        </T>
        <T variant="bodyStrong" selectable>
          {value}
        </T>
      </View>
      {children}
    </View>
  );
}

/**
 * A button that hands a calendar file to the share sheet. A refusal is said under
 * it with the server's sentence; in a browser it says that this works on the phone.
 */
export function CalendarButton({
  label,
  run,
  hint,
  kind = "secondary",
}: {
  label: string;
  run: () => Promise<void>;
  hint?: string;
  kind?: "secondary" | "ghost";
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [onWeb, setOnWeb] = useState(false);
  const sending = useRef(false);

  async function press() {
    if (!canShareCalendar()) {
      setOnWeb(true);
      return;
    }
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await run();
    } catch (caught) {
      setProblem(calendarProblem(caught));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: space.sm }}>
      <Button
        kind={kind}
        icon="calendar"
        label={label}
        busy={busy}
        onPress={() => void press()}
        accessibilityHint={hint}
      />
      {onWeb ? (
        <Notice
          icon="info"
          title="Kjo punon në telefon"
          body="Hape ngjarjen në aplikacionin e telefonit për ta shtuar në kalendarin tënd."
        />
      ) : null}
      {problem ? <Notice tone="accent" title="Nuk u shtua në kalendar" body={problem} /> : null}
    </View>
  );
}
