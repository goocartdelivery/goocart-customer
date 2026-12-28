import { useCallback, useEffect, useMemo, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { ScreenHeader } from "@/components/ScreenHeader";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonBlock } from "@/components/SkeletonBlock";
import { Icon } from "@/components/Icon";
import { fetchBannerOffer } from "@/services/BannerService";
import { mediaUrl } from "@/services/mediaUrl";
import { BannerOfferDetail, BannerOfferProduct, CartLineItem, ServiceType } from "@/types";
import { storeProductRef, useStoreCartStore } from "@/store/useStoreCartStore";
import { cartLineId, useCartStore } from "@/store/useCartStore";
import { useProductDetailStore } from "@/store/useProductDetailStore";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { ServiceProduct } from "@/services/ServiceOrderService";
import { colors, radius, spacing, typography } from "@/theme";
import { confirmAction } from "@/utils/confirm";

function toServiceProduct(p: BannerOfferProduct): ServiceProduct {
  return {
    id: p.id,
    service: p.service,
    vendorId: p.vendorId,
    vendorName: p.vendorName,
    name: p.name,
    description: p.description ?? "",
    imageUrl: p.imageUrl,
    price: p.price,
    basePrice: p.basePrice,
    mrp: p.mrp,
    unit: p.unit,
    variants: p.variants,
    comboPrice: p.comboPrice,
    category: p.category ?? "",
    prescriptionRequired: Boolean(p.prescriptionRequired),
    stock: p.stock ?? 99,
    rating: p.rating ?? 0,
    eta: p.eta ?? "",
  };
}

function isOfferFoodItem(p: BannerOfferProduct): boolean {
  if (p.kind === "food") return true;
  if (p.restaurantId) return true;
  return String(p.service ?? "").trim().toUpperCase() === "FOOD";
}

function restaurantIdFor(p: BannerOfferProduct): string | null {
  const id = String(p.restaurantId || p.vendorId || "").trim();
  return id || null;
}

function restaurantNameFor(p: BannerOfferProduct): string {
  return (p.restaurantName || p.vendorName || "Restaurant").trim() || "Restaurant";
}

/**
 * Curated product / food-item list behind an admin PRODUCTS banner.
 * Respects first-N customer limits — when sold out, items are hidden.
 */
