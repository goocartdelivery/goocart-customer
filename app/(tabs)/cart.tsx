import { useCallback, useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, LayoutAnimation, Platform, ScrollView, StyleSheet, UIManager, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { colors, spacing } from "@/theme";
import { OrderSegmented } from "@/orders/OrderSegmented";
import { CartHeader } from "@/components/cart/CartHeader";
import { RestaurantSummary } from "@/components/cart/RestaurantSummary";
import { CartItemRow } from "@/components/cart/CartItemRow";
import { CouponSection, CouponSuggestion } from "@/components/cart/CouponSection";
import { FreeDeliveryProgress } from "@/components/cart/FreeDeliveryProgress";
import { DeliveryInstructions } from "@/components/cart/DeliveryInstructions";
import { TipSection } from "@/components/cart/TipSection";
import { BillSummary } from "@/components/cart/BillSummary";
import { DeliveryAddressSection } from "@/components/cart/DeliveryAddressSection";
import { EmptyCart } from "@/components/cart/EmptyCart";
import { CheckoutBar } from "@/components/cart/CheckoutBar";
import { StoreCartSection } from "@/components/cart/StoreCartSection";
import { useAuthStore } from "@/store/useAuthStore";
import { useCartBill, useCartItemCount, useCartStore } from "@/store/useCartStore";
import { storeProductRef, useStoreCartBill, useStoreCartStore } from "@/store/useStoreCartStore";
import { usePricingStore } from "@/store/usePricingStore";
import { useCatalogStore } from "@/store/useCatalogStore";
import { useSelectedAddress } from "@/store/useAddressStore";
import { validateCoupon, validateStoreCoupon } from "@/services/CouponService";
import { couponEligibility, couponGiftLabel } from "@/services/PricingService";
import { restaurantService } from "@/services/RestaurantService";
import { confirmAction } from "@/utils/confirm";
import { CartLineItem, Restaurant } from "@/types";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

/** LayoutAnimation can throw / no-op on web — never let it block cart updates. */
const animate = () => {
  if (Platform.OS === "web") return;
  try {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  } catch {
    // ignore
  }
};

export default function CartScreen() {
  const items = useCartStore((s) => s.items);
  const restaurantId = useCartStore((s) => s.restaurantId);
  const restaurantName = useCartStore((s) => s.restaurantName);
  const couponCode = useCartStore((s) => s.couponCode);
  const instructions = useCartStore((s) => s.instructions);
  const tip = useCartStore((s) => s.tip);
  const updateQty = useCartStore((s) => s.updateQty);
  const removeLine = useCartStore((s) => s.removeLine);
  const applyCoupon = useCartStore((s) => s.applyCoupon);
  const removeCoupon = useCartStore((s) => s.removeCoupon);
  const toggleInstruction = useCartStore((s) => s.toggleInstruction);
  const setTip = useCartStore((s) => s.setTip);
  const clear = useCartStore((s) => s.clear);

  const coupons = useCatalogStore((s) => s.coupons);
  const pricing = usePricingStore((s) => s.settings);
  const user = useAuthStore((s) => s.user);
  const selectedAddress = useSelectedAddress();
  const bill = useCartBill();
  const totalItems = useCartItemCount();
  const storeItemCount = useStoreCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));
  const storeItems = useStoreCartStore((s) => s.items);
  const storeCouponCode = useStoreCartStore((s) => s.couponCode);
  const storeBill = useStoreCartBill();
  const storeAdd = useStoreCartStore((s) => s.addItem);
  const storeUpdateQty = useStoreCartStore((s) => s.updateQty);
  const storeRemove = useStoreCartStore((s) => s.removeLine);
  const storeClear = useStoreCartStore((s) => s.clear);
  const storeApplyCoupon = useStoreCartStore((s) => s.applyCoupon);
  const storeRemoveCoupon = useStoreCartStore((s) => s.removeCoupon);

  const [couponInput, setCouponInput] = useState("");
  const [couponError, setCouponError] = useState("");
  const [couponNotice, setCouponNotice] = useState("");
  const [storeCouponInput, setStoreCouponInput] = useState("");
  const [storeCouponError, setStoreCouponError] = useState("");
  const [customTip, setCustomTip] = useState("");
  const [hideFreeDelivery, setHideFreeDelivery] = useState(false);
  const [cartTab, setCartTab] = useState<"FOOD" | "STORE">("FOOD");

  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!restaurantId) return;
      let cancelled = false;
      restaurantService
        .getRestaurantWithMenu(restaurantId)
        .then((data) => {
          if (!cancelled) setRestaurant(data?.restaurant ?? null);
        })
        .catch(() => {
          if (!cancelled) setRestaurant(null);
        });
      return () => {
        cancelled = true;
      };
    }, [restaurantId])
  );

  // A single eligibility source of truth for the currently-applied coupon,
  // joined to the same pricing pass that produces the bill — so the offer UI
  // and the amounts can never disagree again.
  const appliedCoupon = useMemo(
    () => (couponCode ? coupons.find((c) => c.code.toLowerCase() === couponCode.toLowerCase()) ?? null : null),
    [couponCode, coupons],
  );

  // Revalidation: if the applied coupon stops being effective after a cart
  // change (quantity reduced, an item removed, etc.), drop it automatically.
  // This keeps the cart, the bill, checkout and the backend's authoritative
  // resolveCoupon all in agreement instead of failing at the last step. The
  // notice is surfaced via a microtask so it doesn't trigger a synchronous
  // setState inside the effect body.
  useEffect(() => {
    if (!couponCode) return;
    if (items.length === 0) {
      removeCoupon();
      return;
    }
    const elig = bill.couponEligibility;
    if (!(appliedCoupon && elig && !elig.eligible)) return;
    removeCoupon();
    const code = appliedCoupon.code;
    const message =
      elig.reason === "MIN_NOT_REACHED"
        ? `${code} no longer applies — add eligible items worth ₹${Math.ceil(elig.shortfall)} more to use it.`
        : `${code} was removed as it no longer applies to this cart.`;
    const t = setTimeout(() => setCouponNotice(message), 0);
    return () => clearTimeout(t);
  }, [couponCode, items.length, appliedCoupon, bill.couponEligibility, removeCoupon]);

  const suggestions = useMemo<CouponSuggestion[]>(() => {
    if (couponCode || items.length === 0) return [];
    const result: CouponSuggestion[] = [];
    for (const c of coupons) {
      if (c.type === "FREE_DELIVERY") continue;
      if (result.length >= 3) break;
      const elig = couponEligibility(c, restaurantId, items, pricing);
      result.push({ code: c.code, title: c.title || c.description, available: elig?.eligible ?? false });
    }
    return result;
  }, [coupons, couponCode, restaurantId, items, pricing]);

  // Free-delivery smart savings: driven entirely by the live FREE_DELIVERY
  // coupon's min-order — never hardcoded. "Unlocked" means the cart currently
  // qualifies for free delivery; "effective" means free delivery is actually
  // being applied (the coupon is on and the delivery fee is ₹0 in the bill).
  const freeDeliveryCoupon = useMemo(() => coupons.find((c) => c.type === "FREE_DELIVERY") ?? null, [coupons]);
  const freeDeliveryElig = useMemo(
    () => (freeDeliveryCoupon && items.length ? couponEligibility(freeDeliveryCoupon, restaurantId, items, pricing) : null),
    [freeDeliveryCoupon, restaurantId, items, pricing],
  );
  const freeDeliveryUnlocked = freeDeliveryElig?.eligible ?? false;
  const freeDeliveryEffective = bill.freeDeliveryApplied;

  const savings = bill.restaurantDiscount + bill.couponDiscount;

  const proceedToCheckout = () => {
    if (!user) {
      router.push({ pathname: "/login", params: { returnTo: "/checkout" } });
      return;
    }
    router.push("/checkout");
  };

  const handleClear = () => {
    confirmAction("Clear cart?", "This will remove all items from your cart.", () => {
      animate();
      clear();
    }, "Clear");
  };

  const handleRemove = (item: CartLineItem) => {
    confirmAction(`Remove ${item.name}?`, "This item will be removed from your cart.", () => {
      animate();
      removeLine(item.lineId);
    }, "Remove");
  };

  const handleQty = (item: CartLineItem, delta: number) => {
    if (item.quantity <= 1 && delta < 0) {
      // Removing last unit — drop the line without a confirm so − always responds.
      animate();
      removeLine(item.lineId);
      return;
    }
    animate();
    updateQty(item.lineId, delta);
  };

  const submitCoupon = (code?: string) => {
    const rawCode = code ?? couponInput.trim();
    if (!rawCode) return;
    // Existence + already-applied checks (from the catalog list).
    const exists = validateCoupon(coupons, rawCode, restaurantId, items, couponCode ?? undefined);
    if (!exists.ok && exists.reason !== "MIN_NOT_REACHED" && exists.reason !== "NOT_APPLICABLE") {
      setCouponError(exists.message);
      return;
    }
    if (couponCode && couponCode.toUpperCase() === rawCode.toUpperCase()) {
      setCouponError("This coupon is already applied.");
      return;
    }
    const coupon = coupons.find((c) => c.code.toLowerCase() === rawCode.toLowerCase());
    if (!coupon) {
      setCouponError("This coupon code doesn't exist.");
      return;
    }
    // Eligibility decided by the same engine that prices the bill, so a code
    // that passes here guarantees the order won't be rejected at checkout.
    const elig = couponEligibility(coupon, restaurantId, items, pricing);
    if (!elig?.eligible) {
      setCouponError(
        elig?.reason === "MIN_NOT_REACHED"
          ? `Add eligible items worth ₹${Math.ceil(elig.shortfall)} more to use this coupon.`
          : "This offer does not apply to this cart.",
      );
      return;
    }
    animate();
    applyCoupon(coupon.code);
    setCouponError("");
    setCouponNotice("");
    setCouponInput("");
  };

  const handleRemoveCoupon = () => {
    animate();
    removeCoupon();
  };

  const handleTip = (amount: number) => {
    animate();
    setTip(tip === amount ? 0 : amount);
  };

  const handleStoreInc = (lineId: string) => {
    const item = storeItems.find((i) => i.lineId === lineId);
    if (!item) return;
    animate();
    storeAdd(storeProductRef({ id: item.productId, service: item.service, name: item.name, imageUrl: item.imageUrl, price: item.unitPrice, variantId: item.variantId, variantName: item.variantName, unit: item.unit, prescriptionRequired: item.prescriptionRequired }));
  };
  const handleStoreDec = (lineId: string) => {
    const item = storeItems.find((i) => i.lineId === lineId);
    if (!item) return;
    animate();
    if (item.quantity <= 1) {
      storeRemove(lineId);
      return;
    }
    storeUpdateQty(lineId, -1);
  };
  const handleStoreRemove = (lineId: string) => {
    const item = storeItems.find((i) => i.lineId === lineId);
    confirmAction(`Remove ${item?.name ?? "item"}?`, "This item will be removed from your Store Cart.", () => {
      animate();
      storeRemove(lineId);
    }, "Remove");
  };
  const handleStoreClear = () => {
    confirmAction(
      "Clear Store Cart?",
      "This will remove all Grocery, Vegetables, Mart, Medicine and Meat items from your Store Cart.",
      () => {
        animate();
        storeClear();
      },
      "Clear",
    );
  };
  const submitStoreCoupon = (code?: string) => {
    const rawCode = (code ?? storeCouponInput).trim();
    if (!rawCode) {
      setStoreCouponError("Enter a coupon code.");
      return;
    }
    const result = validateStoreCoupon(
      coupons,
      rawCode,
      storeItems.map((i) => ({ productId: i.productId, category: i.category, lineTotal: i.lineTotal, service: i.service })),
      storeCouponCode,
    );
    if (!result.ok) {
      setStoreCouponError(result.message);
      return;
    }
    animate();
    storeApplyCoupon(result.coupon.code);
    setStoreCouponError("");
    setStoreCouponInput("");
  };

  const goToStoreCheckout = () => {
    if (!user) {
      router.push({ pathname: "/login", params: { returnTo: "/checkout/store" } });
      return;
    }
    router.push("/checkout/store");
  };

  const appliedFoodCoupon = couponCode ? coupons.find((c) => c.code.toLowerCase() === couponCode.toLowerCase()) ?? null : null;
  const foodGiftNote = couponGiftLabel(appliedFoodCoupon);
  const storeSuggestions: CouponSuggestion[] = coupons
    .filter((c) => c.service && ["Grocery", "Vegetables", "Mart", "Medicine", "Meat"].includes(c.service))
    .slice(0, 4)
    .map((c) => ({
      code: c.code,
      title: c.title || c.description || c.code,
      available: validateStoreCoupon(
        coupons,
        c.code,
        storeItems.map((i) => ({ productId: i.productId, category: i.category, lineTotal: i.lineTotal })),
        storeCouponCode,
      ).ok,
    }));

  const addMore = () => {
    if (restaurantId) router.push({ pathname: "/food/restaurant/[id]", params: { id: restaurantId } });
  };

  const foodHasItems = items.length > 0;
  const storeHasItems = storeItems.length > 0;
  const headerCount = totalItems + storeItemCount;

  const cartTabs: { key: "FOOD" | "STORE"; label: string }[] = [
    { key: "FOOD", label: totalItems > 0 ? `Food (${totalItems})` : "Food" },
    { key: "STORE", label: storeItemCount > 0 ? `Store (${storeItemCount})` : "Store" },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <CartHeader itemCount={headerCount} restaurantName={restaurantName} onClear={foodHasItems ? handleClear : undefined} />
      <View style={styles.tabWrap}>
        <OrderSegmented options={cartTabs} value={cartTab} onChange={setCartTab} />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.flex} keyboardVerticalOffset={4}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {cartTab === "FOOD" ? (
            <View style={styles.domain}>
              {foodHasItems ? (
                <>
                  <RestaurantSummary restaurant={restaurant} restaurantName={restaurantName} onOpenRestaurant={addMore} onAddMore={addMore} />

                  {!hideFreeDelivery && freeDeliveryCoupon ? (
                    <FreeDeliveryProgress
                      qualifyingTotal={bill.itemTotal}
                      deliveryFee={pricing.deliveryFee}
                      freeDeliveryCoupon={freeDeliveryCoupon}
                      unlocked={freeDeliveryUnlocked}
                      effective={freeDeliveryEffective}
                      onApply={() => submitCoupon(freeDeliveryCoupon.code)}
                      onSkip={() => setHideFreeDelivery(true)}
                    />
                  ) : null}

                  <View style={styles.itemsCard}>
                    {items.map((item) => (
                      <CartItemRow key={item.lineId} item={item} onChangeQty={(d) => handleQty(item, d)} onRemove={() => handleRemove(item)} />
                    ))}
                  </View>

                  <DeliveryAddressSection address={selectedAddress} onManageAddress={() => router.push("/checkout/address")} />

                  <CouponSection
                    appliedCode={couponCode}
                    inputValue={couponInput}
                    error={couponError}
                    notice={couponNotice || null}
                    suggestions={suggestions}
                    savings={bill.couponDiscount}
                    onInputChange={(t) => {
                      setCouponInput(t);
                      setCouponError("");
                    }}
                    onApply={() => submitCoupon()}
                    onRemove={handleRemoveCoupon}
                    onApplySuggestion={(code) => submitCoupon(code)}
                    onViewAll={() => router.push("/(tabs)/home")}
                  />

                  <DeliveryInstructions instructions={instructions} onToggle={toggleInstruction} />

                  <TipSection
                    tip={tip}
                    customTip={customTip}
                    onSelectPreset={handleTip}
                    onCustomChange={(digits, value) => {
                      setCustomTip(digits);
                      animate();
                      setTip(value);
                    }}
                  />

                  <BillSummary bill={bill} couponCode={couponCode} giftNote={foodGiftNote ? `Coupon includes ${foodGiftNote}` : null} />

                  <CheckoutBar itemCount={totalItems} total={bill.total} savings={savings} onPress={proceedToCheckout} />
                </>
              ) : (
                <EmptyCart mode="food" onExplore={() => router.push("/food")} />
              )}
            </View>
          ) : (
            <View style={styles.domain}>
              {storeHasItems ? (
                <>
                  <StoreCartSection
                    items={storeItems}
                    bill={storeBill}
                    onInc={handleStoreInc}
                    onDec={(lineId) => {
                      animate();
                      handleStoreDec(lineId);
                    }}
                    onRemove={handleStoreRemove}
                    onClear={handleStoreClear}
                    onCheckout={goToStoreCheckout}
                  />
                  <CouponSection
                    appliedCode={storeCouponCode}
                    inputValue={storeCouponInput}
                    error={storeCouponError}
                    suggestions={storeSuggestions}
                    savings={0}
                    onInputChange={(t) => {
                      setStoreCouponInput(t);
                      setStoreCouponError("");
                    }}
                    onApply={() => submitStoreCoupon()}
                    onRemove={() => {
                      animate();
                      storeRemoveCoupon();
                    }}
                    onApplySuggestion={(code) => submitStoreCoupon(code)}
                    onViewAll={() => router.push("/(tabs)/home")}
                  />
                </>
              ) : (
                <EmptyCart mode="store" onExplore={() => router.push("/(tabs)/home")} />
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  tabWrap: { marginTop: spacing.sm },
  scroll: { padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xl },
  domain: { gap: spacing.lg },
  itemsCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
  },
});
