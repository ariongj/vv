// A consultation in the list of the "Voto" tab: its state, its title and when it
// closes. Tapping it opens the ballot, the receipt or the results.

import { router } from "expo-router";
import { View } from "react-native";

import type { PollRecord } from "@/app/portal/portal-data";

import { isOpen, pollIcon, soonLabel, stateBadges } from "~/lib/voting-model";
import { closingText } from "~/lib/words";
import { Art } from "~/ui/Art";
import { Icon } from "~/ui/Icon";
import { Badge, Card, T } from "~/ui/kit";
import { radius, space, toneColors, useTheme } from "~/ui/theme";

export function PollCard({
  poll,
  now,
  featured = false,
}: {
  poll: PollRecord;
  now: number;
  featured?: boolean;
}) {
  const { colors } = useTheme();
  const open = isOpen(poll, now);
  const badges = stateBadges(poll, open);
  const soon = soonLabel(poll, open, now);
  const closing = closingText(poll.closes_at, now, !open);
  const icon = pollIcon(poll, open);
  const iconTone = toneColors(
    colors,
    open && !poll.has_voted ? "accent" : poll.results_available ? "success" : "neutral",
  );
  const words = [
    poll.title,
    ...badges.map((badge) => badge.label),
    ...(poll.results_available ? ["Rezultatet janë gati"] : []),
    ...(soon ? [soon] : []),
    closing,
  ];
  return (
    <Card
      padded={false}
      onPress={() => router.push({ pathname: "/poll/[id]", params: { id: poll.id } })}
      accessibilityLabel={`${words.join(". ")}.`}
      accessibilityHint={open && !poll.has_voted ? "Hap fletëvotimin" : "Hap votimin"}
    >
      {featured ? <Art name="votimi" aspectRatio={2.4} rounded={0} /> : null}
      <View style={{ padding: space.lg, gap: space.md, flexDirection: "row", alignItems: "flex-start" }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.lg,
            backgroundColor: iconTone.surface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={icon} size={20} color={iconTone.ink} />
        </View>
        <View style={{ flex: 1, gap: space.sm }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
            {badges.map((badge) => (
              <Badge key={badge.label} label={badge.label} tone={badge.tone} icon={badge.icon} />
            ))}
            {poll.results_available ? (
              <Badge label="Rezultatet janë gati" tone="success" icon="chart" />
            ) : null}
            {soon ? <Badge label={soon} tone="warning" icon="clock" /> : null}
          </View>
          <T variant="heading" lines={3}>
            {poll.title}
          </T>
          <View style={{ flexDirection: "row", gap: space.xs, alignItems: "center" }}>
            <Icon name="clock" size={15} color={colors.muted} />
            <T variant="small" ink="muted" style={{ flex: 1 }}>
              {closing}
            </T>
          </View>
        </View>
        <View style={{ alignSelf: "center" }}>
          <Icon name="chevron" size={18} color={colors.muted} />
        </View>
      </View>
    </Card>
  );
}
