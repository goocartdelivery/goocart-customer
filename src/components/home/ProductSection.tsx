import { useEffect, useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { RemoteImage } from "@/components/RemoteImage";
import { Icon } from "@/components/Icon";
import { EmptyState } from "@/components/EmptyState";
import { HomeCategory, ServiceConfig } from "@/constants/serviceHome";
import { matchesCategory, useServiceFavorites, useServiceHomeStore, useServiceProducts } from "@/store/useServiceHomeStore";
import { useProductDetailStore } from "@/store/useProductDetailStore";
import { storeProductRef, useStoreCartStore } from "@/store/useStoreCartStore";
import { ServiceProduct } from "@/services/ServiceOrderService";
import { productFallbackEmoji } from "@/utils/productVisuals";
import { colors, radius, spacing, typography } from "@/theme";
import { SectionHeader } from "@/components/SectionHeader";
import { GooCartLoader } from "@/components/GooCartLoader";
import { useLocationStore } from "@/store/useLocationStore";
import { hasCustomerQuantityChoices } from "@/utils/productQuantity";

function useColumns(): { columns: number; cardWidth: number } {
  const { width } = useWindowDimensions();
  const columns = width >= 1080 ? 5 : width >= 760 ? 4 : width >= 520 ? 3 : 2;
  const gutter = spacing.md;
  const cardWidth = Math.floor((Math.min(width, 1080) - spacing.lg * 2 - gutter * (columns - 1)) / columns);
  return { columns, cardWidth };
}

export function ProductSection({ config, category, productIds, sectionTitle, layout = "grid" }: { config: ServiceConfig; category: HomeCategory | null; productIds?: string[]; sectionTitle?: string; layout?: "grid" | "horizontal" }) {
  const service = config.type;
  const products = useServiceProducts(service);
  const state = useServiceHomeStore((s) => s.productsState[service] ?? "idle");
  const errorMessage = useServiceHomeStore((s) => s.productsError[service]);
  const loadProducts = useServiceHomeStore((s) => s.loadProducts);
  const location = useLocationStore((s) => s.selected);
  const locationHydrated = useLocationStore((s) => s.hasHydrated);
  const favorites = useServiceFavorites(service);
  const toggleFavorite = useServiceHomeStore((s) => s.toggleFavorite);
  const openProduct = useProductDetailStore((s) => s.open);

  // All three store services (Grocery/Veg/Mart) share ONE store cart. Each
  // product is added to that same cart, so moving between the sections (or
  // the dedicated vertical screens) never splits or replaces the store cart.
  const storeItems = useStoreCartStore((s) => s.items);
  const addItem = useStoreCartStore((s) => s.addItem);
  const updateQty = useStoreCartStore((s) => s.updateQty);
  const { cardWidth } = useColumns();

  useEffect(() => {
    if (!locationHydrated || !location) return;
    void loadProducts(service);
  }, [service, loadProducts, locationHydrated, location, location?.latitude, location?.longitude, location?.pincode]);

  const filtered = useMemo(
    () => products.filter((p) => (!productIds || productIds.includes(p.id)) && matchesCategory(p, category?.keywords ?? [])),
    [products, category, productIds],
  );

  const qtyFor = (productId: string) => storeItems.filter((i) => i.productId === productId && !i.comboPackId).reduce((sum, i) => sum + i.quantity, 0);

  return (
    <View style={styles.section}>
      {sectionTitle ? <SectionHeader title={sectionTitle} /> : null}
      {state === "idle" || state === "loading" ? (
        <View style={styles.loader}><GooCartLoader compact label={`Loading ${config.tabLabel.toLowerCase()}…`} /></View>
      ) : state === "error" ? (
        <View style={styles.errorCard}>
          <Text style={typography.bodyStrong}>Couldn&apos;t load products</Text>
          {errorMessage ? <Text style={styles.errorDetail}>{errorMessage}</Text> : null}
          <Pressable onPress={() => void loadProducts(service, true)} accessibilityRole="button">
            <Text style={styles.errorRetry}>Tap to retry</Text>
          </Pressable>
        </View>
      ) : filtered.length === 0 ? (
        <EmptyState icon={service === "MEDICINE" ? "medical" : "grocery"} title={`No ${config.tabLabel.toLowerCase()} items yet`} copy={category ? `Nothing matches "${category.label}" right now.` : "Admin adds live products and stock from the Catalog page."} />
      ) : (
        <View style={layout === "horizontal" ? styles.horizontalContent : styles.grid}>
          {layout === "horizontal" ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalContent}>
              {filtered.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  cardWidth={Math.min(cardWidth, 218)}
                  qty={qtyFor(p.id)}
                  onInc={() => hasCustomerQuantityChoices(p) ? openProduct(p) : addItem(storeProductRef(p))}
                  onDec={() => {
                    const line = storeItems.find((i) => i.productId === p.id);
                    if (line) updateQty(line.lineId, -1);
                  }}
                  favorite={Boolean(favorites[p.id])}
                  onToggleFav={() => toggleFavorite(service, p.id)}
                  onOpen={() => openProduct(p)}
                  accent={config.theme.primary}
                />
              ))}
            </ScrollView>
          ) : filtered.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              cardWidth={cardWidth}
              qty={qtyFor(p.id)}
                  onInc={() => hasCustomerQuantityChoices(p) ? openProduct(p) : addItem(storeProductRef(p))}
              onDec={() => {
                const line = storeItems.find((i) => i.productId === p.id);
                if (line) updateQty(line.lineId, -1);
              }}
              favorite={Boolean(favorites[p.id])}
              onToggleFav={() => toggleFavorite(service, p.id)}
              onOpen={() => openProduct(p)}
              accent={config.theme.primary}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function ProductCard({
  product,
  cardWidth,
  qty,
  onInc,
  onDec,
  onOpen,
  favorite,
  onToggleFav,
  accent,
}: {
  product: ServiceProduct;
  cardWidth: number;
  qty: number;
  onInc: () => void;
  onDec: () => void;
  onOpen: () => void;
  favorite: boolean;
  onToggleFav: () => void;
  accent: string;
}) {
  const inStock = product.stock > 0;
  const atLimit = qty >= product.stock;
  const shownPrice = product.variants?.[0]?.price ?? product.price;
  const mrp = product.mrp && product.mrp > shownPrice ? product.mrp : null;
  const discountPercent = mrp ? Math.round(((mrp - shownPrice) / mrp) * 100) : 0;
  return (
    <View style={[styles.card, { width: cardWidth }, !inStock && styles.cardUnavailable]}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`View ${product.name}`}>
        <RemoteImage uri={product.imageUrl} fallbackLabel={product.name} fallbackEmoji={productFallbackEmoji(product.name, product.category)} style={styles.cardImage} contentFit="cover" />
        {discountPercent > 0 ? (
          <View style={styles.discountBadge}>
            <Text style={styles.discountText}>{discountPercent}% OFF</Text>
          </View>
        ) : null}
        <Pressable style={styles.favBtn} onPress={onToggleFav} hitSlop={8} accessibilityLabel={favorite ? "Remove from favorites" : "Add to favorites"}>
          <Icon name={favorite ? "heartFilled" : "heart"} size={16} color={favorite ? colors.error : colors.white} />
        </Pressable>
        {product.prescriptionRequired ? (
          <View style={styles.rxBadge}>
            <Text style={styles.rxText}>Rx</Text>
          </View>
        ) : null}
      </Pressable>
      <View style={styles.cardBody}>
        <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`View details for ${product.name}`}>
          <Text style={styles.cardName} numberOfLines={2}>
            {product.name}
          </Text>
          <Text style={styles.cardDesc} numberOfLines={1}>
            {product.vendorName} • {product.description || product.eta}
          </Text>
          <Text style={[styles.cardRating, product.rating > 0 ? styles.cardRatingLive : styles.cardRatingEmpty]} numberOfLines={1}>
            {product.rating > 0 ? `★ ${product.rating.toFixed(1)}${product.ratingCount ? ` · ${product.ratingCount} reviews` : ""}` : "No ratings yet"}
          </Text>
          {product.variants?.length ? <Text style={styles.cardDesc} numberOfLines={2}>{product.variants.map((variant) => `${variant.unit || variant.name} ₹${variant.price}`).join(" · ")}</Text> : null}
        </Pressable>
        <View style={styles.cardPriceRow}>
          <View style={styles.priceStack}>
            <Text style={[styles.cardPrice, { color: accent }]} numberOfLines={2} ellipsizeMode="tail">₹{shownPrice}{product.variants?.[0] ? ` / ${product.variants[0].unit || product.variants[0].name}` : product.unit ? ` / ${product.unit}` : ""}</Text>
            {mrp ? <Text style={styles.cardMrp}>₹{mrp}</Text> : null}
          </View>
          {qty === 0 ? (
            <Pressable style={[styles.addBtn, { borderColor: inStock ? accent : colors.border }]} onPress={onInc} disabled={!inStock} accessibilityRole="button" hitSlop={4}>
              <Text style={[styles.addBtnText, { color: inStock ? accent : colors.muted }]}>{inStock ? "ADD" : "SOLD OUT"}</Text>
            </Pressable>
          ) : (
            <View style={[styles.qtyRow, { borderColor: accent }]}>
              <Pressable onPress={onDec} hitSlop={8} accessibilityRole="button" style={styles.qtyBtn}>
                <Icon name="minus" size={15} color={accent} />
              </Pressable>
              <Text style={styles.qtyValue}>{qty}</Text>
              <Pressable onPress={onInc} disabled={atLimit} hitSlop={8} accessibilityRole="button" style={styles.qtyBtn}>
                <Icon name="plus" size={15} color={atLimit ? colors.muted : accent} />
              </Pressable>
            </View>
          )}
        </View>
        <View style={styles.metaRow}>
          <Text style={[styles.cardStock, !inStock && styles.cardSoldOut]}>{!inStock ? "Out of stock" : product.stock <= 5 ? `Only ${product.stock} left` : "In stock"}</Text>
          {product.eta ? <Text style={styles.eta}>{product.eta}</Text> : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md, paddingHorizontal: spacing.lg },
  loader: { alignItems: "center", paddingVertical: spacing.lg },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  horizontalContent: { flexDirection: "row", gap: spacing.md, paddingRight: spacing.lg },
  card: {
    flexGrow: 0,
    flexShrink: 0,
    alignSelf: "flex-start",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  cardImage: { width: "100%", aspectRatio: 1.15, backgroundColor: "#F5F1ED" },
  discountBadge: { position: "absolute", bottom: 6, left: 6, backgroundColor: "#0E9F6E", borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 3 },
  discountText: { color: colors.white, fontSize: 9, fontWeight: "900" },
  favBtn: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(0,0,0,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardBody: { padding: spacing.sm, gap: 4, minHeight: 150 },
  cardName: { ...typography.bodyStrong, fontSize: 13, lineHeight: 17 },
  cardDesc: { ...typography.caption, color: colors.muted, fontSize: 10 },
  cardRating: { ...typography.caption, fontSize: 10, fontWeight: "700" },
  cardRatingLive: { color: colors.success },
  cardRatingEmpty: { color: colors.muted },
  cardPriceRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: spacing.xs, marginTop: 4 },
  priceStack: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: 5 },
  cardPrice: { flexShrink: 1, fontSize: 16, lineHeight: 19, fontWeight: "900" },
  cardMrp: { color: colors.muted, fontSize: 11, textDecorationLine: "line-through" },
  addBtn: { flexShrink: 0, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: radius.sm },
  addBtnText: { fontSize: 11, fontWeight: "800" },
  qtyRow: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 4, paddingVertical: 2 },
  qtyBtn: { paddingHorizontal: 3, paddingVertical: 2 },
  qtyValue: { fontWeight: "800", fontSize: 13 },
  cardStock: { ...typography.caption, color: colors.success, fontSize: 10 },
  cardSoldOut: { color: colors.error },
  metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4 },
  eta: { ...typography.caption, color: colors.muted, fontSize: 10 },
  cardUnavailable: { opacity: 0.78 },
  rxBadge: {
    position: "absolute",
    left: 6,
    top: 6,
    backgroundColor: "#0E9F6E",
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  rxText: { color: colors.white, fontSize: 10, fontWeight: "900", letterSpacing: 0.5 },
  errorCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.lg, gap: 4 },
  errorRetry: { ...typography.caption, color: colors.primary, fontWeight: "800" },
  errorDetail: { ...typography.caption, color: colors.error, fontSize: 11 },
});
