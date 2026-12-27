import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { type MemberEvent, placesLeft, rsvpState } from "@/app/portal/portal-data";
import { formatDate, formatTime, relativeDay } from "@/lib/format";

import { placeOf } from "~/components/EventCard";
import { Art, eventArt } from "~/ui/Art";
import { Icon, type IconName } from "~/ui/Icon";
import { Card, T } from "~/ui/kit";
import { radius, space, useTheme } from "~/ui/theme";

export function HomeBar({ unread, children }: { unread: number; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={["top"]} style={{ backgroundColor: colors.paper }}>
      <View style={styles.bar}>
        <Image source={require("../../assets/images/icon.png")} style={styles.logo} accessible={false} />
        <View style={{ flex: 1 }}>{children}</View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={unread ? `Njoftimet, ${unread} të palexuara` : "Njoftimet"}
          onPress={() => router.push("/notifications")}
          style={({ pressed }) => [
            styles.bell,
            { backgroundColor: colors.surface, opacity: pressed ? 0.65 : 1 },
          ]}
        >
          <Icon name="bell" size={23} color={colors.ink} />
          {unread ? (
            <View style={[styles.dot, { backgroundColor: colors.accent, borderColor: colors.surface }]} />
          ) : null}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

export function Highlight({ event, rsvp, now }: { event?: MemberEvent; rsvp?: string; now: number }) {
  const { colors } = useTheme();
  const state = rsvpState(rsvp);
  const day = event && relativeDay(event.event_date, now);
  const date = day === "sot" ? "Sot" : day === "nesër" ? "Nesër" : formatDate(event?.event_date, "short");
  const when = event ? `${date} · ${formatTime(event.event_date)}` : "Anëtarësia ime";
  const status =
    event && event.event_date <= now
      ? "Po zhvillohet"
      : (state?.label ?? (event && placesLeft(event) === 0 ? "Listë pritjeje" : "Takimi i ardhshëm"));
  const title = event?.title ?? "Kartela ime";
  const detail = event ? placeOf(event) : "Hap kartelën digjitale";
  const open = () =>
    event ? router.push({ pathname: "/event/[id]", params: { id: event.id } }) : router.push("/card");
  return (
    <Card
      onPress={open}
      accessibilityLabel={event ? `${status}. ${title}. ${when}. ${detail}` : detail}
      accessibilityHint={event ? "Hap ngjarjen" : undefined}
      padded={false}
      style={styles.highlight}
    >
      <Art name={event ? eventArt(title) : "qendra"} rounded={0} style={styles.photo} />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" accessible={false}>
          <Defs>
            <LinearGradient id="homeFade" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#080f20" stopOpacity={0.12} />
              <Stop offset="30%" stopColor="#080f20" stopOpacity={0.35} />
              <Stop offset="65%" stopColor="#080f20" stopOpacity={0.88} />
              <Stop offset="100%" stopColor="#080f20" stopOpacity={0.99} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#homeFade)" />
        </Svg>
      </View>
      <View style={styles.pill}>
        <Icon name={event ? "calendar" : "idcard"} color="#be202c" size={16} />
        <T variant="smallStrong" style={styles.date}>
          {when}
        </T>
      </View>
      <View style={styles.caption}>
        <View style={{ flex: 1, gap: space.xs }}>
          {event ? (
            <T variant="caption" style={styles.eyebrow}>
              {status.toLocaleUpperCase("sq")}
            </T>
          ) : null}
          <T variant="title" style={styles.white}>
            {title}
          </T>
          <View style={styles.location}>
            {event ? <Icon name="pin" size={16} color="#e3e9f2" /> : null}
            <T variant="small" style={styles.detail}>
              {detail}
            </T>
          </View>
        </View>
        <View style={[styles.arrow, { backgroundColor: colors.logoRed }]}>
          <Icon name="arrowRight" color="#fff" size={22} />
        </View>
      </View>
    </Card>
  );
}

export type Metric = { icon: IconName; label: string; count: number | null; go: () => void };

export function Overview({ tiles }: { tiles: Metric[] }) {
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 340;
  const tones = [
    [colors.softAccent, colors.accentInk],
    [colors.successSurface, colors.successInk],
    [colors.warningSurface, colors.warningInk],
  ];
  return (
    <View style={{ flexDirection: stacked ? "column" : "row", gap: space.sm }}>
      {tiles.map(({ icon, count, label, go }, index) => (
        <Card
          key={icon}
          onPress={go}
          accessibilityLabel={count === null ? `${label}, të dhëna të padisponueshme` : `${label}, ${count}`}
          style={[styles.metric, stacked ? styles.horizontal : { flex: 1 }]}
        >
          <View style={styles.stat}>
            <View style={[styles.icon, { backgroundColor: tones[index][0] }]}>
              <Icon name={icon} size={19} color={tones[index][1]} />
            </View>
            <T variant="heading" style={{ flexShrink: 1 }}>
              {count ?? "—"}
            </T>
          </View>
          <T variant="caption" ink="muted" style={{ flexShrink: 1 }}>
            {label}
          </T>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 6, gap: 10 },
  logo: { width: 36, height: 36, borderRadius: 10 },
  bell: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.round },
  dot: { position: "absolute", top: 8, right: 9, borderRadius: 6, width: 11, height: 11, borderWidth: 2 },
  highlight: {
    minHeight: 228,
    backgroundColor: "#101a2d",
    borderWidth: 0,
    borderRadius: 24,
    padding: 18,
    justifyContent: "space-between",
    gap: 58,
  },
  photo: { ...StyleSheet.absoluteFill, width: "100%", height: "100%", aspectRatio: undefined },
  pill: {
    backgroundColor: "#fff",
    borderRadius: radius.round,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    maxWidth: "100%",
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  date: { color: "#151c2e", flexShrink: 1 },
  caption: { flexDirection: "row", alignItems: "flex-end", gap: space.md },
  eyebrow: { color: "#fff", letterSpacing: 1.1, fontSize: 11.5, fontWeight: "800" },
  white: { color: "#fff" },
  location: { flexDirection: "row", gap: 5, alignItems: "center" },
  detail: { color: "#e3e9f2", flex: 1 },
  arrow: {
    borderRadius: radius.round,
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  metric: { paddingVertical: 12, paddingHorizontal: 10, gap: space.sm },
  horizontal: { flexDirection: "row", alignItems: "center", gap: space.lg },
  stat: { flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" },
  icon: { alignItems: "center", justifyContent: "center", width: 32, height: 32, borderRadius: 11 },
});
