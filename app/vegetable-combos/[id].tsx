import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { ScreenHeader } from "@/components/ScreenHeader";
import { GooCartLoader } from "@/components/GooCartLoader";
import { RemoteImage } from "@/components/RemoteImage";
import { PrimaryButton } from "@/components/PrimaryButton";
import { fetchVegetableComboOffer, VegetableComboOffer } from "@/services/ComboOfferService";
import { storeProductRef, useStoreCartStore } from "@/store/useStoreCartStore";
import { colors, radius, spacing, typography } from "@/theme";
import { confirmAction } from "@/utils/confirm";

export default function VegetableComboDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const addComboOffer = useStoreCartStore((state) => state.addComboOffer);
  const cartItems = useStoreCartStore((state) => state.items);
  const clearCart = useStoreCartStore((state) => state.clear);
  const [offer, setOffer] = useState<VegetableComboOffer | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    if (!id) {
      setError("This combo link is incomplete.");
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    void fetchVegetableComboOffer(String(id))
      .then((data) => { if (active) setOffer(data); })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : "This combo is unavailable."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const selectedItems = useMemo(
    () => offer?.items.filter((item) => selectedIds.includes(item.productId)) ?? [],
    [offer, selectedIds],
  );
  const selectedGross = selectedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const selectedVendorIds = new Set(selectedItems.map((item) => item.vendorId).filter(Boolean));
  const complete = Boolean(offer && selectedIds.length === offer.maxItems && selectedVendorIds.size === 1);
  const canFillFromOneStore = Boolean(offer && Object.values(offer.items.reduce<Record<string, number>>((counts, item) => {
    if (item.vendorId) counts[item.vendorId] = (counts[item.vendorId] ?? 0) + 1;
    return counts;
  }, {})).some((count) => count >= offer.maxItems));

  const toggle = (productId: string) => {
    if (!offer) return;
    const nextItem = offer.items.find((item) => item.productId === productId);
    if (!nextItem) return;
    if (!selectedIds.includes(productId) && selectedItems.some((item) => item.vendorId !== nextItem.vendorId)) {
      Alert.alert("Choose one store", "All vegetables in a combo must come from the same store. Remove the current selection before choosing from another store.");
      return;
    }
    setSelectedIds((current) => {
      if (current.includes(productId)) return current.filter((idValue) => idValue !== productId);
      if (current.length >= offer.maxItems) return current;
      return [...current, productId];
    });
  };

  const addToCart = () => {
    if (!offer || !complete) return;
    const comboVendorId = selectedItems[0]?.vendorId;
    const lines = selectedItems.map((item) => {
      const variant = item.variants.find((value) => value.key === item.variantKey);
      return {
        quantity: item.quantity,
        product: storeProductRef({
          id: item.productId,
          vendorId: item.vendorId,
          vendorName: item.vendorName,
          service: "VEGETABLES",
          name: item.name,
          imageUrl: item.imageUrl,
          price: item.price,
          variantId: item.variantKey || undefined,
          variantName: variant?.name,
          unit: item.unit || variant?.unit || undefined,
          prescriptionRequired: item.prescriptionRequired,
        }),
      };
    });
    const commit = () => {
      addComboOffer(offer.id, offer.maxItems, offer.comboPrice, lines);
      Alert.alert("Combo added", `${offer.title} is in your store cart. Stock and price will be checked again at checkout.`, [
        { text: "Keep browsing", style: "cancel" },
        { text: "View cart", onPress: () => router.push("/(tabs)/cart") },
      ]);
    };
    if (cartItems.some((item) => item.vendorId && item.vendorId !== comboVendorId)) {
      confirmAction("Different store", "Your cart contains items from another store. Would you like to replace your current cart?", () => { clearCart(); commit(); }, "Replace Cart", "Keep Current Cart");
      return;
    }
    commit();
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={offer?.title ?? "Vegetable combo"} subtitle={offer ? `Choose ${offer.maxItems} vegetables` : undefined} />
      {loading ? (
        <View style={styles.center}><GooCartLoader compact label="Loading this vegetable combo…" /></View>
      ) : error || !offer ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Combo unavailable</Text>
          <Text style={styles.errorCopy}>{error || "This offer may have ended or sold out."}</Text>
          <Pressable onPress={() => router.back()} style={styles.backToOffers}><Text style={styles.backToOffersText}>Back to combos</Text></Pressable>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 118 + insets.bottom }]} showsVerticalScrollIndicator={false}>
            {offer.imageUrl ? <RemoteImage uri={offer.imageUrl} fallbackLabel={offer.title} fallbackEmoji="🥬" style={styles.hero} contentFit="cover" /> : null}
            <View style={styles.summary}>
              <View style={styles.summaryHeader}>
                <View style={styles.summaryCopy}>
                  <Text style={styles.title}>{offer.title}</Text>
                  <Text style={styles.subtitle}>{offer.subtitle || `Pick ${offer.maxItems} vegetables from the list below.`}</Text>
                </View>
                <Text style={styles.price}>₹{offer.comboPrice}</Text>
              </View>
              <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.min(100, selectedIds.length / Math.max(offer.maxItems, 1) * 100)}%` }]} /></View>
              <Text style={styles.progressText}>{selectedIds.length} of {offer.maxItems} selected</Text>
              {!canFillFromOneStore ? <Text style={styles.errorCopy}>This offer mixes stores and cannot be completed as one order. Please ask the store to correct the combo.</Text> : null}
              {complete ? <Text style={styles.savings}>Selected items ₹{Math.round(selectedGross)} · combo ₹{offer.comboPrice} · save ₹{Math.max(0, Math.round(selectedGross - offer.comboPrice))}</Text> : null}
            </View>

            <View style={styles.listHeader}>
              <Text style={styles.sectionTitle}>Choose your vegetables</Text>
              <Text style={styles.sectionHint}>One of each selected item</Text>
            </View>
            {offer.items.map((item) => {
              const selected = selectedIds.includes(item.productId);
              const full = !selected && selectedIds.length >= offer.maxItems;
              const variant = item.variants.find((value) => value.key === item.variantKey);
              return (
                <Pressable
                  key={item.productId}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected, disabled: full }}
                  accessibilityLabel={`${item.name}, ${item.quantity} ${item.unit || variant?.unit || "units"}, ₹${Math.round(item.price * item.quantity)}`}
                  onPress={() => toggle(item.productId)}
                  style={[styles.itemCard, selected && styles.itemSelected, full && styles.itemDisabled]}
                >
                  <RemoteImage uri={item.imageUrl} fallbackLabel={item.name} fallbackEmoji="🥬" style={styles.itemImage} contentFit="cover" />
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
                    <Text style={styles.itemMeta} numberOfLines={1}>{item.vendorName || "Store"}</Text>
                    <Text style={styles.itemMeta}>{item.quantity} × {item.unit || variant?.unit || "unit"} · ₹{item.price} each</Text>
                    <Text style={styles.itemLinePrice}>₹{Math.round(item.price * item.quantity)}</Text>
                  </View>
                  <View style={[styles.checkbox, selected && styles.checkboxSelected]}>{selected ? <Text style={styles.checkmark}>✓</Text> : null}</View>
                </Pressable>
              );
            })}
            <Text style={styles.checkoutNote}>Stock and the final payable amount are checked by Goocart when you place the order.</Text>
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
            <View style={styles.footerSummary}>
              <Text style={styles.footerTitle}>{complete ? `₹${offer.comboPrice}` : `${selectedIds.length}/${offer.maxItems}`}</Text>
              <Text style={styles.footerHint}>{complete ? "Fixed combo price" : `Choose ${Math.max(0, offer.maxItems - selectedIds.length)} more`}</Text>
            </View>
            <PrimaryButton label="Add combo to cart" onPress={addToCart} disabled={!complete} />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.sm },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: spacing.xl, gap: spacing.md },
  skeleton: { width: "100%", height: 170, borderRadius: radius.lg, backgroundColor: "#F1F3F5" },
  skeletonRow: { width: "100%", height: 98, borderRadius: radius.lg, backgroundColor: "#F1F3F5" },
  hero: { height: 180, borderRadius: radius.lg, backgroundColor: "#F1F3F5" },
  summary: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  summaryHeader: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  summaryCopy: { flex: 1, gap: 4 },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.body, color: colors.muted },
  price: { ...typography.h2, color: colors.primary },
  progressTrack: { height: 7, backgroundColor: "#F1F3F5", borderRadius: radius.pill, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: colors.success, borderRadius: radius.pill },
  progressText: { ...typography.captionStrong, color: colors.text },
  savings: { ...typography.captionStrong, color: colors.success },
  listHeader: { marginTop: spacing.md, marginBottom: spacing.xs, gap: 2 },
  sectionTitle: { ...typography.h2, color: colors.text },
  sectionHint: { ...typography.caption, color: colors.muted },
  itemCard: { minHeight: 94, flexDirection: "row", alignItems: "center", padding: spacing.sm, gap: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  itemSelected: { borderColor: colors.success, backgroundColor: "#F1FBF4" },
  itemDisabled: { opacity: 0.5 },
  itemImage: { width: 70, height: 70, borderRadius: radius.sm, backgroundColor: "#F1F3F5" },
  itemInfo: { flex: 1, gap: 2 },
  itemName: { ...typography.bodyStrong, color: colors.text },
  itemMeta: { ...typography.caption, color: colors.muted },
  itemLinePrice: { ...typography.captionStrong, color: colors.text },
  checkbox: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  checkboxSelected: { borderColor: colors.success, backgroundColor: colors.success },
  checkmark: { ...typography.captionStrong, color: colors.white },
  checkoutNote: { ...typography.caption, color: colors.muted, marginTop: spacing.sm },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.surface },
  footerSummary: { minWidth: 88 },
  footerTitle: { ...typography.bodyStrong, color: colors.text },
  footerHint: { ...typography.caption, color: colors.muted },
  errorTitle: { ...typography.h2, color: colors.text, textAlign: "center" },
  errorCopy: { ...typography.body, color: colors.muted, textAlign: "center" },
  backToOffers: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill, backgroundColor: colors.primaryMuted },
  backToOffersText: { ...typography.captionStrong, color: colors.primary },
});
