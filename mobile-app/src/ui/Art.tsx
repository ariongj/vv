// The website's photographs (public/photos, sources in docs/PHOTOS.md) at phone size. Pictures are
// decorative: the words beside them carry the meaning, so screen readers skip them.

import { Image } from "expo-image";
import type { StyleProp, ViewStyle } from "react-native";
import { View } from "react-native";

import { radius, useTheme } from "./theme";

const PICTURES = {
  takimi: require("../../assets/photos/takimi.webp"),
  vullnetaret: require("../../assets/photos/vullnetaret.webp"),
  stenda: require("../../assets/photos/stenda.webp"),
  qendra: require("../../assets/photos/qendra.webp"),
  kuvendi: require("../../assets/photos/kuvendi.webp"),
  njoftimet: require("../../assets/photos/njoftimet.webp"),
  punetoria: require("../../assets/photos/punetoria.webp"),
  mbremja: require("../../assets/photos/mbremja.webp"),
  aplikimi: require("../../assets/photos/aplikimi.webp"),
  votimi: require("../../assets/photos/votimi.webp"),
  ideja: require("../../assets/photos/ideja.webp"),
} as const;

export type ArtName = keyof typeof PICTURES;

function fold(text: string) {
  return text.toLocaleLowerCase("sq").replace(/ë/g, "e").replace(/ç/g, "c");
}

// The same rules as eventArt in app/components/Art.tsx: events carry no kind, so the
// picture is chosen from words in the title; the first rule that matches wins.
const EVENT_RULES: readonly (readonly [RegExp, ArtName])[] = [
  [/punetori|trajnim|kurs|seminar/, "punetoria"],
  [/mbremje|feste|darke|koktej|shoqeror/, "mbremja"],
  [/pastrim|park|gjelber|mbjell|peme|ambient/, "vullnetaret"],
  [/kuvend|asamble|konference|zgjedhje|votim|forum|takim i hapur/, "kuvendi"],
  [/vullnetar|stende|terren|shperndarje/, "stenda"],
  [/konsultim|\bide(?:ja|te)?\b|propozim|debat/, "ideja"],
];

export function eventArt(title: string): ArtName {
  const folded = fold(title);
  for (const [pattern, name] of EVENT_RULES) if (pattern.test(folded)) return name;
  return "takimi";
}

export function Art({
  name,
  height,
  aspectRatio = 16 / 9,
  rounded = radius.xl,
  style,
}: {
  name: ArtName;
  height?: number;
  aspectRatio?: number;
  rounded?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        { borderRadius: rounded, overflow: "hidden", backgroundColor: colors.raised },
        height ? { height } : { aspectRatio },
        style,
      ]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Image
        source={PICTURES[name]}
        style={{ width: "100%", height: "100%" }}
        contentFit="cover"
        transition={160}
        accessible={false}
      />
    </View>
  );
}
