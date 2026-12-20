// The digital member card, as the website's home draws it: the name, the
// reference, the state and the Centre on the dark card with the logo's red, and
// the line that says it is a test card. Only an active member has one; anyone
// else reads why, and where their application stands.

import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import {
  applicationState,
  initialsOf,
  isActiveStatus,
  isPendingStatus,
  type MemberAccount,
} from "@/app/portal/portal-data";
import { organizationUnit } from "@/lib/organization";

import { usePortal } from "~/lib/portal";
import { Art } from "~/ui/Art";
import { Icon } from "~/ui/Icon";
import { Button, Card, Empty, Failed, Loading, Notice, Screen, T } from "~/ui/kit";
import { radius, space, useTheme } from "~/ui/theme";

/** A colour of the theme at a share of its strength, for the light lines on the dark card. */
function faded(hex: string, alpha: number) {
  const value = hex.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(value)) return hex;
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Leaves the sheet, then opens a screen of the member's part of the app. */
function leaveFor(path: "/application" | "/apply") {
  if (router.canGoBack()) router.back();
  router.push(path);
}

export default function MemberCard() {
  const { data, loading, error, refresh, refreshing } = usePortal();
  if (loading) return <Loading />;
  const account = data.account;
  if (!account && error) return <Failed message={error.message} onRetry={() => void refresh()} />;
  const member = Boolean(account) && (data.hasActiveMembership || isActiveStatus(account?.status));

  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      {member && account ? <Active account={account} /> : <Locked account={account} />}
      <Button kind="secondary" label="Mbyll" onPress={() => router.back()} />
    </Screen>
  );
}

function Active({ account }: { account: MemberAccount }) {
  const { colors } = useTheme();
  const [copied, setCopied] = useState(false);
  const center = account.assigned_center_id
    ? (organizationUnit(account.assigned_center_id)?.name ?? account.municipality)
    : account.municipality;
  const name = `${account.first_name} ${account.last_name}`.trim();

  async function copy() {
    try {
      await Clipboard.setStringAsync(account.reference_number);
      setCopied(true);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <View
        accessible
        accessibilityRole="summary"
        accessibilityLabel={`Kartela digjitale e anëtarit. ${name}, referenca ${account.reference_number}. Statusi: Aktive. Qendra: ${center || "—"}. Kartelë testimi. Nuk vlen si dëshmi zyrtare anëtarësimi.`}
        style={{
          backgroundColor: colors.inverse,
          borderColor: colors.inverseLine,
          borderWidth: 1,
          borderRadius: 18,
          padding: 22,
          gap: space.lg,
          overflow: "hidden",
          shadowColor: colors.inverse,
          shadowOpacity: 0.35,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 12 },
          elevation: 6,
        }}
      >
        {/* The logo's red, in two rings from the top corner, as on the website's card. */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: -144,
            right: -144,
            width: 260,
            height: 260,
            borderRadius: 130,
            backgroundColor: colors.logoRed,
            opacity: 0.26,
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: -94,
            right: -94,
            width: 160,
            height: 160,
            borderRadius: 80,
            backgroundColor: colors.logoRed,
            opacity: 0.7,
          }}
        />

        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm }}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space.sm, minWidth: 150 }}>
            <Icon name="idcard" size={18} color={colors.inverseInk} />
            <T
              variant="caption"
              ink="inverse"
              style={{ textTransform: "uppercase", letterSpacing: 1.2, fontWeight: "700" }}
            >
              Kartelë anëtari
            </T>
          </View>
          <View
            style={{
              paddingHorizontal: space.sm,
              paddingVertical: 2,
              borderRadius: radius.round,
              borderWidth: 1,
              borderColor: faded(colors.inverseInk, 0.28),
              backgroundColor: faded(colors.inverse, 0.45),
            }}
          >
            <T
              variant="caption"
              style={{ color: colors.inverseMuted, textTransform: "uppercase", letterSpacing: 0.6 }}
            >
              Mjedis testimi
            </T>
          </View>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              backgroundColor: colors.accentOnInverse,
              borderWidth: 2,
              borderColor: faded(colors.inverseInk, 0.6),
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <T variant="heading" style={{ color: colors.inverse, fontWeight: "800" }}>
              {initialsOf(name)}
            </T>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="title" ink="inverse" lines={2}>
              {name}
            </T>
            <T variant="small" style={{ color: colors.inverseMuted, letterSpacing: 1 }} selectable>
              {account.reference_number}
            </T>
          </View>
        </View>

        <View
          style={{
            flexDirection: "row",
            gap: space.md,
            paddingTop: 14,
            borderTopWidth: 1,
            borderTopColor: colors.inverseLine,
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="caption" style={{ color: colors.inverseMuted }}>
              Statusi
            </T>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View
                style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accentOnInverse }}
              />
              <T variant="bodyStrong" ink="inverse">
                Aktive
              </T>
            </View>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="caption" style={{ color: colors.inverseMuted }}>
              Qendra
            </T>
            <T variant="bodyStrong" ink="inverse">
              {center || "—"}
            </T>
          </View>
        </View>

        <T variant="caption" style={{ color: colors.inverseMuted, fontWeight: "400", lineHeight: 18 }}>
          Kartelë testimi. Nuk vlen si dëshmi zyrtare anëtarësimi.
        </T>
      </View>

      <Button
        kind="ghost"
        icon={copied ? "check" : "copy"}
        label={copied ? "Referenca u kopjua" : "Kopjo referencën"}
        onPress={() => void copy()}
      />

      <Affiliation account={account} />
    </>
  );
}

