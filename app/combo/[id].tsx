import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { ScreenHeader } from "@/components/ScreenHeader";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonBlock } from "@/components/SkeletonBlock";
import { fetchComboOffer, ComboOffer, ComboOfferItem } from "@/services/ComboOfferService";
import { mediaUrl } from "@/services/mediaUrl";
import { storeProductRef, useStoreCartStore } from "@/store/useStoreCartStore";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { colors, radius, spacing, typography } from "@/theme";

/**
 * Pick-N vegetable combo builder. Customer must select exactly maxItems
 * products from the admin-configured pool, then add the pack at comboPrice.
 */
export default function ComboOfferScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const cardWidth = Math.floor((Math.min(width, 720) - spacing.lg * 2 - spacing.md) / 2);

  const [offer, setOffer] = useState<ComboOffer | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [toast, setToast] = useState("");

  const addComboPack = useStoreCartStore((s) => s.addComboPack);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError("");
    try {
      const data = await fetchComboOffer(id);
      setOffer(data);
      useActiveServiceStore.getState().setActive("VEGETABLES");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this combo offer.");
      setOffer(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const maxItems = offer?.maxItems ?? 0;
  const comboPrice = Number(offer?.comboPrice ?? 0);
  const complete = selectedIds.length === maxItems && maxItems > 0;
  const selectedItems = useMemo(
    () => (offer?.items ?? []).filter((item) => selectedIds.includes(item.productId)),
    [offer, selectedIds],
  );
  const estimate = selectedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const savings = Math.max(0, estimate - comboPrice);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(""), 2200);
  }, []);

  const toggle = (item: ComboOfferItem) => {
    if (selectedIds.includes(item.productId)) {
      setSelectedIds((current) => current.filter((productId) => productId !== item.productId));
      return;
    }
    if (selectedIds.length >= maxItems) {
      showToast(`This combo allows ${maxItems} items.`);
      return;
    }
    setSelectedIds((current) => [...current, item.productId]);
  };

  const addToCart = () => {
    if (!offer || !complete) return;
    addComboPack(
      selectedItems.map((item) =>
        storeProductRef({
          id: item.productId,
          service: "Vegetables",
          name: item.name,
          imageUrl: item.imageUrl,
          price: item.price,
          quantity: item.quantity,
          unit: item.unit || null,
          category: item.category ?? null,
          prescriptionRequired: item.prescriptionRequired,
          ...(item.variantKey
            ? {
                variantId: item.variantKey,
                variantName: item.variants?.find((v) => v.key === item.variantKey)?.name,
                unit: item.unit || item.variants?.find((v) => v.key === item.variantKey)?.unit || null,
              }
            : {}),
        }),
      ),
      offer.id,
      comboPrice,
      { maxItems: offer.maxItems, comboOfferId: offer.id },
    );
    showToast(`${offer.maxItems} items added to your cart.`);
    router.push("/(tabs)/cart");
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={offer?.title || "Combo Offer"} />
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <View style={styles.grid}>
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBlock key={i} width={cardWidth} height={cardWidth + 72} style={{ borderRadius: radius.md }} />
            ))}
          </View>
        ) : error ? (
          <EmptyState icon="grocery" title="Combo unavailable" copy={error} />
        ) : !offer?.items.length ? (
          <EmptyState icon="grocery" title="No items left" copy="Everything in this combo is unavailable right now." />
        ) : (
          <>
            {offer.subtitle ? <Text style={styles.subtitle}>{offer.subtitle}</Text> : null}
            <View style={styles.summary}>
              <View style={styles.progressRow}>
                <Text style={styles.summaryTitle}>Build your combo</Text>
                <Text style={styles.progress}>
                  {selectedIds.length}/{maxItems}
                </Text>
              </View>
              <Text style={styles.hint}>
                Pick exactly {maxItems} vegetables. Price is fixed at ₹{Math.round(comboPrice)}.
              </Text>
              <View style={styles.priceRow}>
                <Text style={styles.meta}>Combo price</Text>
                <Text style={styles.amount}>₹{Math.round(comboPrice)}</Text>
              </View>
              {selectedIds.length > 0 ? (
                <Text style={styles.hint}>
                  Estimate ₹{Math.round(estimate)}
                  {savings > 0 ? ` · Save ₹${Math.round(savings)}` : ""}
                </Text>
              ) : null}
              {offer.items.length < maxItems ? (
                <Text style={styles.error}>This offer currently has only {offer.items.length} vegetables in stock.</Text>
              ) : null}
            </View>

            <View style={styles.grid}>
              {offer.items.map((item) => {
                const selected = selectedIds.includes(item.productId);
                return (
                  <View key={item.productId} style={[styles.card, { width: cardWidth }]}>
                    <Pressable onPress={() => toggle(item)} accessibilityRole="button">
                      {item.imageUrl ? (
                        <Image
                          source={{ uri: mediaUrl(item.imageUrl) }}
                          style={[styles.image, { width: cardWidth, height: cardWidth * 0.75 }]}
                          contentFit="cover"
                        />
                      ) : (
                        <View style={[styles.image, styles.imageEmpty, { width: cardWidth, height: cardWidth * 0.75 }]}>
                          <Text style={styles.letter}>{(item.name || "?")[0]}</Text>
                        </View>
                      )}
                      <Text style={styles.name} numberOfLines={2}>
                        {item.name}
                      </Text>
                      <Text style={styles.itemMeta}>
                        ₹{Math.round(item.price)}
                        {item.unit ? ` · ${item.unit}` : ""} · qty {item.quantity}
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[styles.selectBtn, selected && styles.selectBtnOn]}
                      onPress={() => toggle(item)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                    >
                      <Text style={styles.selectText}>{selected ? "✓ Selected" : "Select"}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>

      {offer && !loading && !error ? (
        <View style={styles.footer}>
          <View style={styles.footerText}>
            <Text style={styles.footerTitle}>
              {complete ? `Combo · ₹${Math.round(comboPrice)}` : `${selectedIds.length} of ${maxItems} selected`}
            </Text>
            <Text style={styles.footerSub}>{complete ? "Ready to add" : `Select ${maxItems - selectedIds.length} more`}</Text>
          </View>
          <Pressable
            style={[styles.continue, (!complete || offer.items.length < maxItems) && styles.continueDisabled]}
            disabled={!complete || offer.items.length < maxItems}
            onPress={addToCart}
            accessibilityRole="button"
          >
            <Text style={styles.continueText}>Add combo to cart</Text>
          </Pressable>
        </View>
      ) : null}

      {toast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 120, gap: spacing.md },
  subtitle: { ...typography.body, color: colors.muted },
  summary: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  progressRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  summaryTitle: { ...typography.bodyStrong, color: colors.dark },
  progress: { ...typography.bodyStrong, color: colors.success },
  hint: { ...typography.caption, color: colors.muted },
  priceRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  meta: { ...typography.caption, color: colors.muted },
  amount: { ...typography.h3, color: colors.dark },
  error: { ...typography.caption, color: colors.error },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingBottom: spacing.sm,
  },
  image: { backgroundColor: colors.border },
  imageEmpty: { alignItems: "center", justifyContent: "center" },
  letter: { ...typography.h2, color: colors.muted },
  name: { ...typography.bodyStrong, color: colors.dark, paddingHorizontal: spacing.sm, marginTop: spacing.sm },
  itemMeta: { ...typography.caption, color: colors.muted, paddingHorizontal: spacing.sm, marginTop: 2 },
  selectBtn: {
    marginHorizontal: spacing.sm,
    marginTop: spacing.sm,
    backgroundColor: colors.dark,
    borderRadius: radius.sm,
    alignItems: "center",
    paddingVertical: 8,
  },
  selectBtnOn: { backgroundColor: colors.success },
  selectText: { ...typography.caption, color: colors.surface, fontWeight: "700" },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  footerText: { flex: 1 },
  footerTitle: { ...typography.bodyStrong, color: colors.dark },
  footerSub: { ...typography.caption, color: colors.muted },
  continue: {
    backgroundColor: colors.success,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
  },
  continueDisabled: { opacity: 0.45 },
  continueText: { ...typography.bodyStrong, color: colors.surface },
  toast: {
    position: "absolute",
    alignSelf: "center",
    bottom: 100,
    backgroundColor: colors.dark,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  toastText: { ...typography.caption, color: colors.surface },
});
