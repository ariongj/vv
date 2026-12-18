import type { ConfigContext, ExpoConfig } from "expo/config";

// The member app of the fictional-data QA deployment. The staff console stays in
// the browser; this app signs members in with an app session of its own.

const DEFAULT_API_URL = "https://mediumseagreen-ferret-808197.hostingersite.com";
const LOGO_RED = "#d71920";

function apiUrl() {
  const value = (process.env.EXPO_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");
  if (!value) return DEFAULT_API_URL;
  if (!/^https:\/\/[^/\s]+$/.test(value) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(value))
    throw new Error("EXPO_PUBLIC_API_URL must be an https origin, or http on localhost for a local preview.");
  return value;
}

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "Anëtari QA",
  slug: "anetari-qa",
  // Above the web shell of ios-app (1.0.0), so TestFlight lists the native app as the newer version.
  version: "1.1.0",
  scheme: "anetari",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  userInterfaceStyle: "automatic",
  backgroundColor: "#f3f5f9",
  ios: {
    bundleIdentifier: process.env.IOS_BUNDLE_ID || "org.example.anetari.qa",
    buildNumber: process.env.IOS_BUILD_NUMBER || "1",
    supportsTablet: true,
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      CFBundleDevelopmentRegion: "sq",
      CFBundleAllowMixedLocalizations: true,
    },
  },
  android: {
    package: process.env.ANDROID_PACKAGE || "org.example.anetari.qa",
    versionCode: Number.parseInt(process.env.ANDROID_VERSION_CODE || "1", 10),
    adaptiveIcon: {
      backgroundColor: LOGO_RED,
      foregroundImage: "./assets/images/android-foreground.png",
      monochromeImage: "./assets/images/android-monochrome.png",
    },
    predictiveBackGestureEnabled: true,
    // Nothing the app does needs more than the network.
    blockedPermissions: [
      "android.permission.RECORD_AUDIO",
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
    ],
  },
  web: {
    favicon: "./assets/images/favicon.png",
    output: "single",
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-web-browser",
    [
      "expo-splash-screen",
      {
        image: "./assets/images/splash.png",
        imageWidth: 160,
        resizeMode: "contain",
        backgroundColor: LOGO_RED,
        dark: { image: "./assets/images/splash.png", backgroundColor: LOGO_RED },
      },
    ],
  ],
  experiments: { typedRoutes: false },
  extra: { apiUrl: apiUrl() },
});
