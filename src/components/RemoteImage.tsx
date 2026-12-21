import { useState } from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";
import { Image } from "expo-image";
import { colors, typography } from "@/theme";
import { mediaUrl } from "@/services/mediaUrl";

type Props = {
  uri: string | null | undefined;
  fallbackLabel: string;
  fallbackEmoji?: string;
  style?: ViewStyle;
  contentFit?: "cover" | "contain";
};

// Every remote image goes through here so a missing or broken URL always
// degrades to a branded initial rather than a broken-image icon.
export function RemoteImage({ uri, fallbackLabel, fallbackEmoji, style, contentFit = "cover" }: Props) {
  const [failed, setFailed] = useState(false);
  const resolvedUri = mediaUrl(uri);
  const showFallback = !resolvedUri || failed;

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
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: "hidden", backgroundColor: colors.primaryMuted },
  fallback: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryMuted },
  fallbackBadge: { width: 56, height: 56, borderRadius: 28, backgroundColor: "rgba(255,255,255,0.8)", alignItems: "center", justifyContent: "center" },
  fallbackEmoji: { fontSize: 32, lineHeight: 38 },
  fallbackText: { ...typography.display, color: colors.primary, opacity: 0.45 },
});
