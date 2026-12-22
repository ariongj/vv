// The website's line icons (app/components/ShellIcon.tsx) drawn with react-native-svg: the same glyphs on a 24 unit
// grid with the same stroke, so the app and the site read as one family. Generated from the web file; when a glyph
// changes there, run `npm run icons` here. Icons are decorative: the text next to them carries the meaning.

import type { ReactNode } from "react";
import Svg, { Circle, Ellipse, Path, Rect } from "react-native-svg";

const glyphs = {
  home: (
    <>
      <Path d="M3.5 10.5 12 3.5l8.5 7" />
      <Path d="M5.5 9v10.5a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V9" />
    </>
  ),
  calendar: (
    <>
      <Rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <Path d="M8 3v4M16 3v4M3.5 10h17" />
    </>
  ),
  bell: (
    <>
      <Path d="M6 10a6 6 0 0 1 12 0c0 4.5 1.5 6 2 6.5H4c.5-.5 2-2 2-6.5Z" />
      <Path d="M10 19.5a2.1 2.1 0 0 0 4 0" />
    </>
  ),
  lightbulb: (
    <>
      <Path d="M12 3a6 6 0 0 0-3.8 10.6c.8.7 1.3 1.6 1.3 2.6v.3h5v-.3c0-1 .5-1.9 1.3-2.6A6 6 0 0 0 12 3Z" />
      <Path d="M9.5 19h5M10.5 21.5h3" />
    </>
  ),
  ballot: (
    <>
      <Path d="M4 12.5h16v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z" />
      <Path d="M8 12.5v-8a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v8" />
      <Path d="m10 8 1.5 1.5 2.7-2.9" />
    </>
  ),
  heart: (
    <Path d="M12 20c-4.5-3.2-7.5-6.2-7.5-9.7A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 3.5-3 6.5-7.5 9.7Z" />
  ),
  wallet: (
    <>
      <Path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17a1 1 0 0 1 1 1v1.5" />
      <Path d="M4 7.5A2.5 2.5 0 0 0 6.5 10H19a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1H6.5A2.5 2.5 0 0 1 4 17Z" />
      <Path d="M16.2 14.7h.1" strokeWidth="2.5" />
    </>
  ),
  user: (
    <>
      <Circle cx="12" cy="8" r="3.75" />
      <Path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  structure: (
    <>
      <Rect x="9" y="3" width="6" height="5" rx="1" />
      <Rect x="3" y="16" width="6" height="5" rx="1" />
      <Rect x="15" y="16" width="6" height="5" rx="1" />
      <Path d="M12 8v4M6 16v-3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v3" />
    </>
  ),
  clipboard: (
    <>
      <Rect x="5" y="4.5" width="14" height="16.5" rx="2" />
      <Path d="M9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6Z" />
      <Path d="M9 11.5h6M9 15.5h4" />
    </>
  ),
  users: (
    <>
      <Circle cx="9" cy="8.5" r="3.5" />
      <Path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <Path d="M15.5 5.2a3.5 3.5 0 0 1 0 6.6M18 14.3a6.5 6.5 0 0 1 3.5 5.7" />
    </>
  ),
  database: (
    <>
      <Ellipse cx="12" cy="6" rx="7.5" ry="3" />
      <Path d="M4.5 6v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6" />
      <Path d="M4.5 12v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6" />
    </>
  ),
  key: (
    <>
      <Circle cx="8" cy="15.5" r="4.5" />
      <Path d="M11.2 12.3 20 3.5M15.5 8l3 3M18.2 5.3l1.8 1.8" />
    </>
  ),
  banknote: (
    <>
      <Rect x="2.5" y="6" width="19" height="12" rx="2" />
      <Circle cx="12" cy="12" r="2.5" />
      <Path d="M6.2 12h.1M17.7 12h.1" strokeWidth="2.25" />
    </>
  ),
  megaphone: (
    <>
      <Path d="M4 10.5v3a1 1 0 0 0 1 1h2.5L15 19V5L7.5 9.5H5a1 1 0 0 0-1 1Z" />
      <Path d="M18 9.5a4 4 0 0 1 0 5M8 14.5V19h2.5" />
    </>
  ),
  document: (
    <>
      <Path d="M6.5 3H14l4.5 4.5V20a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
      <Path d="M14 3v4.5h4.5M9 12.5h6M9 16.5h4" />
    </>
  ),
  lock: (
    <>
      <Rect x="5" y="10.5" width="14" height="10" rx="2" />
      <Path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2" />
    </>
  ),
  shield: (
    <>
      <Path d="M12 3 5 6v5.5c0 4.3 2.9 8 7 9.5 4.1-1.5 7-5.2 7-9.5V6Z" />
      <Path d="m9.2 12 2 2 3.6-3.8" />
    </>
  ),
  grid: (
    <>
      <Rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
      <Rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
      <Rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
      <Rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
    </>
  ),
  search: (
    <>
      <Circle cx="11" cy="11" r="6.5" />
      <Path d="m20 20-4.3-4.3" />
    </>
  ),
  close: <Path d="M6 6l12 12M18 6 6 18" />,
  globe: (
    <>
      <Circle cx="12" cy="12" r="8.5" />
      <Path d="M3.5 12h17M12 3.5c2.5 2.3 3.8 5.2 3.8 8.5s-1.3 6.2-3.8 8.5c-2.5-2.3-3.8-5.2-3.8-8.5s1.3-6.2 3.8-8.5Z" />
    </>
  ),
  logout: (
    <>
      <Path d="M10 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H10" />
      <Path d="m15 8 4 4-4 4M19 12H9.5" />
    </>
  ),
  chevron: <Path d="m9 6 6 6-6 6" />,
  enter: <Path d="M19 5v7a3 3 0 0 1-3 3H6M9.5 11.5 6 15l3.5 3.5" />,
  dot: <Circle cx="12" cy="12" r="3.5" />,
  check: <Path d="m5 12.5 4.5 4.5L19 7.5" />,
  clock: (
    <>
      <Circle cx="12" cy="12" r="8.5" />
      <Path d="M12 7.5V12l3 2" />
    </>
  ),
  chart: (
    <>
      <Path d="M4 20.5h16" />
      <Rect x="5.5" y="11" width="3.5" height="7" rx="1" />
      <Rect x="10.25" y="5.5" width="3.5" height="12.5" rx="1" />
      <Rect x="15" y="13.5" width="3.5" height="4.5" rx="1" />
    </>
  ),
  download: (
    <>
      <Path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" />
      <Path d="M5 19.5h14" />
    </>
  ),
  pencil: (
    <>
      <Path d="M5 19h3.5L18.7 8.8a2.1 2.1 0 0 0-3-3L5.5 16Z" />
      <Path d="m14.2 7.3 3 3" />
    </>
  ),
  chat: (
    <>
      <Path d="M5 5h14a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1h-7.5L7 20v-3.5H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
      <Path d="M8 9.5h8M8 12.5h5" />
    </>
  ),
  pin: (
    <>
      <Path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <Circle cx="12" cy="10" r="2.5" />
    </>
  ),
  idcard: (
    <>
      <Rect x="3" y="5" width="18" height="14" rx="2" />
      <Circle cx="9" cy="11" r="2.25" />
      <Path d="M5.8 16a3.4 3.4 0 0 1 6.4 0M14.5 10h3.5M14.5 13.5h3.5" />
    </>
  ),
  // The glyphs below are for the staff console: states, actions and the kinds of logged work.
  plus: <Path d="M12 5v14M5 12h14" />,
  alert: (
    <>
      <Circle cx="12" cy="12" r="8.5" />
      <Path d="M12 7.8v4.7M12 16.2h.01" />
    </>
  ),
  info: (
    <>
      <Circle cx="12" cy="12" r="8.5" />
      <Path d="M12 11v5.2M12 7.8h.01" />
    </>
  ),
  minusCircle: (
    <>
      <Circle cx="12" cy="12" r="8.5" />
      <Path d="M8.5 12h7" />
    </>
  ),
  spark: <Path d="M12 4.5 13.7 10.3 19.5 12l-5.8 1.7L12 19.5l-1.7-5.8L4.5 12l5.8-1.7Z" />,
  refresh: (
    <>
      <Path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <Path d="M19.5 4.5v4h-4" />
    </>
  ),
  send: (
    <>
      <Path d="M20.5 3.5 10 14" />
      <Path d="M20.5 3.5 14 20.5l-4-6.5-6.5-4Z" />
    </>
  ),
  eye: (
    <>
      <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <Circle cx="12" cy="12" r="3" />
    </>
  ),
  activity: <Path d="M3 12h4l2.5-6 5 12 2.5-6h4" />,
  copy: (
    <>
      <Rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <Path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" />
    </>
  ),
  inbox: (
    <>
      <Path d="M3.5 13.5 6 5.6a1.5 1.5 0 0 1 1.4-1.1h9.2a1.5 1.5 0 0 1 1.4 1.1l2.5 7.9" />
      <Path d="M3.5 13.5V19a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5v-5.5h-5L14 16h-4l-1.5-2.5Z" />
    </>
  ),
  arrowRight: <Path d="M5 12h14M13 6l6 6-6 6" />,
  ban: (
    <>
      <Circle cx="12" cy="12" r="8.5" />
      <Path d="m6 6 12 12" />
    </>
  ),
  layers: (
    <>
      <Path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8Z" />
      <Path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5" />
    </>
  ),
  mail: (
    <>
      <Rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <Path d="m4 7 8 6 8-6" />
    </>
  ),
  undo: (
    <>
      <Path d="M9 14 4.5 9.5 9 5" />
      <Path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3" />
    </>
  ),
  flag: <Path d="M5.5 21V4M5.5 4h11l-2 4 2 4h-11" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof glyphs;

export function Icon({
  name,
  size = 22,
  color,
  strokeWidth = 1.75,
}: {
  name: IconName;
  size?: number;
  color: string;
  strokeWidth?: number;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ flexShrink: 0 }}
    >
      {glyphs[name]}
    </Svg>
  );
}
