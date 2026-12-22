// The website's illustrations (public/illustrations) at phone size. Pictures are
// decorative: the words beside them carry the meaning, so screen readers skip them.

import { Image } from "expo-image";
import type { StyleProp, ViewStyle } from "react-native";
import { View } from "react-native";

import { radius, useTheme } from "./theme";

const PICTURES = {
  takimi: require("../../assets/illustrations/takimi.webp"),
  vullnetaret: require("../../assets/illustrations/vullnetaret.webp"),
  stenda: require("../../assets/illustrations/stenda.webp"),
  qendra: require("../../assets/illustrations/qendra.webp"),
  kuvendi: require("../../assets/illustrations/kuvendi.webp"),
  njoftimet: require("../../assets/illustrations/njoftimet.webp"),
  punetoria: require("../../assets/illustrations/punetoria.webp"),
  mbremja: require("../../assets/illustrations/mbremja.webp"),
  aplikimi: require("../../assets/illustrations/aplikimi.webp"),
  votimi: require("../../assets/illustrations/votimi.webp"),
  ideja: require("../../assets/illustrations/ideja.webp"),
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
