// One notice in the inbox: its kind, whether it was read, when it came, what it says
// and where it leads. Tapping it marks it read and follows it; a notice that leads
// somewhere can also be marked read without leaving the inbox.

import { Platform, Pressable, View } from "react-native";

import type { PortalNotification } from "@/app/portal/portal-data";

import { type FollowUp, noticeIcon, noticeTime, noticeUnit } from "~/lib/notices-model";
import { Icon } from "~/ui/Icon";
import { Badge, Button, Card, Divider, T } from "~/ui/kit";
import { radius, space, toneColors, useTheme } from "~/ui/theme";

export function NoticeCard({
  item,
  now,
  followUp,
  busy,
  onOpen,
  onMarkRead,
}: {
  item: PortalNotification;
  now: number;
  followUp?: FollowUp;
  /** Another mark is on its way; the button waits. */
  busy: boolean;
  /** Marks the notice read and follows it, when it leads somewhere. */
  onOpen: () => void;
  onMarkRead: () => void;
}) {
  const { colors } = useTheme();
  const unread = !item.read_at;
  const unit = noticeUnit(item);
  const meta = [item.notification_type, unit, noticeTime(item.created_at, now)].filter(Boolean).join(" · ");
  const tone = toneColors(colors, unread ? "accent" : "neutral");
  const pressable = Boolean(followUp) || unread;

  const body = (
    <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start", padding: space.lg }}>
      <View>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.lg,
            backgroundColor: unread ? tone.surface : colors.raised,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={noticeIcon(item)} size={20} color={unread ? tone.ink : colors.muted} />
        </View>
        {unread ? (
          <View
            style={{
              position: "absolute",
              right: -3,
              top: -3,
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: colors.accent,
              borderWidth: 2,
              borderColor: colors.surface,
            }}
          />
        ) : null}
      </View>
      <View style={{ flex: 1, gap: space.xs }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm }}>
          <Badge label={unread ? "E palexuar" : "E lexuar"} tone={unread ? "accent" : "neutral"} />
          <T variant="caption" ink="muted" style={{ flexShrink: 1 }}>
            {meta}
          </T>
        </View>
        <T variant="bodyStrong">{item.title}</T>
        <T variant="small" ink={unread ? "ink" : "muted"}>
          {item.body}
        </T>
        {followUp ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
            <T variant="smallStrong" ink="accent">
              {followUp.label}
            </T>
            <Icon name="chevron" size={16} color={colors.accentInk} />
          </View>
        ) : null}
      </View>
    </View>
  );

  return (
    <Card padded={false} style={[{ gap: 0 }, unread && { borderColor: tone.line }]}>
      {pressable ? (
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={`${unread ? "E palexuar" : "E lexuar"}. ${item.title}. ${item.body} ${meta}.`}
          accessibilityHint={followUp ? followUp.label : "Shëno si të lexuar"}
          android_ripple={{ color: colors.line }}
          style={({ pressed }) => (pressed && Platform.OS === "ios" ? { opacity: 0.7 } : null)}
        >
          {body}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={`E lexuar. ${item.title}. ${item.body} ${meta}.`}>
          {body}
        </View>
      )}
      {unread && followUp ? (
        <>
          <Divider />
          <View style={{ paddingHorizontal: space.lg, paddingVertical: space.xs, alignItems: "flex-end" }}>
            <Button
              kind="ghost"
              compact
              icon="check"
              label="Shëno si të lexuar"
              accessibilityHint={item.title}
              disabled={busy}
              onPress={onMarkRead}
            />
          </View>
        </>
      ) : null}
    </Card>
  );
}
