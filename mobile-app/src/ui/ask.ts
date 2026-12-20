// A question before something that cannot be undone or that throws text away: the
// phone's own dialog, and the browser's in the web build used for previews, where
// React Native has no dialog of its own.

import { Alert, Platform } from "react-native";

export function ask(
  title: string,
  body: string,
  labels: { confirm: string; cancel: string; destructive?: boolean },
  onConfirm: () => void,
) {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && window.confirm(`${title}\n\n${body}`)) onConfirm();
    return;
  }
  Alert.alert(
    title,
    body,
    [
      { text: labels.cancel, style: "cancel" },
      { text: labels.confirm, style: labels.destructive ? "destructive" : "default", onPress: onConfirm },
    ],
    { cancelable: true },
  );
}
