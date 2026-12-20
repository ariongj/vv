// The participation code of a vote, selectable and with a button that copies it, as
// the website's CopyReference shows it (app/apliko/CopyReference.tsx). The result of
// copying is said in words under the code and read out.

import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";

import { Button, T } from "~/ui/kit";
import { radius, space, useTheme } from "~/ui/theme";

const MONO = Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" });

export function ReceiptCode({ code }: { code: string }) {
  const { colors } = useTheme();
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 4000);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await Clipboard.setStringAsync(code);
      setState("copied");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      AccessibilityInfo.announceForAccessibility("Kodi u kopjua.");
    } catch {
      setState("manual");
    }
  }

  return (
    <View
      style={{
        gap: space.sm,
        padding: space.md,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.line,
        backgroundColor: colors.surface,
      }}
    >
      <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
        Kodi i pjesëmarrjes
      </T>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, flexWrap: "wrap" }}>
        <T
          variant="heading"
          selectable
          style={{ flex: 1, minWidth: 160, fontFamily: MONO, letterSpacing: 0.5 }}
        >
          {code}
        </T>
        <Button
          kind="secondary"
          compact
          icon={state === "copied" ? "check" : "copy"}
          label={state === "copied" ? "U kopjua" : "Kopjo"}
          accessibilityHint={`Kopjon kodin ${code}`}
          onPress={() => void copy()}
        />
      </View>
      <T variant="small" ink={state === "manual" ? "warning" : "muted"}>
        {state === "copied"
          ? "Kodi u kopjua."
          : state === "manual"
            ? "Kopjimi automatik nuk u lejua. Mbaje gishtin mbi kod për ta kopjuar me dorë."
            : "Ruaje nëse do të vërtetosh që ke marrë pjesë."}
      </T>
    </View>
  );
}
