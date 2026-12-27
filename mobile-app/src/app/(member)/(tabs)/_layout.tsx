// The tabs of the member app, as the website's phone bar has them: the summary,
// the meetings, voting, the member's requests, and everything else. A badge shows
// what waits for the member: consultations to answer, requests that need an
// answer, notices not read yet.

import { router } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { type ColorValue, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { isActiveStatus } from "@/app/portal/portal-data";

import { usePortal } from "~/lib/portal";
import { useAttention } from "~/lib/attention";
import { Icon, type IconName } from "~/ui/Icon";
import { useTheme } from "~/ui/theme";

function Bell() {
  const { colors } = useTheme();
  const { unread } = useAttention();
  return (
    <Pressable
      onPress={() => router.push("/notifications")}
      accessibilityRole="button"
      accessibilityLabel={unread ? `Njoftimet, ${unread} të palexuara` : "Njoftimet"}
      hitSlop={10}
      style={{ paddingHorizontal: 16 }}
    >
      <Icon name="bell" size={24} color={colors.ink} />
      {unread ? (
        <View
          style={{
            position: "absolute",
            right: 14,
            top: -1,
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: colors.accent,
            borderWidth: 2,
            borderColor: colors.surface,
          }}
        />
      ) : null}
    </Pressable>
  );
}

function tabIcon(name: IconName) {
  function TabIcon({ color }: { color: ColorValue }) {
    return <Icon name={name} size={24} color={String(color)} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { data } = usePortal();
  const { ballots, requests } = useAttention();
  const member = data.hasActiveMembership || isActiveStatus(data.account?.status);
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { color: colors.ink, fontWeight: "800", fontSize: 19 },
        headerShadowVisible: false,
        headerRight: () => <Bell />,
        tabBarActiveTintColor: colors.accentInk,
        tabBarInactiveTintColor: colors.muted,
        // Room for the icon and a label with descenders ("Ngjarje"), above the home indicator.
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          height: 64 + insets.bottom,
          paddingTop: 4,
          paddingBottom: insets.bottom + 4,
        },
        tabBarLabelStyle: { fontSize: 11, lineHeight: 15, fontWeight: "600" },
        tabBarBadgeStyle: { backgroundColor: colors.accent, color: colors.onAccent, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.paper },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Kreu",
          headerTitle: "Portali yt",
          headerShown: Platform.OS !== "ios",
          tabBarIcon: tabIcon("home"),
        }}
      />
      <Tabs.Screen
        name="events"
        options={{ title: "Ngjarje", headerTitle: "Ngjarjet", tabBarIcon: tabIcon("calendar") }}
      />
      <Tabs.Screen
        name="voting"
        options={{
          title: "Voto",
          headerTitle: "Votime dhe konsultime",
          tabBarIcon: tabIcon("ballot"),
          tabBarBadge: member && ballots ? ballots : undefined,
        }}
      />
      <Tabs.Screen
        name="requests"
        options={{
          title: "Kërkesat",
          headerTitle: "Kërkesat e mia",
          tabBarIcon: tabIcon("inbox"),
          tabBarBadge: requests ? requests : undefined,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{ title: "Tjera", headerTitle: "Më shumë", tabBarIcon: tabIcon("grid") }}
      />
    </Tabs>
  );
}
