import { useEffect, useState } from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";
import { Image } from "expo-image";
import { colors, typography } from "@/theme";
import { mediaUrl } from "@/services/mediaUrl";
import { reportClientError } from "@/services/ErrorTelemetry";

type Props = {
  uri: unknown;
  fallbackLabel: string;
  fallbackEmoji?: string;
  style?: ViewStyle;
  contentFit?: "cover" | "contain";
  onError?: () => void;
};

// Every remote image goes through here so a missing or broken URL always
// degrades to a branded initial rather than a broken-image icon.
export function RemoteImage({ uri, fallbackLabel, fallbackEmoji, style, contentFit = "cover", onError }: Props) {
  const [failed, setFailed] = useState(false);
  const resolvedUri = mediaUrl(uri);
  const showFallback = !resolvedUri || failed;

  useEffect(() => setFailed(false), [resolvedUri]);

  return (
    <View style={[styles.wrap, style]}>
      {showFallback ? (
        fallbackEmoji ? (
          <View style={styles.fallback}>
            <View style={styles.fallbackBadge}><Text style={styles.fallbackEmoji}>{fallbackEmoji}</Text></View>
          </View>
        ) : (
          <View style={styles.fallback}>
            <Text style={styles.fallbackText}>{fallbackLabel.slice(0, 1).toUpperCase()}</Text>
          </View>
        )
      ) : (
        <Image
          source={{ uri: resolvedUri }}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          transition={220}
          cachePolicy="memory-disk"
          onError={() => {
            setFailed(true);
            // Keep the UI graceful while giving an opt-in telemetry endpoint
            // enough information to identify broken admin media URLs.
            reportClientError(new Error("Remote image failed to load"), "remote-image");
            onError?.();
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: "hidden", backgroundColor: colors.primaryMuted },
  fallback: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryMuted },
  fallbackBadge: { width: "75%", maxWidth: 56, minWidth: 28, aspectRatio: 1, borderRadius: 28, backgroundColor: "rgba(255,255,255,0.8)", alignItems: "center", justifyContent: "center" },
  fallbackEmoji: { fontSize: 24, lineHeight: 30 },
  fallbackText: { ...typography.display, color: colors.primary, opacity: 0.45 },
});
