import { Alert, Platform } from "react-native";

/** Cross-platform confirm — Alert.alert is unreliable on web. */
export function confirmAction(title: string, message: string, onConfirm: () => void, confirmLabel = "OK") {
  if (Platform.OS === "web") {
    const ok = typeof window !== "undefined" && window.confirm(`${title}\n\n${message}`);
    if (ok) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: confirmLabel, style: "destructive", onPress: onConfirm },
  ]);
}
