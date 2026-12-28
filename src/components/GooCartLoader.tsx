import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet, Text, View } from "react-native";
import { colors, spacing, typography } from "@/theme";

type Props = {
  label?: string;
  compact?: boolean;
};

/** Branded startup loader shared by the app entry screen and future blocking loads. */
export function GooCartLoader({ label = "Getting everything ready", compact = false }: Props) {
  const pulse = useRef(new Animated.Value(0.94)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0.18)).current;
  const native = Platform.OS !== "web";

  useEffect(() => {
    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.out(Easing.ease), useNativeDriver: native }),
        Animated.timing(pulse, { toValue: 0.94, duration: 900, easing: Easing.in(Easing.ease), useNativeDriver: native }),
      ]),
    );
    const ringAnimation = Animated.loop(
      Animated.timing(ring, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: native }),
    );
    const progressAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, { toValue: 0.92, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
        Animated.timing(progress, { toValue: 0.18, duration: 500, easing: Easing.in(Easing.ease), useNativeDriver: false }),
      ]),
    );
    pulseAnimation.start();
    ringAnimation.start();
    progressAnimation.start();
    return () => {
      pulseAnimation.stop();
      ringAnimation.stop();
      progressAnimation.stop();
    };
  }, [native, progress, pulse, ring]);

  const rotate = ring.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  return (
    <View style={styles.container} accessibilityRole="progressbar" accessibilityLabel={label}>
      <Animated.View style={[styles.logoWrap, compact && styles.logoWrapCompact, { transform: [{ scale: pulse }] }]}> 
        <Animated.View style={[styles.orbit, compact && styles.orbitCompact, { transform: [{ rotate }] }]}>
          <View style={styles.orbitDot} />
        </Animated.View>
        <View style={[styles.logoCard, compact && styles.logoCardCompact]}>
          <Animated.Image
            source={require("../../assets/images/logo-full.png")}
            resizeMode="contain"
            style={[styles.logo, compact && styles.logoCompact]}
            accessibilityLabel="Goocart"
          />
        </View>
      </Animated.View>
      <View style={styles.copy}>
        <Text style={[styles.label, compact && styles.labelCompact]}>{label}</Text>
        {!compact ? <Text style={styles.subLabel}>Fresh, fast and local</Text> : null}
      </View>
      <View style={[styles.track, compact && styles.trackCompact]}>
        <Animated.View style={[styles.progress, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ["18%", "92%"] }) }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "center", justifyContent: "center", gap: spacing.md },
  logoWrap: { width: 176, height: 132, borderRadius: 42, backgroundColor: "transparent", alignItems: "center", justifyContent: "center" },
  logoWrapCompact: { width: 132, height: 96, borderRadius: 30 },
  orbit: { position: "absolute", width: 142, height: 142, borderRadius: 71, borderWidth: 2, borderColor: colors.primaryMuted, borderTopColor: colors.primary },
  orbitCompact: { width: 104, height: 104, borderRadius: 52 },
  orbitDot: { position: "absolute", top: -5, left: "50%", width: 10, height: 10, marginLeft: -5, borderRadius: 5, backgroundColor: colors.primary },
  logoCard: { width: 148, height: 54, borderRadius: 17, backgroundColor: "transparent", alignItems: "center", justifyContent: "center" },
  logoCardCompact: { width: 112, height: 42, borderRadius: 13, backgroundColor: "transparent" },
  logo: { width: 126, height: 28 },
  logoCompact: { width: 94, height: 21 },
  copy: { alignItems: "center", gap: 3 },
  label: { ...typography.bodyStrong, color: colors.text, fontSize: 14 },
  labelCompact: { ...typography.captionStrong, fontSize: 12 },
  subLabel: { ...typography.caption, color: colors.muted, fontSize: 11 },
  track: { width: 166, height: 4, borderRadius: 2, overflow: "hidden", backgroundColor: colors.primaryMuted },
  trackCompact: { width: 130, height: 3 },
  progress: { width: "100%", height: "100%", borderRadius: 2, backgroundColor: colors.primary },
});
