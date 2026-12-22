// The member's part of the app: the tabs, and the screens that open over them.

import { Stack } from "expo-router";

import { PortalProvider } from "~/lib/portal";
import { useAccount } from "~/lib/session";
import { useTheme } from "~/ui/theme";

export default function MemberLayout() {
  const account = useAccount();
  const { colors } = useTheme();
  return (
    <PortalProvider key={account.userId}>
      <Stack
        screenOptions={{
          headerTintColor: colors.accentInk,
          headerStyle: { backgroundColor: colors.surface },
          headerTitleStyle: { color: colors.ink, fontWeight: "700" },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: "minimal",
          contentStyle: { backgroundColor: colors.paper },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Kreu" }} />
        <Stack.Screen name="event/[id]" options={{ title: "Ngjarja" }} />
        <Stack.Screen name="poll/[id]" options={{ title: "Konsultimi" }} />
        <Stack.Screen name="notifications" options={{ title: "Njoftimet" }} />
        <Stack.Screen name="request/new" options={{ title: "Kërkesë e re", presentation: "modal" }} />
        <Stack.Screen name="request/[id]" options={{ title: "Kërkesa" }} />
        <Stack.Screen name="ideas" options={{ title: "Ide dhe propozime" }} />
        <Stack.Screen name="idea/new" options={{ title: "Ide e re", presentation: "modal" }} />
        <Stack.Screen name="volunteer" options={{ title: "Vullnetarizmi" }} />
        <Stack.Screen name="contributions" options={{ title: "Kontributet" }} />
        <Stack.Screen name="profile" options={{ title: "Profili dhe privatësia" }} />
        <Stack.Screen name="card" options={{ title: "Kartela e anëtarit", presentation: "modal" }} />
        <Stack.Screen name="application" options={{ title: "Aplikimi yt" }} />
        <Stack.Screen
          name="apply"
          options={{ title: "Apliko për anëtarësi", presentation: "fullScreenModal" }}
        />
      </Stack>
    </PortalProvider>
  );
}
