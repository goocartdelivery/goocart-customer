import { useEffect, useRef, useState } from "react";
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { RemoteImage } from "@/components/RemoteImage";
import { Icon } from "@/components/Icon";
import { HOME_RAW_CATEGORIES, serviceConfig } from "@/constants/serviceHome";
import { ServiceType } from "@/types";
import { useProductDetailStore } from "@/store/useProductDetailStore";
import { useServiceFavorites, useServiceHomeStore } from "@/store/useServiceHomeStore";
import { storeProductRef, useStoreCartBill, useStoreCartStore } from "@/store/useStoreCartStore";
import { ServiceProduct } from "@/services/ServiceOrderService";
import { formatProductCategoryLabel } from "@/utils/productCategories";
import { colors, radius, spacing, typography } from "@/theme";
import { ProductReviewsSection } from "@/components/ProductReviewsSection";

// The backend stores the service as a display string ("Grocery", "Vegetables",
// "Mart"); the app's config/theming keys on the uppercase ServiceType.
const TYPE_BY_SERVICE: Record<string, ServiceType> = {
  Grocery: "GROCERY",
  Vegetables: "VEGETABLES",
  Mart: "MART",
  Medicine: "MEDICINE",
  Meat: "MEAT",
};

function typeFor(service: string): ServiceType {
  return TYPE_BY_SERVICE[service] ?? "GROCERY";
}

function categoryLabel(category: string, type: ServiceType): string {
  const group = HOME_RAW_CATEGORIES[type.toLowerCase() as keyof typeof HOME_RAW_CATEGORIES];
  if (group) {
    const match = group.find((c) => c.key === category);
    if (match) return match.label;
  }
  return formatProductCategoryLabel(category);
}

type WeightOption = { key: string; name: string; unit: string; price: number; fraction: number };

function formatWeight(grams: number): string {
  if (grams >= 1000 && grams % 1000 === 0) return `${grams / 1000}kg`;
  return `${grams}g`;
}

// Full product detail in a slide-up sheet. Owns a single instance mounted at
// the app root; cards open it via useProductDetailStore.open(product). Quantity
// lives in the shared store cart (addItem/updateQty) so ADD on the card and the
// stepper here stay in sync.
export function ProductDetailSheet() {
  const product = useProductDetailStore((s) => s.product);
  const close = useProductDetailStore((s) => s.close);
  const visible = product != null;
  const translateY = useRef(new Animated.Value(700)).current;

  useEffect(() => {
    if (visible) {
      translateY.setValue(700);
      Animated.timing(translateY, { toValue: 0, duration: 280, useNativeDriver: true }).start();
    }
  }, [visible, translateY, product?.id]);

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={close} accessibilityRole="button" accessibilityLabel="Close product details" />
        {product ? <SheetBody product={product} translateY={translateY} onClose={close} /> : null}
      </View>
    </Modal>
  );
}

