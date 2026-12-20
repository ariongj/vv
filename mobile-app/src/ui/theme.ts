// The website's colour tokens (app/theme.css) for the app, in light and dark, with
// the same radii and a type scale sized for phones. Screens read colours through
// useTheme() so the phone's appearance setting is followed everywhere.

import { useColorScheme } from "react-native";

export type Palette = {
  ink: string;
  paper: string;
  surface: string;
  raised: string;
  line: string;
  muted: string;
  field: string;
  accent: string;
  accentInk: string;
  onAccent: string;
  softAccent: string;
  logoRed: string;
  inverse: string;
  inverseInk: string;
  inverseMuted: string;
  inverseLine: string;
  accentOnInverse: string;
  successInk: string;
  successSurface: string;
  successLine: string;
  warningInk: string;
  warningSurface: string;
  warningLine: string;
  focus: string;
  scrim: string;
};

const light: Palette = {
  ink: "#141b2d",
  paper: "#f3f5f9",
  surface: "#ffffff",
  raised: "#f7f8fb",
  line: "#e2e6ee",
  muted: "#5c6476",
  field: "#c5ccd9",
  accent: "#d92831",
  accentInk: "#c81e27",
  onAccent: "#ffffff",
  softAccent: "#fceaec",
  logoRed: "#d71920",
  inverse: "#141b2d",
  inverseInk: "#eef1f7",
  inverseMuted: "#a2abbe",
  inverseLine: "#2a3347",
  accentOnInverse: "#ff5c60",
  successInk: "#24643a",
  successSurface: "#e5f2e9",
  successLine: "#9dc4a8",
  warningInk: "#785e11",
  warningSurface: "#f4eac9",
  warningLine: "#d9ad61",
  focus: "#1d5bd8",
  scrim: "rgba(20, 27, 45, 0.45)",
};

const dark: Palette = {
  ink: "#eef1f7",
  paper: "#0f1420",
  surface: "#171e2e",
  raised: "#1d2536",
  line: "#2a3347",
  muted: "#a2abbe",
  field: "#5d6980",
  accent: "#ff5c60",
  accentInk: "#ff5c60",
  onAccent: "#141b2d",
  softAccent: "#34202c",
  logoRed: "#d71920",
  inverse: "#0a0e17",
  inverseInk: "#eef1f7",
  inverseMuted: "#a2abbe",
  inverseLine: "#2a3347",
  accentOnInverse: "#ff5c60",
  successInk: "#9cd8b0",
  successSurface: "#182d29",
  successLine: "#3d6955",
  warningInk: "#e8c176",
  warningSurface: "#30291f",
  warningLine: "#79684f",
  focus: "#8fb4ff",
  scrim: "rgba(0, 0, 0, 0.6)",
};

export const radius = { sm: 6, md: 8, lg: 12, xl: 16, round: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const type = {
  display: { fontSize: 30, lineHeight: 36, fontWeight: "800" as const, letterSpacing: -0.6 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: "800" as const, letterSpacing: -0.3 },
  heading: { fontSize: 17, lineHeight: 23, fontWeight: "700" as const },
  body: { fontSize: 16, lineHeight: 23, fontWeight: "400" as const },
  bodyStrong: { fontSize: 16, lineHeight: 23, fontWeight: "600" as const },
  small: { fontSize: 14, lineHeight: 20, fontWeight: "400" as const },
  smallStrong: { fontSize: 14, lineHeight: 20, fontWeight: "600" as const },
  caption: { fontSize: 12.5, lineHeight: 17, fontWeight: "600" as const, letterSpacing: 0.2 },
};

export type Theme = { dark: boolean; colors: Palette };

export function useTheme(): Theme {
  const scheme = useColorScheme();
  const isDark = scheme === "dark";
  return { dark: isDark, colors: isDark ? dark : light };
}

export type Tone = "neutral" | "success" | "warning" | "accent";

/** The ink, surface and line of a status tone, as the website's badges use them. */
export function toneColors(colors: Palette, tone: Tone) {
  if (tone === "success")
    return { ink: colors.successInk, surface: colors.successSurface, line: colors.successLine };
  if (tone === "warning")
    return { ink: colors.warningInk, surface: colors.warningSurface, line: colors.warningLine };
  if (tone === "accent") return { ink: colors.accentInk, surface: colors.softAccent, line: colors.accent };
  return { ink: colors.muted, surface: colors.raised, line: colors.line };
}
