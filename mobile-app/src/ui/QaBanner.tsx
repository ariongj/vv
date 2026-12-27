import { View } from "react-native";

import { Icon } from "./Icon";
import { T } from "./kit";
import { radius, space, useTheme } from "./theme";

/** The line every screen of the concept carries: test data only. */
export function QaBanner() {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel="Mjedis QA. Pa të dhëna reale."
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space.sm,
        alignSelf: "flex-start",
        paddingHorizontal: space.md,
        paddingVertical: 6,
        borderRadius: radius.round,
        backgroundColor: colors.warningSurface,
        borderColor: colors.warningLine,
        borderWidth: 1,
      }}
    >
      <Icon name="shield" size={14} color={colors.warningInk} strokeWidth={2} />
      <T variant="caption" ink="warning" style={{ flexShrink: 1 }}>
        Mjedis QA · Pa të dhëna reale
      </T>
    </View>
  );
}