export default function BannerOfferScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const cardWidth = Math.floor((Math.min(width, 720) - spacing.lg * 2 - spacing.md) / 2);
  const [data, setData] = useState<BannerOfferDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [pendingReplace, setPendingReplace] = useState<BannerOfferProduct | null>(null);
  const [viewing, setViewing] = useState<BannerOfferProduct | null>(null);
  const [toast, setToast] = useState("");
  const [selectedComboIds, setSelectedComboIds] = useState<string[]>([]);
  const [selectedVariantIds, setSelectedVariantIds] = useState<Record<string, string>>({});

  const addStoreItem = useStoreCartStore((s) => s.addItem);
  const setStoreBannerId = useStoreCartStore((s) => s.setBannerId);
  const addStoreComboPack = useStoreCartStore((s) => s.addComboPack);
  const clearStoreCart = useStoreCartStore((s) => s.clear);
  const storeItems = useStoreCartStore((s) => s.items);
  const updateStoreQty = useStoreCartStore((s) => s.updateQty);

  const addFoodItem = useCartStore((s) => s.addItem);
  const replaceFoodCart = useCartStore((s) => s.replaceCartWithItem);
  const setFoodBannerId = useCartStore((s) => s.setBannerId);
  const foodItems = useCartStore((s) => s.items);
  const foodRestaurantName = useCartStore((s) => s.restaurantName);
  const updateFoodQty = useCartStore((s) => s.updateQty);
  const openStoreProduct = useProductDetailStore((s) => s.open);

  const isFoodBanner = useMemo(() => {
    if (!data) return false;
    if (String(data.banner.service ?? "").trim().toUpperCase() === "FOOD") return true;
    return data.products.some(isOfferFoodItem);
  }, [data]);

  // The vegetables combo is a fixed 15-variety pack. Customers choose one of
  // each item; the running MRP estimate and savings update as they build it.
  const isVegetableCombo = useMemo(() => {
    if (!data || isFoodBanner) return false;
    const copy = `${data.banner.title} ${data.banner.subtitle} ${data.banner.dealLabel ?? ""}`.toLowerCase();
    return String(data.banner.service).toUpperCase() === "VEGETABLES" && /combo|15\s*(variet|veg)/i.test(copy);
  }, [data, isFoodBanner]);
  const comboProducts = useMemo(() => data?.products.filter((p) => !isOfferFoodItem(p)) ?? [], [data]);
  const comboPrice = useMemo(() => {
    if (data?.banner.dealType === "FIXED_PRICE" && Number(data.banner.dealValue) > 0) return Number(data.banner.dealValue);
    const copy = `${data?.banner.title ?? ""} ${data?.banner.subtitle ?? ""} ${data?.banner.dealLabel ?? ""}`;
    const match = copy.match(/(?:₹|rs\.?\s*)\s*(\d+(?:\.\d+)?)/i);
    return match ? Number(match[1]) : 199;
  }, [data]);
  const selectedComboProducts = useMemo(
    () => comboProducts.filter((p) => selectedComboIds.includes(p.id)),
    [comboProducts, selectedComboIds],
  );
  const comboComplete = selectedComboIds.length === 15 && new Set(selectedComboProducts.map((p) => p.vendorId).filter(Boolean)).size === 1;
  const selectedOption = (p: BannerOfferProduct) => p.variants?.find((v) => v.key === selectedVariantIds[p.id]) ?? p.variants?.[0];
  const storeRef = (p: BannerOfferProduct) => { const option = selectedOption(p); return storeProductRef({ ...p, price: option?.price ?? p.price, ...(option ? { variantId: option.key, variantName: option.name, unit: option.unit || option.name } : {}) }); };

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(""), 2200);
  }, []);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError("");
    try {
      const offer = await fetchBannerOffer(id);
      setData(offer);
      if (!offer.banner.soldOut) {
        const service = String(offer.banner.service || "").trim().toUpperCase() as ServiceType;
        if (service) useActiveServiceStore.getState().setActive(service);
        if (service === "FOOD" || offer.products.some(isOfferFoodItem)) {
          setFoodBannerId(offer.banner.id);
        } else {
          setStoreBannerId(offer.banner.id);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this offer.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [id, setFoodBannerId, setStoreBannerId]);

  useEffect(() => {
    void load();
  }, [load]);

  const storeQty = (productId: string) => storeItems.filter((i) => i.productId === productId && !i.comboPackId).reduce((sum, i) => sum + i.quantity, 0);
  const foodQty = (foodItemId: string) => foodItems.filter((i) => i.foodItemId === foodItemId).reduce((sum, i) => sum + i.quantity, 0);

  const toFoodLine = (p: BannerOfferProduct): CartLineItem => ({
    lineId: cartLineId(p.id),
    foodItemId: p.id,
    name: p.name,
    imageUrl: p.imageUrl,
    veg: Boolean(p.veg),
    quantity: 1,
    unitPrice: p.price,
    lineTotal: p.price,
    selectedAddons: [],
  });

  const commitFood = (p: BannerOfferProduct, replace: boolean) => {
    if (!data) return;
    const restaurantId = restaurantIdFor(p);
    if (!restaurantId) {
      showToast("This item is missing restaurant info.");
      return;
    }
    const restaurantName = restaurantNameFor(p);
    const line = toFoodLine(p);
    setFoodBannerId(data.banner.id);
    if (replace) {
      replaceFoodCart(restaurantId, restaurantName, line);
      setPendingReplace(null);
      showToast(`Added · cart switched to ${restaurantName}`);
      return;
    }
    const result = addFoodItem(restaurantId, restaurantName, line);
    if (result.conflict) {
      setPendingReplace(p);
      return;
    }
    showToast(`Added ${p.name}`);
  };

  const addFood = (p: BannerOfferProduct) => commitFood(p, false);

  const addStore = (p: BannerOfferProduct) => {
    if (!data) return;
    setStoreBannerId(data.banner.id);
    // Store cart rejects non-store services silently — normalize Food out of this path.
    if (isOfferFoodItem(p)) {
      addFood(p);
      return;
    }
    addStoreItem(storeRef(p));
    showToast(`Added ${p.name}`);
  };

  const onAdd = (p: BannerOfferProduct) => {
    if (isFoodBanner || isOfferFoodItem(p)) addFood(p);
    else addStore(p);
  };

  const toggleComboProduct = (product: BannerOfferProduct) => {
    if (selectedComboIds.includes(product.id)) {
      setSelectedComboIds((current) => current.filter((productId) => productId !== product.id));
      return;
    }
    if (selectedComboIds.length >= 15) {
      showToast("This combo allows 15 varieties, one of each.");
      return;
    }
    if (selectedComboProducts.some((selected) => selected.vendorId !== product.vendorId)) {
      showToast("Choose all 15 vegetables from one store.");
      return;
    }
    setSelectedComboIds((current) => [...current, product.id]);
  };

  // A fixed combo always contains one included unit of each selected variety.
  // Extra units are regular cart lines, so the combo discount remains valid
  // while the customer can still choose the total quantity on this screen.
  const comboQuantity = (product: BannerOfferProduct) => (selectedComboIds.includes(product.id) ? 1 : 0) + storeQty(product.id);
  const comboExtraQuantity = (product: BannerOfferProduct) => storeQty(product.id);
  const decreaseComboQuantity = (product: BannerOfferProduct) => {
    const option = selectedOption(product);
    const line = storeItems.find((item) => !item.comboPackId && item.productId === product.id && item.variantId === option?.key);
    if (line) {
      updateStoreQty(line.lineId, -1);
      return;
    }
    toggleComboProduct(product);
  };

  const addVegetableCombo = () => {
    if (!data || !comboComplete) return;
    const vendorId = selectedComboProducts[0]?.vendorId;
    const commit = () => {
      addStoreComboPack(selectedComboProducts.map(storeRef), data.banner.id, comboPrice);
      showToast("15 vegetables added to your cart.");
    };
    if (storeItems.some((item) => item.vendorId && item.vendorId !== vendorId)) {
      confirmAction("Different store", "Your cart contains items from another store. Would you like to replace your current cart?", () => { clearStoreCart(); commit(); }, "Replace Cart", "Keep Current Cart");
      return;
    }
    commit();
  };

  /** Card tap opens a single-item view; Add button still adds to cart. */
  const onView = (p: BannerOfferProduct) => {
    if (isFoodBanner || isOfferFoodItem(p)) {
      setViewing(p);
      return;
    }
    openStoreProduct(toServiceProduct(p));
  };

  const openRestaurantMenu = (p: BannerOfferProduct) => {
    const restaurantId = restaurantIdFor(p);
    if (!restaurantId) {
      showToast("Restaurant unavailable for this item.");
      return;
    }
    setViewing(null);
    router.push({ pathname: "/food/restaurant/[id]", params: { id: restaurantId } });
  };

  const remaining = data?.banner.remainingCustomers;
  const soldOut = Boolean(data?.banner.soldOut);
  const viewingQty = viewing
    ? isOfferFoodItem(viewing) || isFoodBanner
      ? foodQty(viewing.id)
      : storeQty(viewing.id)
    : 0;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title={data?.banner.title || "Offer"} />
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <View style={styles.grid}>
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBlock key={i} width={cardWidth} height={cardWidth + 72} style={{ borderRadius: radius.md }} />
            ))}
          </View>
        ) : error ? (
          <EmptyState icon="grocery" title="Offer unavailable" copy={error} />
        ) : soldOut ? (
          <EmptyState
            icon="grocery"
            title="Offer ended"
            copy={
              data?.banner.maxCustomers
                ? `This deal was limited to the first ${data.banner.maxCustomers} customers and is no longer available.`
                : "This promotional offer is no longer available."
            }
          />
        ) : !data?.products.length ? (
          <EmptyState icon="grocery" title="No items left" copy="Everything in this offer is unavailable right now." />
        ) : (
          <>
            {data.banner.dealLabel && data.banner.dealLabel !== "No extra discount" ? (
              <View style={styles.dealBadge}>
                <Text style={styles.dealBadgeText}>{data.banner.dealLabel}</Text>
              </View>
            ) : null}
            {data.banner.subtitle ? <Text style={styles.subtitle}>{data.banner.subtitle}</Text> : null}
            {remaining != null ? (
              <Text style={styles.limit}>
                {remaining === 0 ? "Last spots claimed" : `${remaining} of ${data.banner.maxCustomers} customer spots left`}
              </Text>
            ) : null}
            {isFoodBanner ? (
              <Text style={styles.hint}>Food offers are one restaurant at a time — switching restaurants replaces your cart.</Text>
            ) : null}
            {isVegetableCombo ? (
              <View style={styles.comboSummary}>
                <View style={styles.comboProgressRow}>
                  <Text style={styles.comboTitle}>Build your 15 vegetable combo</Text>
                  <Text style={styles.comboProgress}>{selectedComboIds.length}/15</Text>
                </View>
                <Text style={styles.comboHint}>Select one of each variety. Your estimate updates as you choose.</Text>
                <View style={styles.comboPriceRow}>
                  <Text style={styles.comboMeta}>15 item combo price</Text>
                  <Text style={styles.comboAmount}>₹{Math.round(comboPrice)}</Text>
                </View>
                {!comboComplete ? <Text style={styles.comboHint}>Complete all 15 selections to add the combo to your cart.</Text> : null}
                {comboProducts.length < 15 ? (
                  <Text style={styles.comboError}>This offer currently has only {comboProducts.length} vegetables. Please try again later.</Text>
                ) : null}
              </View>
            ) : null}
            <View style={styles.grid}>
              {(isVegetableCombo ? comboProducts : data.products).map((p) => {
                const food = isFoodBanner || isOfferFoodItem(p);
                const qty = food ? foodQty(p.id) : storeQty(p.id);
                return (
                  <View key={p.id} style={[styles.card, { width: cardWidth }]}>
                    <Pressable
                      onPress={() => (isVegetableCombo ? toggleComboProduct(p) : onView(p))}
                      accessibilityRole="button"
                      accessibilityLabel={isVegetableCombo ? `Select one ${p.name}` : `View ${p.name}`}
                    >
                      {p.imageUrl ? (
                        <Image source={{ uri: mediaUrl(p.imageUrl) }} style={[styles.image, { width: cardWidth, height: cardWidth * 0.75 }]} contentFit="cover" />
                      ) : (
                        <View style={[styles.image, styles.imageEmpty, { width: cardWidth, height: cardWidth * 0.75 }]}>
                          <Text style={styles.imageLetter}>{p.name[0]}</Text>
                        </View>
                      )}
                      <Text style={styles.name} numberOfLines={2}>
                        {p.name}
                      </Text>
                      {(p.restaurantName || p.vendorName) ? (
                        <Text style={styles.vendor} numberOfLines={1}>
                          {p.restaurantName || p.vendorName}
                        </Text>
                      ) : null}
                      {!isVegetableCombo ? <Text style={styles.price}>₹{Math.round(selectedOption(p)?.price ?? p.price)}{selectedOption(p)?.unit || selectedOption(p)?.name ? ` / ${selectedOption(p)?.unit || selectedOption(p)?.name}` : p.unit ? ` / ${p.unit}` : ""}</Text> : null}
                    </Pressable>
                    {p.variants?.length ? <View style={styles.qtyRow}>{p.variants.map((variant) => <Pressable key={variant.key} style={[styles.qtyBtn, (selectedVariantIds[p.id] ?? p.variants?.[0]?.key) === variant.key && styles.comboSelectedBtn]} onPress={() => setSelectedVariantIds((current) => ({ ...current, [p.id]: variant.key }))}><Text style={styles.addBtnText}>{variant.unit || variant.name} · ₹{Math.round(variant.price)}</Text></Pressable>)}</View> : null}
                    {isVegetableCombo ? (
                      <View style={styles.qtyRow}>
                        {selectedComboIds.includes(p.id) ? (
                          <>
                            <Pressable style={styles.qtyBtn} onPress={() => decreaseComboQuantity(p)} accessibilityRole="button" accessibilityLabel={`Decrease ${p.name} quantity`}>
                              <Text style={styles.qtyBtnText}>−</Text>
                            </Pressable>
                            <Text style={styles.qty} accessibilityLabel={`${comboQuantity(p)} total: 1 included${comboExtraQuantity(p) ? ` and ${comboExtraQuantity(p)} extra` : ""}`}>
                              {comboExtraQuantity(p) ? `1 + ${comboExtraQuantity(p)}` : "1"}
                            </Text>
                            <Pressable style={styles.qtyBtn} onPress={() => addStore(p)} accessibilityRole="button" accessibilityLabel={`Increase ${p.name} quantity`}>
                              <Text style={styles.qtyBtnText}>+</Text>
                            </Pressable>
                          </>
                        ) : (
                          <Pressable
                            style={styles.addBtn}
                            onPress={() => toggleComboProduct(p)}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: false }}
                          >
                            <Text style={styles.addBtnText}>Select · 1</Text>
                          </Pressable>
                        )}
                      </View>
                    ) : <View style={styles.qtyRow}>
                      {qty > 0 ? (
                        <>
                          <Pressable
                            style={styles.qtyBtn}
                            onPress={() => {
                              if (food) {
                                const line = foodItems.find((i) => i.foodItemId === p.id);
                                if (line) updateFoodQty(line.lineId, -1);
                              } else {
                                const variant = selectedOption(p);
                                const line = storeItems.find((i) => i.productId === p.id && !i.comboPackId && i.variantId === variant?.key);
                                if (line) updateStoreQty(line.lineId, -1);
                              }
                            }}
                            accessibilityRole="button"
                          >
                            <Text style={styles.qtyBtnText}>−</Text>
                          </Pressable>
                          <Text style={styles.qty}>{qty}</Text>
                          <Pressable style={styles.qtyBtn} onPress={() => onAdd(p)} accessibilityRole="button">
                            <Text style={styles.qtyBtnText}>+</Text>
                          </Pressable>
                        </>
                      ) : (
                        <Pressable style={styles.addBtn} onPress={() => onAdd(p)} accessibilityRole="button">
                          <Text style={styles.addBtnText}>Add</Text>
                        </Pressable>
                      )}
                    </View>}
                  </View>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>

      {isVegetableCombo && !loading && !error && !soldOut ? (
        <View style={styles.comboFooter}>
          <View style={styles.comboFooterText}>
            <Text style={styles.comboFooterTitle}>{comboComplete ? `Combo · ₹${Math.round(comboPrice)}` : `${selectedComboIds.length} of 15 selected`}</Text>
            <Text style={styles.comboFooterSub}>
              {comboComplete
                ? "15 varieties selected"
                : "Select one quantity for each variety"}
            </Text>
          </View>
          <Pressable
            style={[styles.comboContinue, (!comboComplete || comboProducts.length < 15) && styles.comboContinueDisabled]}
            disabled={!comboComplete || comboProducts.length < 15}
            onPress={addVegetableCombo}
            accessibilityRole="button"
          >
            <Text style={styles.comboContinueText}>Add combo to cart</Text>
          </Pressable>
        </View>
      ) : null}

      {pendingReplace ? (
        <View style={styles.replaceOverlay}>
          <View style={styles.replaceCard}>
            <Text style={styles.replaceTitle}>Replace cart?</Text>
            <Text style={styles.replaceBody}>
              Your cart has items from {foodRestaurantName || "another restaurant"}. Adding “{pendingReplace.name}” from{" "}
              {restaurantNameFor(pendingReplace)} will clear those items.
            </Text>
            <View style={styles.replaceActions}>
              <Pressable style={styles.replaceCancel} onPress={() => setPendingReplace(null)} accessibilityRole="button">
                <Text style={styles.replaceCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.replaceConfirm}
                onPress={() => {
                  commitFood(pendingReplace, true);
                  setViewing(null);
                }}
                accessibilityRole="button"
              >
                <Text style={styles.replaceConfirmText}>Replace & add</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      <Modal visible={viewing != null} transparent animationType="slide" onRequestClose={() => setViewing(null)}>
        <View style={styles.detailOverlay}>
          <Pressable style={styles.detailBackdrop} onPress={() => setViewing(null)} accessibilityRole="button" accessibilityLabel="Close" />
          {viewing ? (
            <View style={styles.detailSheet}>
              <View style={styles.detailHandle} />
              <Pressable style={styles.detailClose} onPress={() => setViewing(null)} hitSlop={8} accessibilityRole="button">
                <Icon name="close" size={18} color={colors.dark} />
              </Pressable>
              <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
                {viewing.imageUrl ? (
                  <Image source={{ uri: mediaUrl(viewing.imageUrl) }} style={styles.detailImage} contentFit="cover" />
                ) : (
                  <View style={[styles.detailImage, styles.imageEmpty]}>
                    <Text style={styles.imageLetter}>{viewing.name[0]}</Text>
                  </View>
                )}
                <View style={styles.detailBody}>
                  {viewing.veg != null ? (
                    <Text style={[styles.vegTag, { color: viewing.veg ? colors.success : colors.error }]}>
                      {viewing.veg ? "VEG" : "NON-VEG"}
                    </Text>
                  ) : null}
                  <Text style={styles.detailName}>{viewing.name}</Text>
                  {(viewing.restaurantName || viewing.vendorName) ? (
                    <Text style={styles.detailVendor}>{viewing.restaurantName || viewing.vendorName}</Text>
                  ) : null}
                  {viewing.description ? <Text style={styles.detailDesc}>{viewing.description}</Text> : null}
                  <Text style={styles.detailPrice}>₹{Math.round(viewing.price)}</Text>
                  {viewing.eta ? <Text style={styles.detailMeta}>{viewing.eta}</Text> : null}
                </View>
              </ScrollView>
              <View style={styles.detailActions}>
                {(isFoodBanner || isOfferFoodItem(viewing)) && restaurantIdFor(viewing) ? (
                  <Pressable style={styles.menuBtn} onPress={() => openRestaurantMenu(viewing)} accessibilityRole="button">
                    <Text style={styles.menuBtnText}>View menu</Text>
                  </Pressable>
                ) : null}
                {viewingQty > 0 ? (
                  <View style={styles.detailQtyRow}>
                    <Pressable
                      style={styles.qtyBtn}
                      onPress={() => {
                        if (isFoodBanner || isOfferFoodItem(viewing)) {
                          const line = foodItems.find((i) => i.foodItemId === viewing.id);
                          if (line) updateFoodQty(line.lineId, -1);
                        } else {
                          updateStoreQty(`store|${viewing.id}`, -1);
                        }
                      }}
                      accessibilityRole="button"
                    >
                      <Text style={styles.qtyBtnText}>−</Text>
                    </Pressable>
                    <Text style={styles.qty}>{viewingQty}</Text>
                    <Pressable style={styles.qtyBtn} onPress={() => onAdd(viewing)} accessibilityRole="button">
                      <Text style={styles.qtyBtnText}>+</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    style={styles.detailAddBtn}
                    onPress={() => {
                      onAdd(viewing);
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={styles.addBtnText}>Add to cart</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ) : null}
        </View>
      </Modal>

      {toast ? (
        <View style={[styles.toast, { bottom: pendingReplace || viewing ? 160 : Platform.OS === "ios" ? 28 : 20 }]} pointerEvents="none">
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  comboSummary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs, marginBottom: spacing.md },
  comboProgressRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  comboTitle: { ...typography.bodyStrong, color: colors.text },
  comboProgress: { ...typography.bodyStrong, color: colors.success },
  comboHint: { ...typography.caption, color: colors.muted, lineHeight: 17 },
  comboPriceRow: { flexDirection: "row", justifyContent: "space-between", marginTop: spacing.xs },
  comboMeta: { ...typography.body, color: colors.muted },
  comboAmount: { ...typography.bodyStrong },
  comboError: { ...typography.caption, color: colors.error, marginTop: spacing.xs },
  comboSelectedBtn: { backgroundColor: colors.success },
  comboFooter: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.surface },
  comboFooterText: { flex: 1 },
  comboFooterTitle: { ...typography.bodyStrong },
  comboFooterSub: { ...typography.caption, color: colors.muted, marginTop: 2 },
  comboContinue: { backgroundColor: colors.primary, borderRadius: radius.pill, minHeight: 44, paddingHorizontal: spacing.lg, alignItems: "center", justifyContent: "center" },
  comboContinueDisabled: { opacity: 0.45 },
  comboContinueText: { ...typography.bodyStrong, color: colors.white },
  dealBadge: {
    alignSelf: "flex-start",
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginBottom: spacing.sm,
  },
  dealBadgeText: { ...typography.caption, color: colors.white, fontWeight: "700" },
  subtitle: { ...typography.body, color: colors.muted, marginBottom: spacing.sm },
  hint: { ...typography.caption, color: colors.muted, marginBottom: spacing.md, lineHeight: 16 },
  limit: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: "700",
    marginBottom: spacing.sm,
  },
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
  imageLetter: { ...typography.h2, color: colors.muted },
  name: { ...typography.bodyStrong, paddingHorizontal: spacing.sm, marginTop: spacing.sm, minHeight: 40 },
  vendor: { ...typography.caption, paddingHorizontal: spacing.sm, color: colors.muted },
  price: { ...typography.bodyStrong, paddingHorizontal: spacing.sm, color: colors.text },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyBtnText: { ...typography.bodyStrong, fontSize: 18 },
  qty: { ...typography.bodyStrong, minWidth: 20, textAlign: "center" },
  addBtn: {
    flex: 1,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  addBtnText: { ...typography.bodyStrong, color: colors.white },
  replaceOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
    padding: spacing.lg,
  },
  replaceCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  replaceTitle: { ...typography.h2, fontSize: 18 },
  replaceBody: { ...typography.body, color: colors.muted, lineHeight: 20 },
  replaceActions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  replaceCancel: {
    flex: 1,
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  replaceCancelText: { ...typography.bodyStrong, color: colors.text },
  replaceConfirm: {
    flex: 1,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  replaceConfirmText: { ...typography.bodyStrong, color: colors.white },
  toast: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    backgroundColor: colors.dark,
    borderRadius: radius.pill,
    paddingVertical: 12,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    zIndex: 50,
  },
  toastText: { color: colors.white, fontWeight: "700", fontSize: 13 },
  detailOverlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
  detailBackdrop: { ...StyleSheet.absoluteFillObject },
  detailSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: "88%",
    overflow: "hidden",
    paddingBottom: Platform.OS === "ios" ? 28 : 16,
  },
  detailHandle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D4CFCA",
    marginTop: 10,
    marginBottom: 4,
  },
  detailClose: {
    position: "absolute",
    top: 14,
    right: 14,
    zIndex: 2,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  detailImage: { width: "100%", height: 220, backgroundColor: "#F0EBE6" },
  detailBody: { padding: spacing.lg, gap: 6 },
  vegTag: { fontSize: 11, fontWeight: "800", letterSpacing: 0.6 },
  detailName: { ...typography.h2, fontSize: 20, fontWeight: "800" },
  detailVendor: { ...typography.caption, color: colors.muted, fontWeight: "600" },
  detailDesc: { ...typography.body, color: colors.muted, lineHeight: 20, marginTop: 4 },
  detailPrice: { ...typography.h2, fontSize: 22, marginTop: 8 },
  detailMeta: { ...typography.caption, color: colors.muted },
  detailActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  menuBtn: {
    height: 48,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  menuBtnText: { ...typography.bodyStrong, color: colors.text },
  detailAddBtn: {
    flex: 1,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  detailQtyRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    height: 48,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
});
