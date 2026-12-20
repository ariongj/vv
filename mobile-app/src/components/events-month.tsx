// The month view of the meetings, as the portal's calendar has it: a grid of the
// days from Monday to Sunday with a dot on each day that has meetings (green where
// the member holds a place, amber where they wait, red for the others), arrows to
// the month before and after, and under the grid the meetings of the day tapped or,
// with no day chosen, of the whole month. Days are days in Kosovo time.

import { Pressable, View } from "react-native";

import {
  addMonths,
  groupByDay,
  monthGrid,
  monthKeyHeading,
  monthOf,
  monthParts,
  WEEKDAYS,
} from "@/app/portal/calendar-model";
import type { MemberEvent } from "@/app/portal/portal-data";
import { dayHeading, dayKey, formatDate } from "@/lib/format";

import { DayGroup, EventRow } from "~/components/events-parts";
import { Icon } from "~/ui/Icon";
import { Button, Card, Empty, T } from "~/ui/kit";
import { radius, space, useTheme } from "~/ui/theme";

type Mark = "going" | "waitlist" | "open";

function useMarkColors(): Record<Mark, string> {
  const { colors } = useTheme();
  return { going: colors.successInk, waitlist: colors.warningInk, open: colors.accent };
}

function Arrow({
  back,
  label,
  enabled,
  onPress,
}: {
  back?: boolean;
  label: string;
  enabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        if (enabled) onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.line,
        backgroundColor: colors.surface,
        alignItems: "center",
        justifyContent: "center",
        opacity: !enabled ? 0.35 : pressed ? 0.6 : 1,
      })}
    >
      <View style={back ? { transform: [{ rotate: "180deg" }] } : undefined}>
        <Icon name="chevron" size={20} color={colors.ink} />
      </View>
    </Pressable>
  );
}

function Legend() {
  const marks = useMarkColors();
  const items: [Mark, string][] = [
    ["going", "Je regjistruar"],
    ["waitlist", "Në listën e pritjes"],
    ["open", "Takime të tjera"],
  ];
  return (
    <View
      style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space.md, rowGap: 4 }}
      accessible
      accessibilityLabel="Pikat te ditët: e gjelbër je regjistruar, e verdhë në listën e pritjes, e kuqe takime të tjera."
    >
      {items.map(([mark, label]) => (
        <View key={mark} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: marks[mark] }} />
          <T variant="caption" ink="muted">
            {label}
          </T>
        </View>
      ))}
    </View>
  );
}