/** The Centre and Point the account belongs to; they decide what the portal shows. */
function Affiliation({ account }: { account: MemberAccount }) {
  const { colors } = useTheme();
  if (!account.assigned_center_id) return null;
  const center = organizationUnit(account.assigned_center_id)?.name ?? account.municipality;
  const point = account.assigned_point_id ? organizationUnit(account.assigned_point_id)?.name : null;
  return (
    <Card padded={false}>
      <Art name="qendra" aspectRatio={2.4} rounded={0} />
      <View style={{ padding: space.lg, gap: space.xs }}>
        <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
          Qendra jote
        </T>
        <T variant="heading" accessibilityRole="header">
          {center}
        </T>
        <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start" }}>
          <Icon name="pin" size={16} color={colors.muted} />
          <T variant="small" ink="muted" style={{ flex: 1 }}>
            {point ?? "Pika caktohet pasi një person ta verifikojë aplikimin."}
          </T>
        </View>
      </View>
    </Card>
  );
}

/** For an account without active membership: why there is no card, and the way on. */
function Locked({ account }: { account: MemberAccount | null }) {
  if (!account)
    return (
      <Empty
        art="aplikimi"
        title="Kartela hapet me anëtarësi aktive"
        body="Kartela digjitale e anëtarit shfaqet këtu pasi aplikimi për anëtarësim të aprovohet. Anëtarësimi nuk varet nga asnjë kontribut financiar."
        action={{ label: "Apliko për anëtarësi", onPress: () => leaveFor("/apply") }}
      />
    );
  const state = applicationState(account.status);
  const body = isPendingStatus(account.status)
    ? account.status === "additional_information_requested"
      ? "Administrata pret përgjigjen tënde për aplikimin. Kartela shfaqet këtu sapo anëtarësia të aktivizohet."
      : "Aplikimi yt është në shqyrtim. Kartela shfaqet këtu sapo anëtarësia të aktivizohet."
    : "Anëtarësia nuk është aktive, prandaj nuk ka kartelë. Kartela digjitale u shfaqet vetëm anëtarëve aktivë.";
  return (
    <>
      <Empty
        art="aplikimi"
        title="Kartela hapet me anëtarësi aktive"
        body={body}
        action={{ label: "Shiko aplikimin", onPress: () => leaveFor("/application") }}
      />
      <Notice title={`Statusi i aplikimit: ${state.label}`} body={`Referenca ${account.reference_number}`} />
    </>
  );
}
