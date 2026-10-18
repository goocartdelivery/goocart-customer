import { useEffect, useMemo } from "react";
import { Animated, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { colors, radius, spacing } from "@/theme";

export function SkeletonBlock({ width, height, style }: { width: number | `${number}%`; height: number; style?: object }) {
  // useMemo (not useRef().current) keeps the Animated.Value stable without
  // reading a ref during render.
  const opacity = useMemo(() => new Animated.Value(0.4), []);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.9, duration: 550, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.4, duration: 550, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return <Animated.View style={[{ width, height, borderRadius: radius.sm, backgroundColor: colors.border, opacity }, style]} />;
}

export function RestaurantCardSkeleton() {
  return (
    <View style={styles.card}>
      <SkeletonBlock width="100%" height={150} style={styles.top} />
      <View style={{ padding: 12, gap: 8 }}>
        <SkeletonBlock width="70%" height={14} />
        <SkeletonBlock width="50%" height={11} />
        <SkeletonBlock width="40%" height={11} />
      </View>
    </View>
  );
}

/** Search results list placeholder (restaurant / dish rows). */
export function SearchResultsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <View style={styles.searchFeed}>
      <SkeletonBlock width="35%" height={12} style={{ marginBottom: 4 }} />
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.searchRow}>
          <SkeletonBlock width={52} height={52} style={{ borderRadius: radius.sm }} />
          <View style={{ flex: 1, gap: 8 }}>
            <SkeletonBlock width="70%" height={14} />
            <SkeletonBlock width="45%" height={11} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Hero banner placeholder — categories sit between this and HomeFeedSkeleton. */
export function HomeBannerSkeleton() {
  const { width } = useWindowDimensions();
  const bannerHeight = Math.round(width * 0.46);
  return <SkeletonBlock width="100%" height={bannerHeight} style={styles.banner} />;
}

/** Recommended + popular placeholders (below the category strip). */
export function HomeFeedSkeleton() {
  return (
    <View style={styles.feed}>
      <View style={styles.sectionPad}>
        <SkeletonBlock width="55%" height={18} />
        <SkeletonBlock width="35%" height={12} style={{ marginTop: 8 }} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={styles.recCard}>
              <SkeletonBlock width="100%" height={92} />
              <View style={{ padding: 10, gap: 8 }}>
                <SkeletonBlock width="80%" height={12} />
                <SkeletonBlock width="40%" height={12} />
              </View>
            </View>
          ))}
        </ScrollView>
      </View>
      <View style={styles.sectionPad}>
        <View style={styles.popularHeader}>
          <SkeletonBlock width="45%" height={18} />
          <SkeletonBlock width={72} height={30} style={{ borderRadius: radius.pill }} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
          {[1, 2, 3].map((i) => (
            <RestaurantCardSkeleton key={i} />
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: 260, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: "hidden", backgroundColor: colors.surface },
  top: { borderRadius: 0 },
  feed: { gap: spacing.md },
  banner: { borderRadius: 0, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  sectionPad: { gap: spacing.sm, paddingTop: spacing.md },
  hScroll: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  recCard: {
    width: 148,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  popularHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
  },
  searchFeed: { gap: spacing.md, paddingTop: spacing.sm },
  searchRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: 4 },
});