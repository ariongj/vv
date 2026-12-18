// A meeting as a card: its picture, the day and time, the place, who may come and
// the member's own registration. Used on the summary and in the meetings list;
// tapping it opens the meeting.

import { router } from "expo-router";
import { View } from "react-native";

import { type MemberEvent, placesLeft, rsvpState, UNDER_WAY_MS } from "@/app/portal/portal-data";
import { formatDate, formatTime, relativeDay } from "@/lib/format";

import { Art, eventArt } from "~/ui/Art";
import { Icon } from "~/ui/Icon";
import { Badge, Card, T } from "~/ui/kit";
import { space, useTheme } from "~/ui/theme";

export const placeOf = (event: MemberEvent) => event.location?.trim() || "Vendi njoftohet më vonë";

export function EventCard({
  event,
  rsvp,
  now,
  compact = false,
}: {
  event: MemberEvent;
  /** The member's own registration status for it, if any. */
  rsvp?: string | null;
  now: number;
  /** A row without the picture, for lists that hold many meetings. */
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const state = rsvpState(rsvp);
  const underWay = event.event_date <= now && now < event.event_date + UNDER_WAY_MS;
  const left = placesLeft(event);
  const when = `${formatDate(event.event_date, "weekday")}, ${formatTime(event.event_date)}`;
  const soon = relativeDay(event.event_date, now);
  return (
    <Card
      padded={false}
      onPress={() => router.push({ pathname: "/event/[id]", params: { id: event.id } })}
      accessibilityLabel={`${event.title}. ${when}. ${placeOf(event)}.${state ? ` ${state.label}.` : ""}`}
      accessibilityHint="Hap ngjarjen"
    >
      {compact ? null : <Art name={eventArt(event.title)} aspectRatio={2.2} rounded={0} />}
      <View style={{ padding: space.lg, gap: space.sm }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {underWay ? <Badge label="Po zhvillohet" tone="accent" icon="activity" /> : null}
          {!underWay && (soon === "sot" || soon === "nesër") ? (
            <Badge label={soon === "sot" ? "Sot" : "Nesër"} tone="warning" icon="clock" />
          ) : null}
          {state ? (
            <Badge
              label={state.label}
              tone={state.tone}
              icon={state.tone === "success" ? "check" : "clock"}
            />
          ) : null}
          {!state && left === 0 && !underWay ? (
            <Badge label="Plot, ka listë pritjeje" tone="neutral" />
          ) : null}
        </View>
        <T variant="heading" lines={2}>
          {event.title}
        </T>
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
            <Icon name="calendar" size={16} color={colors.muted} />
            <T variant="small" ink="muted" style={{ flex: 1 }}>
              {when}
            </T>
          </View>
          <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
            <Icon name="pin" size={16} color={colors.muted} />
            <T variant="small" ink="muted" style={{ flex: 1 }} lines={1}>
              {placeOf(event)}
            </T>
          </View>
        </View>
      </View>
    </Card>
  );
}