export function MonthCalendar({
  items,
  statusOf,
  now,
  month,
  onMonth,
  selectedDay,
  onSelectDay,
}: {
  /** The meetings still coming or under way. */
  items: MemberEvent[];
  statusOf: (eventId: string) => string;
  now: number;
  /** The month shown, "2026-12"; empty for the month of today. */
  month: string;
  onMonth: (key: string) => void;
  /** The day tapped, "2026-12-19"; empty for the whole month. */
  selectedDay: string;
  onSelectDay: (key: string) => void;
}) {
  const { colors } = useTheme();
  const marks = useMarkColors();
  const currentMonth = monthOf(now);
  const lastMonth = items.length ? monthOf(Math.max(...items.map((item) => item.event_date))) : currentMonth;
  // Only the member's own past meetings are loaded, so the calendar starts at this month.
  const shown = month && month > currentMonth ? month : currentMonth;
  const { year, month: monthNumber } = monthParts(shown);
  const previous = addMonths(shown, -1);
  const following = addMonths(shown, 1);
  const heading = monthKeyHeading(shown);
  const inMonth = items.filter((item) => monthOf(item.event_date) === shown);
  const byDay = new Map<string, MemberEvent[]>();
  for (const item of inMonth) {
    const key = dayKey(item.event_date);
    byDay.set(key, [...(byDay.get(key) ?? []), item]);
  }
  const today = dayKey(now);
  const nextMonth =
    items
      .map((item) => monthOf(item.event_date))
      .filter((key) => key > shown)
      .sort()[0] ?? "";
  const chosen = selectedDay && byDay.has(selectedDay) ? selectedDay : "";
  const rowsOf = (events: MemberEvent[]) =>
    [...events]
      .sort((a, b) => a.event_date - b.event_date)
      .map((event) => <EventRow key={event.id} event={event} status={statusOf(event.id)} now={now} />);

  return (
    <View style={{ gap: space.lg }}>
      <Card style={{ gap: space.md, padding: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <T variant="title" style={{ flex: 1, paddingLeft: space.xs }} accessibilityRole="header">
            {heading}
          </T>
          <Arrow
            back
            label={`Muaji i kaluar: ${monthKeyHeading(previous)}`}
            enabled={shown > currentMonth}
            onPress={() => onMonth(previous)}
          />
          <Arrow
            label={`Muaji tjetër: ${monthKeyHeading(following)}`}
            enabled={shown < lastMonth}
            onPress={() => onMonth(following)}
          />
        </View>

        <View style={{ gap: 2 }}>
          <View style={{ flexDirection: "row" }}>
            {WEEKDAYS.map(([short, full]) => (
              <View
                key={short}
                style={{ flex: 1, alignItems: "center", paddingVertical: 4 }}
                accessible
                accessibilityLabel={full}
              >
                <T variant="caption" ink="muted" style={{ textAlign: "center" }}>
                  {short}
                </T>
              </View>
            ))}
          </View>
          {monthGrid(year, monthNumber).map((week) => (
            <View key={week.find(Boolean)?.key} style={{ flexDirection: "row" }}>
              {week.map((cell, position) => {
                if (!cell) return <View key={`blank-${position}`} style={{ flex: 1, height: 48 }} />;
                const events = byDay.get(cell.key) ?? [];
                const isToday = cell.key === today;
                const selected = chosen === cell.key;
                const dayText = (
                  <T
                    variant={events.length ? "bodyStrong" : "body"}
                    style={{
                      color: selected
                        ? colors.paper
                        : isToday
                          ? colors.accentInk
                          : events.length
                            ? colors.ink
                            : colors.muted,
                      textAlign: "center",
                    }}
                  >
                    {String(cell.day)}
                  </T>
                );
                const ring = {
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: "center" as const,
                  justifyContent: "center" as const,
                  borderWidth: isToday && !selected ? 1.5 : 0,
                  borderColor: colors.accent,
                  backgroundColor: selected ? colors.ink : "transparent",
                };
                if (!events.length)
                  return (
                    <View
                      key={cell.key}
                      style={{ flex: 1, height: 48, alignItems: "center", justifyContent: "center" }}
                      accessible
                      accessibilityLabel={`${formatDate(cell.key, "weekday")}${isToday ? ", sot" : ""}, pa takime`}
                    >
                      <View style={ring}>{dayText}</View>
                    </View>
                  );
                const states = events.map((item) => statusOf(item.id));
                const dots = (
                  [
                    states.some((state) => state === "going") && "going",
                    states.some((state) => state === "waitlist") && "waitlist",
                    states.some((state) => state !== "going" && state !== "waitlist") && "open",
                  ] as const
                ).filter((mark): mark is Mark => Boolean(mark));
                const label = `${formatDate(cell.key, "weekday")}${isToday ? ", sot" : ""}: ${events
                  .map((item) => {
                    const state = statusOf(item.id);
                    return `${item.title}${state === "going" ? ", je regjistruar" : state === "waitlist" ? ", je në listën e pritjes" : ""}`;
                  })
                  .join("; ")}`;
                return (
                  <Pressable
                    key={cell.key}
                    onPress={() => onSelectDay(selected ? "" : cell.key)}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ selected }}
                    accessibilityHint={selected ? "Shfaq gjithë muajin" : "Shfaq takimet e kësaj dite"}
                    style={({ pressed }) => ({
                      flex: 1,
                      height: 48,
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: pressed ? 0.6 : 1,
                    })}
                  >
                    <View style={ring}>
                      {dayText}
                      <View style={{ flexDirection: "row", gap: 3, position: "absolute", bottom: 5 }}>
                        {dots.map((mark) => (
                          <View
                            key={mark}
                            style={{
                              width: 5,
                              height: 5,
                              borderRadius: 2.5,
                              backgroundColor: selected ? colors.paper : marks[mark],
                            }}
                          />
                        ))}
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        <Legend />
      </Card>

      {chosen ? (
        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <T variant="heading" style={{ flex: 1 }} accessibilityRole="header">
              {dayHeading(chosen, now)}
            </T>
            <Button kind="ghost" compact label="Shfaq gjithë muajin" onPress={() => onSelectDay("")} />
          </View>
          {rowsOf(byDay.get(chosen) ?? [])}
        </View>
      ) : inMonth.length ? (
        groupByDay(inMonth, now)
          .flatMap((group) => group.days)
          .map((day) => (
            <DayGroup key={day.dayKey} heading={day.heading}>
              {rowsOf(day.items)}
            </DayGroup>
          ))
      ) : (
        <Empty
          art="takimi"
          title="Asnjë takim në këtë muaj."
          action={
            nextMonth
              ? { label: "Shko te muaji me takimin e radhës", onPress: () => onMonth(nextMonth) }
              : undefined
          }
        />
      )}
    </View>
  );
}
