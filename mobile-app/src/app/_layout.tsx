// The root of the app: the phone's appearance, the session, and the two parts of
// the app. Signed out, only the sign-in and the new account screens exist;
// signed in, only the member's part does, so neither can be reached by a link.

import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { SessionProvider, useSession } from "~/lib/session";
import { useTheme } from "~/ui/theme";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

function Navigation() {
  const { session } = useSession();
  const { dark, colors } = useTheme();

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.paper).catch(() => undefined);
  }, [colors.paper]);

  useEffect(() => {
    if (session.status !== "loading") void SplashScreen.hideAsync().catch(() => undefined);
  }, [session.status]);

  if (session.status === "loading") return null;

  const base = dark ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.paper,
      card: colors.surface,
      text: colors.ink,
      border: colors.line,
      notification: colors.accent,
    },
  };

  return (
    <ThemeProvider value={theme}>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.paper },
        }}
      >
        <Stack.Protected guard={session.status === "signedOut"}>
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="register" />
        </Stack.Protected>
        <Stack.Protected guard={session.status === "signedIn"}>
          <Stack.Screen name="(member)" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <Navigation />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
