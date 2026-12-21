import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { RemoteImage } from "@/components/RemoteImage";
import { Icon } from "@/components/Icon";
import { fetchVegetableComboOffers, VegetableComboOffer } from "@/services/ComboOfferService";
import { colors, radius, spacing, typography } from "@/theme";

/** A separate, Admin-fed entry into Pick-N vegetable combos beneath the hero banner. */
export function VegetableComboEntry() {
  const [offer, setOffer] = useState<VegetableComboOffer | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchVegetableComboOffers()
      .then((offers) => { if (active) setOffer(offers[0] ?? null); })
      .catch(() => { if (active) setOffer(null); })
      .finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, []);

  if (!loaded || !offer) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${offer.title}: choose ${offer.maxItems} vegetables for ₹${offer.comboPrice}`}
      onPress={() => router.push("/vegetable-combos/index")}
      style={styles.card}
    >
      <RemoteImage uri={offer.imageUrl} fallbackLabel={offer.title} fallbackEmoji="🥬" style={styles.image} contentFit="cover" />
      <View style={styles.info}>
        <Text style={styles.eyebrow}>FRESH VEGETABLE COMBO</Text>
        <Text style={styles.title} numberOfLines={1}>{offer.title}</Text>
        <Text style={styles.copy} numberOfLines={1}>Pick {offer.maxItems} · Fixed price ₹{offer.comboPrice}</Text>
        <View style={styles.link}><Text style={styles.linkText}>Build your combo</Text><Icon name="forward" size={16} color={colors.primary} /></View>
      </View>
      <View style={styles.arrow}><Icon name="forward" size={20} color={colors.primary} /></View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: spacing.lg, marginBottom: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.sm, borderWidth: 1, borderColor: "#CFE8D5", borderRadius: radius.lg, backgroundColor: "#F3FBF4" },
  image: { width: 66, height: 66, borderRadius: radius.md, backgroundColor: "#E7F3E9" },
  info: { flex: 1, gap: 2 },
  eyebrow: { ...typography.captionStrong, color: colors.success, letterSpacing: 0.5, fontSize: 9 },
  title: { ...typography.bodyStrong, color: colors.text },
  copy: { ...typography.caption, color: colors.muted },
  link: { flexDirection: "row", alignItems: "center", marginTop: 2 },
  linkText: { ...typography.captionStrong, color: colors.primary },
  arrow: { width: 30, alignItems: "center" },
});
