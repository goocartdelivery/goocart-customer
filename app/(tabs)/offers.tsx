import { useCallback, useMemo } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { useCatalogStore } from "@/store/useCatalogStore";
import { useCartStore, useCartItemCount, useCartBill } from "@/store/useCartStore";
import { useStoreCartStore, useStoreCartItemCount, useStoreCartBill } from "@/store/useStoreCartStore";
import { useLocationStore } from "@/store/useLocationStore";
import { ServiceType } from "@/types";
import { OfferCard } from "@/components/offers/OfferCard";
import { EmptyState } from "@/components/EmptyState";
import { SkeletonBlock } from "@/components/SkeletonBlock";
import { colors, spacing, typography } from "@/theme";

function couponService(value?: string): ServiceType {
  const key = String(value ?? "FOOD").trim().toUpperCase().replace(/[\s-]+/g, "_");
  return (["FOOD", "GROCERY", "VEGETABLES", "MART", "MEDICINE", "MEAT", "BIKE_TAXI", "PARCEL"] as const).includes(key as ServiceType)
    ? key as ServiceType
    : "FOOD";
}

function label(service: ServiceType) {
  return service.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function OffersScreen() {
  const activeService = useActiveServiceStore((state) => state.active);
  const setActiveService = useActiveServiceStore((state) => state.setActive);
  const coupons = useCatalogStore((state) => state.coupons);
  const loaded = useCatalogStore((state) => state.loaded);
  const loadFailed = useCatalogStore((state) => state.loadFailed);
  const couponsScopeKey = useCatalogStore((state) => state.couponsScopeKey);
  const load = useCatalogStore((state) => state.load);
  const selectedLocation = useLocationStore((state) => state.selected);
  const foodCount = useCartItemCount();
  const storeCount = useStoreCartItemCount();
  const foodBill = useCartBill();
  const storeBill = useStoreCartBill();
  const applyFoodCoupon = useCartStore((state) => state.applyCoupon);
  const applyStoreCoupon = useStoreCartStore((state) => state.applyCoupon);

  useFocusEffect(useCallback(() => {
    void load(activeService, true);
  }, [activeService, load]));

  const rows = useMemo(() => coupons.filter((coupon) => couponService(coupon.service) === activeService), [activeService, coupons]);
  const activeCartCount = activeService === "FOOD" ? foodCount : storeCount;
  const activeSubtotal = activeService === "FOOD" ? foodBill.itemTotal : storeBill.itemTotal;
  const loading = Boolean(selectedLocation) && (!loaded || couponsScopeKey === null);

  const handleUseOffer = (service: ServiceType, code: string) => {
    if (service === "BIKE_TAXI" || service === "PARCEL") {
      setActiveService(service);
      router.push({ pathname: "/service/[type]", params: { type: service, couponCode: code } });
      return;
    }
    if (service === "FOOD" && foodCount > 0) {
      applyFoodCoupon(code);
      router.push("/(tabs)/cart");
      return;
    }
    if (storeCount > 0) {
      applyStoreCoupon(code);
      router.push("/(tabs)/cart");
      return;
    }
    setActiveService(service);
    router.push("/(tabs)/home");
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View style={styles.headerIcon}><Text style={styles.headerEmoji}>✦</Text></View>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Offers for you</Text>
          <Text style={styles.subtitle}>{label(activeService)} deals · branch-aware and ready to use</Text>
        </View>
      </View>
      <FlatList
        data={loading ? [] : rows}
        keyExtractor={(item) => item.code}
        renderItem={({ item }) => {
          const service = couponService(item.service);
          const isActiveCart = activeCartCount > 0 && service === activeService;
          const shortfall = isActiveCart && item.minOrder > 0 && !item.firstOrderOnly && !(item.targetProductIds?.length) ? Math.max(0, item.minOrder - activeSubtotal) : null;
          const canApplyToCart = service === "FOOD" ? foodCount > 0 : !["BIKE_TAXI", "PARCEL"].includes(service) && storeCount > 0;
          return <OfferCard coupon={item} canApplyToCart={canApplyToCart} shortfall={shortfall} onUse={() => handleUseOffer(service, item.code)} />;
        }}
        contentContainerStyle={rows.length ? styles.list : styles.emptyList}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={rows.length ? (
          <View style={styles.note}><Text style={styles.noteText}>Offers are checked again by GooCart at checkout, so the final bill stays accurate.</Text></View>
        ) : null}
        ListEmptyComponent={loading ? (
          <View style={styles.skeletonList}>
            {[0, 1, 2].map((item) => <SkeletonBlock key={item} width="100%" height={250} style={styles.skeletonCard} />)}
          </View>
        ) : selectedLocation ? (
          <EmptyState icon={loadFailed ? "alert" : "offer"} title={loadFailed ? "Offers couldn't load" : "No offers available yet"} copy={loadFailed ? "Check your connection and pull down to try again." : `New ${label(activeService).toLowerCase()} offers for your selected delivery location will appear here.`} />
        ) : (
          <EmptyState icon="map" title="Choose a delivery location" copy="Set your location to see offers available for your branch." />
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.lg, backgroundColor: colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  headerIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryMuted },
  headerEmoji: { fontSize: 26, color: colors.primary, fontWeight: "800" },
  headerCopy: { flex: 1, gap: 2 },
  title: { ...typography.h2, color: colors.text },
  subtitle: { ...typography.caption, color: colors.muted },
  list: { paddingTop: spacing.md, paddingBottom: 120 },
  emptyList: { flexGrow: 1, justifyContent: "center", paddingBottom: 70 },
  skeletonList: { paddingHorizontal: spacing.lg, gap: spacing.md },
  skeletonCard: { borderRadius: 20 },
  note: { marginHorizontal: spacing.lg, marginBottom: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: 12, backgroundColor: colors.successMuted },
  noteText: { ...typography.caption, color: colors.success, lineHeight: 18 },
});
