import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SkeletonBlock } from "@/components/SkeletonBlock";
import { HomeCategory } from "@/constants/serviceHome";
import { colors, radius, spacing, typography } from "@/theme";
import { RemoteImage } from "@/components/RemoteImage";

type Props = {
  categories: HomeCategory[];
  loading: boolean;
  onSelectCategory?: (c: HomeCategory) => void;
  selectedKey?: string | null;
  accentColor?: string;
  accentMutedColor?: string;
};

const GUTTER = spacing.sm;
const H_PAD = spacing.lg;
const TARGET_HEIGHT = 92;
const TARGET_CARD_WIDTH = 70;

export function GroceryCategoryGrid({ categories, loading, onSelectCategory, selectedKey, accentColor = colors.primary, accentMutedColor = colors.primaryMuted }: Props) {
  const { width } = useWindowDimensions();
  const usable = Math.max(0, width - H_PAD * 2);
  const cols = Math.max(4, Math.floor((usable + GUTTER) / (TARGET_CARD_WIDTH + GUTTER)));
  const cardWidth = Math.floor((usable - GUTTER * (cols - 1)) / cols);

  if (loading) {
    const items = Array.from({ length: 8 });
    return (
      <View style={styles.wrap}>
        <Text style={styles.title}>Shop by Category</Text>
        <View style={[styles.grid, { paddingHorizontal: H_PAD }]}>
          {items.map((_, i) => (
            <View key={i} style={{ width: cardWidth, height: TARGET_HEIGHT, marginBottom: GUTTER }}>
              <SkeletonBlock width="100%" height={TARGET_HEIGHT} />
            </View>
          ))}
        </View>
      </View>
    );
  }

  if (categories.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Shop by Category</Text>
      <View style={[styles.grid, { paddingHorizontal: H_PAD }]}>
        {categories.map((c) => {
          const bg = c.accent || colors.surface;
          return (
            <Pressable
              key={c.key}
              onPress={() => onSelectCategory?.(c)}
              accessibilityRole="button"
              accessibilityLabel={`Shop ${c.label}`}
              style={({ pressed }) => [
                styles.card,
                { width: cardWidth, height: TARGET_HEIGHT, backgroundColor: bg, marginBottom: GUTTER },
                selectedKey === c.key && { borderColor: accentColor, borderWidth: 2, backgroundColor: accentMutedColor, elevation: 3 },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.iconWrap}>
                {c.imageUrl ? (
                  <RemoteImage uri={c.imageUrl} fallbackLabel={c.label} style={styles.catImage} />
                ) : c.image ? (
                  <Image source={c.image} style={styles.catImage} resizeMode="contain" />
                ) : (
                  <Text style={styles.emoji}>{c.emoji ?? "🛒"}</Text>
                )}
              </View>
              <Text style={styles.label} numberOfLines={2}>
                {c.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  title: {
    ...typography.h2,
    fontSize: 18,
    paddingHorizontal: H_PAD,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: GUTTER,
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "#E8E3DE",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    gap: 3,
  },
  pressed: { opacity: 0.88, transform: [{ scale: 0.98 }] },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.78)",
  },
  catImage: { width: 38, height: 38 },
  emoji: { fontSize: 23, lineHeight: 27 },
  label: {
    ...typography.captionStrong,
    color: colors.dark,
    fontSize: 10,
    textAlign: "center",
    lineHeight: 12,
  },
});
