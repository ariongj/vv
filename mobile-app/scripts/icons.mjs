// Draws the website's line icons for the app: reads the glyphs of
// app/components/ShellIcon.tsx and writes src/ui/Icon.tsx with the
// react-native-svg elements of the same shapes.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const web = fileURLToPath(new URL("../../app/components/ShellIcon.tsx", import.meta.url));
const app = fileURLToPath(new URL("../src/ui/Icon.tsx", import.meta.url));
const source = readFileSync(web, "utf8");
const open = "const glyphs = {";
const close = "} satisfies Record<string, ReactNode>;";
const start = source.indexOf(open);
const end = source.indexOf(close);
if (start < 0 || end < 0) throw new Error("The glyphs of ShellIcon.tsx were not found.");

const TAGS = {
  path: "Path",
  rect: "Rect",
  circle: "Circle",
  ellipse: "Ellipse",
  line: "Line",
  polyline: "Polyline",
};
const used = new Set();
const body = source
  .slice(start + open.length, end)
  .replace(/<(path|rect|circle|ellipse|line|polyline)\b/g, (_, tag) => {
    used.add(TAGS[tag]);
    return `<${TAGS[tag]}`;
  });

writeFileSync(
  app,
  `// The website's line icons (app/components/ShellIcon.tsx) drawn with react-native-svg: the same glyphs on a 24 unit
// grid with the same stroke, so the app and the site read as one family. Generated from the web file; when a glyph
// changes there, run \`npm run icons\` here. Icons are decorative: the text next to them carries the meaning.

import type { ReactNode } from "react";
import Svg, { ${[...used].sort().join(", ")} } from "react-native-svg";

const glyphs = {${body}} satisfies Record<string, ReactNode>;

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
    >
      {glyphs[name]}
    </Svg>
  );
}
`,
);
