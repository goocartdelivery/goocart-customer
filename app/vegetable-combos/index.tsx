import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { ScreenHeader } from "@/components/ScreenHeader";
import { RemoteImage } from "@/components/RemoteImage";
import { Icon } from "@/components/Icon";
import { GooCartLoader } from "@/components/GooCartLoader";
import { fetchVegetableComboOffers, VegetableComboOffer } from "@/services/ComboOfferService";
import { colors, radius, spacing, typography } from "@/theme";

export default function VegetableCombosScreen() {
  const [offers, setOffers] = useState<VegetableComboOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = () => {
    setLoading(true);
    setError("");
    void fetchVegetableComboOffers()
      .then(setOffers)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load vegetable combos."))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title="Vegetable combos" subtitle="Fresh picks, one fixed combo price" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <View style={styles.introIcon}><Icon name="vegetables" size={22} color={colors.success} /></View>
          <View style={styles.introCopy}>
            <Text style={styles.introTitle}>Build a fresh basket</Text>
            <Text style={styles.introBody}>Choose the number of vegetables shown in each offer. The combo price is confirmed at checkout.</Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.loader}><GooCartLoader compact label="Loading vegetable combos…" /></View>
        ) : error ? (
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>Combos aren’t available right now</Text>
            <Text style={styles.stateBody}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={load} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable>
          </View>
        ) : offers.length === 0 ? (
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>No vegetable combos right now</Text>
            <Text style={styles.stateBody}>Check back soon for fresh offers from Goocart.</Text>
          </View>
        ) : (
          <View style={styles.offerList}>
            {offers.map((offer) => (
              <Pressable
                key={offer.id}
                accessibilityRole="button"
                accessibilityLabel={`${offer.title}, choose ${offer.maxItems} vegetables for ₹${offer.comboPrice}`}
                style={styles.offerCard}
                  onPress={() => router.push({ pathname: "/vegetable-combos/[id]", params: { id: offer.id } })}
              >
                <RemoteImage uri={offer.imageUrl} fallbackLabel={offer.title} fallbackEmoji="🥬" style={styles.offerImage} contentFit="cover" />
                <View style={styles.offerInfo}>
                  <View style={styles.offerTopline}>
                    <Text style={styles.pickBadge}>PICK {offer.maxItems}</Text>
                    <Text style={styles.offerPrice}>₹{offer.comboPrice}</Text>
                  </View>
                  <Text style={styles.offerTitle} numberOfLines={1}>{offer.title}</Text>
                  <Text style={styles.offerSubtitle} numberOfLines={2}>{offer.subtitle || `Choose ${offer.maxItems} fresh vegetables`}</Text>
                  <View style={styles.offerAction}><Text style={styles.offerActionText}>Choose vegetables</Text><Icon name="forward" size={17} color={colors.primary} /></View>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  intro: { flexDirection: "row", gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md },
  introIcon: { width: 42, height: 42, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: "#EAF8EF" },
  introCopy: { flex: 1, gap: 3 },
  introTitle: { ...typography.bodyStrong, color: colors.text },
  introBody: { ...typography.caption, color: colors.muted, lineHeight: 18 },
  offerList: { gap: spacing.md },
  offerCard: { flexDirection: "row", gap: spacing.md, padding: spacing.sm, minHeight: 132, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  offerImage: { width: 108, height: 116, borderRadius: radius.md, backgroundColor: "#F1F3F5" },
  offerInfo: { flex: 1, justifyContent: "center", gap: 5 },
  offerTopline: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  pickBadge: { ...typography.captionStrong, color: colors.success, letterSpacing: 0.5 },
  offerPrice: { ...typography.bodyStrong, color: colors.primary },
  offerTitle: { ...typography.bodyStrong, color: colors.text },
  offerSubtitle: { ...typography.caption, color: colors.muted },
  offerAction: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 2 },
  offerActionText: { ...typography.captionStrong, color: colors.primary },
  loader: { alignItems: "center", paddingVertical: spacing.xl },
  skeleton: { height: 132, borderRadius: radius.lg, backgroundColor: "#F1F3F5" },
  stateCard: { alignItems: "center", borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.xl, gap: spacing.sm },
  stateTitle: { ...typography.bodyStrong, color: colors.text, textAlign: "center" },
  stateBody: { ...typography.body, color: colors.muted, textAlign: "center" },
  retry: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill, backgroundColor: colors.primaryMuted, marginTop: spacing.xs },
  retryText: { ...typography.captionStrong, color: colors.primary },
});
