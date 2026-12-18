// Pieces the screens of the "Tjera" area share: whether the account is an active
// member, the closed door a member-only screen shows to everyone else (in the
// website's words), a part that opens on a tap, and a plain list of points.

import { router } from "expo-router";
import { type ReactNode, useState } from "react";
import { Pressable, View } from "react-native";

import { isActiveStatus, isPendingStatus, type PortalData } from "@/app/portal/portal-data";

import { openWebPage } from "~/lib/more-share";
import { usePortal } from "~/lib/portal";
import { Art, type ArtName } from "~/ui/Art";
import { Icon, type IconName } from "~/ui/Icon";
import { Badge, Button, Card, Screen, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { radius, space, type Tone, toneColors, useTheme } from "~/ui/theme";

/** An active member, as the tabs and the summary of the app decide it. */
export const isMember = (data: PortalData) =>
  data.hasActiveMembership || isActiveStatus(data.account?.status);

/** A request to link an existing membership that a person of the administration is still checking. */
export const isActivationPending = (data: PortalData) =>
  !data.account && data.activation?.status === "human_review";

/** Why the member-only screens are closed for this account, as the website's portal says it. */
function lockReason(data: PortalData) {
  const status = data.account?.status;
  if (isActivationPending(data))
    return `Kërkesa jote për aktivizim ${data.activation?.reference_number ?? ""} po verifikohet nga një person i administratës. Sapo të miratohet, kjo hapësirë hapet vetë dhe merr njoftim në portal.`;
  if (!data.account)
    return "Kjo llogari nuk ka ende një aplikim për anëtarësim. Plotëso aplikimin; pasi ta aprovojë një person i administratës, kjo hapësirë hapet vetë.";
  if (isPendingStatus(status))
    return `Aplikimi yt ${data.account.reference_number} është në shqyrtim nga një person i administratës. Sapo të aprovohet, kjo hapësirë hapet vetë dhe merr njoftim në portal.`;
  if (status === "suspended")
    return "Anëtarësia jote është e pezulluar, prandaj kjo hapësirë është e mbyllur. Arsyen e gjen te aplikimi yt.";
  if (status === "declined")
    return "Aplikimi yt nuk u aprovua, prandaj kjo hapësirë mbetet e mbyllur. Arsyen e gjen te aplikimi yt.";
  return "Anëtarësia jote nuk është aktive, prandaj kjo hapësirë është e mbyllur.";
}

/** A member-only screen for an account that is not an active member: what it is for, why it is closed, the way on. */
export function MemberGate({ title, purpose, art }: { title: string; purpose: string; art: ArtName }) {
  const { colors } = useTheme();
  const { data, refresh, refreshing } = usePortal();
  const action = isActivationPending(data)
    ? { label: "Shiko kërkesën për aktivizim", run: () => void openWebPage("/aktivizo", colors) }
    : !data.account
      ? { label: "Fillo aplikimin", run: () => router.push("/apply") }
      : { label: "Shiko statusin e aplikimit", run: () => router.push("/application") };
  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <QaBanner />
      <Card padded={false}>
        <View style={{ opacity: 0.7 }}>
          <Art name={art} aspectRatio={2.2} rounded={0} />
        </View>
        <View style={{ padding: space.lg, gap: space.md }}>
          <Badge label="Hapet me anëtarësi aktive" icon="lock" />
          <T variant="title">{title}</T>
          <T ink="muted">{purpose}</T>
          <T>{lockReason(data)}</T>
          <Button label={action.label} icon="arrowRight" onPress={action.run} />
          <T variant="small" ink="muted">
            Pjesëmarrja nuk varet nga asnjë kontribut financiar.
          </T>
        </View>
      </Card>
    </Screen>
  );
}

/** A labelled part that opens and closes on a tap, like the website's details. */
export function Disclosure({
  label,
  children,
  initiallyOpen = false,
}: {
  label: string;
  children: ReactNode;
  initiallyOpen?: boolean;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <View style={{ gap: space.xs }}>
      <Pressable
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={label}
        hitSlop={6}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: space.xs,
          minHeight: 36,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
          <Icon name="chevron" size={16} color={colors.accentInk} />
        </View>
        <T variant="smallStrong" ink="accent">
          {label}
        </T>
      </Pressable>
      {open ? <View style={{ paddingLeft: space.lg + space.xs }}>{children}</View> : null}
    </View>
  );
}

/** Points of a list, each behind a plain dot: order is not counted. */
export function Points({ items }: { items: readonly string[] }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      {items.map((item) => (
        <View key={item} style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start" }}>
          <View
            style={{ width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: colors.accent }}
          />
          <T variant="small" style={{ flex: 1 }}>
            {item}
          </T>
        </View>
      ))}
    </View>
  );
}

/** An icon on a soft square, as the website's cards lead with one. */
export function IconBubble({
  name,
  tone = "accent",
  size = 40,
}: {
  name: IconName;
  tone?: Tone;
  size?: number;
}) {
  const { colors } = useTheme();
  const c = toneColors(colors, tone);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.lg,
        backgroundColor: c.surface,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon name={name} size={Math.round(size / 2)} color={c.ink} />
    </View>
  );
}

/** A small filled count, for what waits unread. */
export function CountBadge({ count }: { count: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        minWidth: 24,
        height: 24,
        paddingHorizontal: 7,
        borderRadius: 12,
        backgroundColor: colors.accent,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <T variant="caption" ink="onAccent">
        {count > 99 ? "99+" : String(count)}
      </T>
    </View>
  );
}