function SheetBody({ product, translateY, onClose }: { product: ServiceProduct; translateY: Animated.Value; onClose: () => void }) {
  const { width } = useWindowDimensions();
  const sheetWidth = Math.min(width, 520);

  const items = useStoreCartStore((s) => s.items);
  const addItem = useStoreCartStore((s) => s.addItem);
  const updateQty = useStoreCartStore((s) => s.updateQty);
  const bill = useStoreCartBill();

  const type = typeFor(product.service);
  const accent = serviceConfig(type).theme.primary;
  const isVegetable = type === "VEGETABLES";
  const sourceUnit = String(product.unit || "").toLowerCase();
  // Variants published by the backend always win. These fallback choices are
  // only for legacy catalog rows that expose a measurable base unit but have
  // no variants yet, so customers can still buy a sensible portion instead of
  // being forced to purchase the whole kilogram/litre.
  const isKilogramProduct = /kg\b|kilogram|kilo/i.test(sourceUnit);
  const isLiterProduct = /liter|litre|\bl\b/i.test(sourceUnit) && !/ml/i.test(sourceUnit);
  const derivedWeightOptions: WeightOption[] = !product.variants?.length && (isKilogramProduct || isLiterProduct)
    ? isLiterProduct
      ? [
        { key: "250ml", name: "250 ml", unit: "250 ml", price: Math.round(product.price * 0.25), fraction: 0.25 },
        { key: "500ml", name: "500 ml", unit: "500 ml", price: Math.round(product.price * 0.5), fraction: 0.5 },
        { key: "1l", name: "1 L", unit: "1 L", price: Math.round(product.price), fraction: 1 },
      ]
      : [
        { key: "250g", name: "250 g", unit: "250 g", price: Math.round(product.price * 0.25), fraction: 0.25 },
        { key: "500g", name: "500 g", unit: "500 g", price: Math.round(product.price * 0.5), fraction: 0.5 },
        { key: "1kg", name: "1 kg", unit: "1 kg", price: Math.round(product.price), fraction: 1 },
      ]
    : [];
  const defaultOptionKey = product.variants?.[0]?.key ?? derivedWeightOptions[derivedWeightOptions.length - 1]?.key ?? "";
  const favorites = useServiceFavorites(type);
  const toggleFavorite = useServiceHomeStore((s) => s.toggleFavorite);

  const [selectedVariantId, setSelectedVariantId] = useState(defaultOptionKey);
  const [selectedQuantity, setSelectedQuantity] = useState(1);
  useEffect(() => setSelectedVariantId(defaultOptionKey), [defaultOptionKey, product.id]);
  useEffect(() => setSelectedQuantity(1), [product.id, selectedVariantId]);
  const selectedVariant = product.variants?.find((variant) => variant.key === selectedVariantId) ?? product.variants?.[0];
  const selectedWeight = derivedWeightOptions.find((option) => option.key === selectedVariantId);
  const unitPrice = selectedWeight?.price ?? selectedVariant?.price ?? product.price;
  const variantId = selectedVariant?.key ?? selectedWeight?.key;
  const line = items.find((i) => i.productId === product.id && i.variantId === variantId);
  const qty = line?.quantity ?? 0;
  const totalProductQty = items.filter((i) => i.productId === product.id && !i.comboPackId).reduce((sum, i) => sum + i.quantity, 0);
  const inStock = product.stock > 0;
  const atStockLimit = totalProductQty >= product.stock;
  const remainingStock = Math.max(0, product.stock - totalProductQty);
  const lowStock = inStock && product.stock <= 5;
  const selectedMrp = product.mrp == null
    ? null
    : selectedWeight
      ? Math.round(product.mrp * selectedWeight.fraction)
      : product.mrp;
  const hasMrp = selectedMrp != null && selectedMrp > unitPrice;
  const offPercent = hasMrp ? Math.round(((selectedMrp! - unitPrice) / selectedMrp!) * 100) : 0;
  const favorite = Boolean(favorites[product.id]);
  const quantitySummary = isVegetable && selectedWeight
    ? `${selectedWeight.unit} × ${selectedQuantity} = ${formatWeight(Math.round(selectedWeight.fraction * 1000 * selectedQuantity))} total`
    : product.description;

  const inc = () => {
    if (totalProductQty >= product.stock) return;
    addItem(storeProductRef({ ...product, price: unitPrice, variantId, variantName: selectedWeight?.name || selectedVariant?.name, unit: selectedWeight?.unit || selectedVariant?.unit || selectedVariant?.name || product.unit || undefined }));
  };
  const addSelectedQuantity = () => {
    const count = Math.min(selectedQuantity, remainingStock, 20);
    for (let index = 0; index < count; index += 1) inc();
  };
  const dec = () => {
    if (line) updateQty(line.lineId, -1);
  };

  return (
    <Animated.View style={[styles.sheet, { width: sheetWidth, transform: [{ translateY }] }]}>
      <View style={styles.handleWrap}>
        <View style={styles.handle} />
      </View>
      <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close" style={styles.closeBtn}>
        <Icon name="close" size={18} color={colors.dark} />
      </Pressable>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} bounces={false}>
        <View style={styles.imageWrap}>
          <RemoteImage uri={product.imageUrl} fallbackLabel={product.name} style={styles.image} contentFit="cover" />
          <Pressable
            onPress={() => toggleFavorite(type, product.id)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={favorite ? "Remove from favorites" : "Add to favorites"}
            style={styles.favBtn}
          >
            <Icon name={favorite ? "heartFilled" : "heart"} size={18} color={favorite ? colors.error : colors.white} />
          </Pressable>
          {hasMrp ? (
            <View style={[styles.discountBadge, { backgroundColor: accent }]}>
              <Text style={styles.discountText}>{offPercent}% OFF</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.body}>
          <View style={styles.metaRow}>
            <Text style={[styles.serviceChip, { color: accent }]}>{serviceConfig(type).tabLabel}</Text>
            {product.category ? <Text style={styles.categoryText}>{categoryLabel(product.category, type)}</Text> : null}
          </View>

          <Text style={styles.name}>{product.name}</Text>
          {selectedVariant?.unit || selectedVariant?.name || product.unit ? <Text style={styles.unit}>{selectedVariant?.unit || selectedVariant?.name || product.unit}</Text> : null}

          {product.variants && product.variants.length > 0 ? (
            <View style={styles.variantBlock}>
              <Text style={styles.descTitle}>Choose quantity</Text>
              <View style={styles.variantOptions}>
                {product.variants.map((variant) => (
                  <Pressable key={variant.key} onPress={() => setSelectedVariantId(variant.key)} accessibilityRole="radio" accessibilityState={{ checked: variant.key === (selectedVariant?.key ?? "") }} style={[styles.variantOption, variant.key === (selectedVariant?.key ?? "") && { borderColor: accent, backgroundColor: `${accent}12` }]}>
                    <Text style={[styles.variantLabel, variant.key === (selectedVariant?.key ?? "") && { color: accent }]}>{variant.unit || variant.name}</Text>
                    <Text style={styles.variantPrice}>₹{variant.price}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {isVegetable && derivedWeightOptions.length > 0 ? (
            <View style={styles.variantBlock}>
              <View style={styles.quantityHeader}>
                <Text style={styles.descTitle}>Choose pack size</Text>
                <Text style={styles.quantityHint}>Price based on 1kg rate</Text>
              </View>
              <View style={styles.variantOptions}>
                {derivedWeightOptions.map((option) => (
                  <Pressable
                    key={option.key}
                    onPress={() => setSelectedVariantId(option.key)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: option.key === selectedWeight?.key }}
                    style={[styles.variantOption, option.key === selectedWeight?.key && { borderColor: accent, backgroundColor: `${accent}12` }]}
                  >
                    <Text style={[styles.variantLabel, option.key === selectedWeight?.key && { color: accent }]}>{option.name}</Text>
                    <Text style={styles.variantPrice}>₹{option.price}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {type === "VEGETABLES" ? (
            <View style={styles.quantityBlock}>
              <View style={styles.quantityHeader}>
                <Text style={styles.descTitle}>Number of packs</Text>
                <Text style={styles.quantityHint}>{selectedWeight?.unit || selectedVariant?.unit || product.unit || "unit"} each</Text>
              </View>
              <View style={styles.quantityRow}>
                <Pressable
                  onPress={() => setSelectedQuantity((value) => Math.max(1, value - 1))}
                  disabled={selectedQuantity <= 1}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease quantity"
                  style={styles.quantityButton}
                >
                  <Icon name="minus" size={17} color={selectedQuantity <= 1 ? colors.muted : accent} />
                </Pressable>
                <Text style={[styles.quantityValue, { color: accent }]}>{selectedQuantity}</Text>
                <Pressable
                  onPress={() => setSelectedQuantity((value) => Math.min(Math.max(1, remainingStock), value + 1))}
                  disabled={!inStock || selectedQuantity >= remainingStock || selectedQuantity >= 20}
                  accessibilityRole="button"
                  accessibilityLabel="Increase quantity"
                  style={styles.quantityButton}
                >
                  <Icon name="plus" size={17} color={!inStock || selectedQuantity >= remainingStock || selectedQuantity >= 20 ? colors.muted : accent} />
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={styles.infoRow}>
            {product.rating > 0 ? (
              <View style={styles.infoChip}>
                <Icon name="star" size={13} color={colors.dark} />
                <Text style={styles.infoChipText}>{product.rating.toFixed(1)}</Text>
              </View>
            ) : null}
            {product.vendorName ? <Text style={styles.vendor} numberOfLines={1}>{product.vendorName}</Text> : null}
            {product.eta ? (
              <View style={styles.infoChip}>
                <Icon name="time" size={13} color={colors.muted} />
                <Text style={styles.infoChipText}>{product.eta}</Text>
              </View>
            ) : null}
          </View>

          <ProductReviewsSection productId={product.id} vendorId={product.vendorId} compact />

          <View style={styles.priceRow}>
            <Text style={[styles.price, { color: accent }]}>₹{unitPrice}</Text>
            {hasMrp ? <Text style={styles.mrp}>₹{selectedMrp}</Text> : null}
            <Text style={[styles.stock, { color: inStock ? colors.success : colors.error }]}>
              {!inStock ? "Out of stock" : lowStock ? `Only ${product.stock} left` : "In stock"}
            </Text>
          </View>

          {product.prescriptionRequired ? (
            <View style={styles.rxBlock}>
              <Text style={styles.rxTitle}>Rx · Prescription required</Text>
              <Text style={styles.rxCopy}>This medicine requires a valid prescription, confirmed at checkout.</Text>
            </View>
          ) : null}

          {product.description ? (
            <View style={styles.descBlock}>
              <Text style={styles.descTitle}>About this product</Text>
              <Text style={styles.desc}>{quantitySummary}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {qty === 0 ? (
          <Pressable
            onPress={inStock ? (type === "VEGETABLES" ? addSelectedQuantity : inc) : undefined}
            disabled={!inStock}
            accessibilityRole="button"
            accessibilityLabel={`Add ${product.name} to cart`}
            style={({ pressed }) => [styles.addFull, { backgroundColor: accent }, pressed && styles.pressed, !inStock && styles.disabled]}
          >
            <Text style={styles.addFullText}>{inStock ? `Add to Cart · ₹${Math.round(unitPrice * (type === "VEGETABLES" ? selectedQuantity : 1))}` : "Out of Stock"}</Text>
          </Pressable>
        ) : (
          <View style={styles.footerRow}>
            <View style={[styles.stepper, { borderColor: accent }]}>
              <Pressable onPress={dec} hitSlop={6} accessibilityRole="button" style={styles.stepBtn} accessibilityLabel={`Decrease ${product.name}`}>
                <Icon name="minus" size={16} color={accent} />
              </Pressable>
              <Text style={styles.qtyVal}>{qty}</Text>
              <Pressable onPress={inc} disabled={atStockLimit} hitSlop={6} accessibilityRole="button" style={styles.stepBtn} accessibilityLabel={`Increase ${product.name}`}>
                <Icon name="plus" size={16} color={atStockLimit ? colors.muted : accent} />
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onClose();
                router.push("/(tabs)/cart");
              }}
              style={({ pressed }) => [styles.viewCart, pressed && styles.pressed]}
            >
              <View style={{ alignItems: "flex-start" }}>
                <Text style={styles.viewCartLabel}>View Cart</Text>
                <Text style={styles.viewCartTotal}>₹{bill.total}</Text>
              </View>
              <Icon name="forward" size={16} color={colors.white} />
            </Pressable>
          </View>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", alignItems: "center" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)" },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    overflow: "hidden",
    maxHeight: "88%",
  },
  handleWrap: { alignItems: "center", paddingTop: spacing.sm, paddingBottom: 2 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, opacity: 0.8 },
  closeBtn: {
    position: "absolute",
    top: spacing.sm + 4,
    right: spacing.md,
    zIndex: 5,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { flexGrow: 0 },
  scrollContent: { paddingBottom: spacing.sm },
  imageWrap: { width: "100%", aspectRatio: 1.15, backgroundColor: colors.background },
  image: { width: "100%", height: "100%" },
  favBtn: {
    position: "absolute",
    top: spacing.sm,
    right: spacing.sm,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  discountBadge: {
    position: "absolute",
    left: spacing.md,
    bottom: spacing.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  discountText: { color: colors.white, fontSize: 11, fontWeight: "800", letterSpacing: 0.2 },
  body: { padding: spacing.lg, gap: spacing.sm },
  metaRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  serviceChip: { fontWeight: "800", fontSize: 12, letterSpacing: 0.3 },
  categoryText: { ...typography.caption, color: colors.muted },
  name: { ...typography.h1, fontSize: 20, lineHeight: 26 },
  unit: { ...typography.body, color: colors.muted },
  variantBlock: { gap: spacing.xs },
  variantOptions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  variantOption: { minWidth: 84, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  variantLabel: { ...typography.caption, color: colors.text, fontWeight: "700" },
  variantPrice: { ...typography.caption, color: colors.dark, fontWeight: "800", marginTop: 2 },
  quantityBlock: { gap: spacing.xs, marginTop: spacing.xs },
  quantityHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  quantityHint: { ...typography.caption, color: colors.muted },
  quantityRow: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.xs, height: 44 },
  quantityButton: { width: 34, height: 38, alignItems: "center", justifyContent: "center" },
  quantityValue: { minWidth: 26, textAlign: "center", fontSize: 18, fontWeight: "900" },
  infoRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
  infoChip: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: colors.background, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  infoChipText: { fontSize: 12, fontWeight: "700", color: colors.text },
  vendor: { ...typography.caption, color: colors.muted, flex: 1, minWidth: 100 },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: spacing.sm, marginTop: spacing.xs },
  price: { fontSize: 26, fontWeight: "900" },
  mrp: { ...typography.body, color: colors.muted, textDecorationLine: "line-through", fontSize: 15 },
  stock: { ...typography.caption, fontSize: 11, fontWeight: "700", marginLeft: "auto" },
  descBlock: { marginTop: spacing.xs, gap: 4 },
  descTitle: { ...typography.caption, color: colors.muted, fontWeight: "800", letterSpacing: 0.3, textTransform: "uppercase" },
  rxBlock: {
    backgroundColor: "#D1FAE5",
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 2,
    marginTop: spacing.xs,
  },
  rxTitle: { fontSize: 12, fontWeight: "800", color: "#0E9F6E" },
  rxCopy: { ...typography.caption, fontSize: 11, color: "#396053" },
  desc: { ...typography.body, lineHeight: 20 },
  footer: {
    padding: spacing.md,
    paddingBottom: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  addFull: {
    height: 48,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  addFullText: { color: colors.white, fontSize: 15, fontWeight: "800" },
  disabled: { opacity: 0.45 },
  footerRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1.25,
    borderRadius: radius.md,
    paddingHorizontal: 6,
    height: 48,
  },
  stepBtn: { width: 30, height: 44, alignItems: "center", justifyContent: "center" },
  qtyVal: { minWidth: 20, textAlign: "center", fontSize: 15, fontWeight: "800", color: colors.dark },
  viewCart: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.dark,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    height: 48,
  },
  pressed: { opacity: 0.85 },
  viewCartLabel: { ...typography.caption, color: "#A1A1AA", fontSize: 11 },
  viewCartTotal: { color: colors.white, fontSize: 16, fontWeight: "900" },
});
