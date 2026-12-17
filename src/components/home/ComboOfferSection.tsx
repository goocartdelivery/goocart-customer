import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { fetchComboOffers, ComboOffer } from "@/services/ComboOfferService";
import { mediaUrl } from "@/services/mediaUrl";
import { SectionHeader } from "@/components/SectionHeader";
import { colors, radius, spacing, typography } from "@/theme";

/**
 * Horizontal cards for admin-configured Pick-N vegetable combo offers.
 * Shown on the Vegetables home tab, separate from the regular product grid.
 */
export function ComboOfferSection() {
  const [offers, setOffers] = useState<ComboOffer[]>([]);

  const load = useCallback(async () => {
    try {
      const rows = await fetchComboOffers("Vegetables");
      setOffers(rows.filter((offer) => offer.offerOpen !== false && offer.items.length >= offer.maxItems));
    } catch {
      setOffers([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!offers.length) return null;

  return (
    <View style={styles.section}>
      <SectionHeader title="Combo Offer" subtitle="Pick N veggies at one fixed price" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.wrap}>
        {offers.map((offer) => {
          const cover = offer.imageUrl || offer.items.find((item) => item.imageUrl)?.imageUrl || null;
          return (
            <Pressable
              key={offer.id}
              style={styles.card}
              onPress={() => router.push(`/combo/${offer.id}` as never)}
              accessibilityRole="button"
              accessibilityLabel={`Open ${offer.title}`}
            >
              {cover ? (
                <Image source={{ uri: mediaUrl(cover) }} style={styles.image} contentFit="cover" />
              ) : (
                <View style={[styles.image, styles.imageEmpty]}>
                  <Text style={styles.letter}>{(offer.title || "C")[0]}</Text>
                </View>
              )}
              <View style={styles.body}>
                <Text style={styles.badge}>COMBO OFFER</Text>
                <Text style={styles.title} numberOfLines={2}>
                  {offer.title}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  Pick {offer.maxItems} of {offer.items.length} · ₹{Math.round(offer.comboPrice)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm, marginBottom: spacing.md },
  wrap: { gap: 12, paddingHorizontal: spacing.lg },
  card: {
    width: 260,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  image: { width: "100%", height: 120, backgroundColor: colors.muted },
  imageEmpty: { alignItems: "center", justifyContent: "center" },
  letter: { ...typography.h2, color: colors.muted },
  body: { padding: spacing.md, gap: 4 },
  badge: { ...typography.caption, color: colors.success, fontWeight: "700", letterSpacing: 0.6 },
  title: { ...typography.bodyStrong, color: colors.dark },
  meta: { ...typography.caption, color: colors.muted },
});
