import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { HomeBannerCarousel } from "@/components/home/HomeBannerCarousel";
import { ServiceSearch } from "@/components/home/ServiceSearch";
import { ServiceTabs } from "@/components/home/ServiceTabs";
import { ServiceSubcategoryStrip } from "@/components/home/ServiceSubcategoryStrip";
import { ServiceBenefits } from "@/components/home/ServiceBenefits";
import { VegetableComboEntry } from "@/components/home/VegetableComboEntry";
import { PublishedHomepageSections } from "@/components/home/PublishedHomepageSections";
import { fetchPublishedHomepage, PublishedHomepage } from "@/services/HomepageService";
import { BrandsSection } from "@/components/home/BrandsSection";
import { OffersSection } from "@/components/home/OffersSection";
import { StoresSection } from "@/components/home/StoresSection";
import { ProductSection } from "@/components/home/ProductSection";
import { JobBookingCard } from "@/components/home/JobBookingCard";
import { GroceryHomeSections } from "@/components/home/GroceryHomeSections";
import { MedicineHomeSections } from "@/components/home/MedicineHomeSections";
import { SubCategoryProductSection } from "@/components/home/SubCategoryProductSection";
import { FoodDishSection } from "@/components/home/FoodDishSection";
import { RecentTripsSection } from "@/components/home/RecentTripsSection";
import { RestaurantCard } from "@/components/RestaurantCard";
import { HomeFeedSkeleton, RestaurantCardSkeleton } from "@/components/SkeletonBlock";
import { Icon } from "@/components/Icon";
import { OutOfServiceAreaState } from "@/components/OutOfServiceAreaState";
import { SectionHeader } from "@/components/SectionHeader";
import { RecommendedSection } from "@/components/RecommendedSection";
import { restaurantService } from "@/services/RestaurantService";
import { serviceToRecCategory } from "@/services/RecommendationService";
import { HomeCategory, serviceConfig } from "@/constants/serviceHome";
import { isOutsideServiceArea } from "@/constants/serviceArea";
import { formatReadableAddress, getReadableLocationName } from "@/utils/locationAddress";
import { colors, radius, spacing, typography } from "@/theme";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { useLocationStore } from "@/store/useLocationStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useFavoritesStore } from "@/store/useFavoritesStore";
import { useCategorySelectionStore, categoryForService } from "@/store/useCategorySelectionStore";
import { useServiceHomeStore, useServiceProducts } from "@/store/useServiceHomeStore";
import { filterRestaurantsByCategory } from "@/utils/foodFilter";
import { normalizeRestaurantData } from "@/utils/restaurantNormalization";
import { Restaurant } from "@/types";

// Matches the tab-bar content height in (tabs)/_layout.tsx + estimated sticky
// cart bar height + gap, used as bottom scroll clearance on product services so
// the last product card scrolls fully above the fixed store cart bar.
const TAB_BAR_CONTENT_HEIGHT = 58;
const STICKY_CART_CLEARANCE = 84;
// Leave the floating live-order banner clear of the last feed cards so it
// doesn't cover promotions or restaurant tiles while the customer scrolls.
const ACTIVE_ORDER_BAR_CLEARANCE = 76;

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "");
  const val = clean.length === 3
    ? clean.split("").map((c) => c + c).join("")
    : clean;
  const num = parseInt(val, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}
function relativeLuminance({ r, g, b }: { r: number; g: number; b: number }) {
  const srgb = (n: number) => {
    const v = n / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
}

// Text / icon colors that stay readable on top of a service's primary color.
// Dark/strong themes get white; light themes (e.g. Bike Taxi's yellow) get dark.
type HeaderForeground = { text: string; icon: string; pinBg: string; profile: string };
function pickForegroundColor(bg: string): HeaderForeground {
  const L = relativeLuminance(hexToRgb(bg));
  if (L > 0.45) {
    return { text: "#0F172A", icon: "#0F172A", pinBg: "rgba(15,23,42,0.08)", profile: "#0F172A" };
  }
  return { text: "#FFFFFF", icon: "#FFFFFF", pinBg: "rgba(255,255,255,0.18)", profile: "#FFFFFF" };
}

const HEADER_COLOR_TRANSITION_MS = 380;

/** Header title/subtitle for the active delivery place. */
function locationDisplay(location: { label: string; city: string; address: string; region?: string } | null) {
  if (!location) {
    return { title: "Select location", subtitle: "Tap to set your delivery address" };
  }
  const label = location.label?.trim() || "";
  const address = location.address?.trim() || "";
  const city = location.city?.trim() || "";
  const isPlaceholder =
    !label ||
    label.toLowerCase() === "current location" ||
    ((!address || address.toLowerCase() === "current location") && (!city || city.toLowerCase() === "current location"));

  if (isPlaceholder) {
    return { title: "Set location", subtitle: "Tap to choose a delivery place" };
  }

  const title = getReadableLocationName(label, address, city);
  const readableAddress = formatReadableAddress([address], city || location.region?.trim() || "Address details unavailable");
  const subtitle =
    readableAddress && readableAddress.toLowerCase() !== title.toLowerCase()
      ? readableAddress
      : city && city.toLowerCase() !== title.toLowerCase()
        ? city
        : location.region?.trim() || "";
  return { title, subtitle };
}

export default function HomeScreen() {
  const active = useActiveServiceStore((s) => s.active);
  const config = serviceConfig(active);

  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === "android" ? 8 : 0);

  const location = useLocationStore((s) => s.selected);
  const { title: locationTitle, subtitle: locationSubtitle } = locationDisplay(location);
  const outOfServiceArea = Boolean(
    location && isOutsideServiceArea({ latitude: location.latitude, longitude: location.longitude }),
  );
  const user = useAuthStore((s) => s.user);
  const isFavorite = useFavoritesStore((s) => s.isFavorite);
  const toggleFav = useFavoritesStore((s) => s.toggle);

  const [refreshing, setRefreshing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  // Food feed skeleton until the first restaurant list resolves.
  const [foodFeedLoading, setFoodFeedLoading] = useState(true);
  const [publishedHomepage, setPublishedHomepage] = useState<PublishedHomepage | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPublishedHomepage(null);
    fetchPublishedHomepage(active).then((page) => {
      if (!cancelled) setPublishedHomepage(page.components.length > 0 ? page : null);
    }).catch(() => {
      // The existing service feed remains the safe fallback if publishing is
      // unavailable or no branch configuration has been published.
      if (!cancelled) setPublishedHomepage(null);
    });
    return () => { cancelled = true; };
  }, [active, location?.latitude, location?.longitude, location?.pincode, refreshTick]);

  useEffect(() => {
    if (active === "FOOD") setFoodFeedLoading(true);
  }, [active]);

  // Selected subcategory (Food + product services). Stored service-tagged so
  // switching services never leaks a stale selection, and shared with the
  // standalone search screen so search stays scoped to the active subcategory.
  const selection = useCategorySelectionStore((s) => s.selection);
  const setCategory = useCategorySelectionStore((s) => s.setCategory);
  const selectedCategory = categoryForService(selection, active);

  const onSelectCategory = (c: HomeCategory | null) => {
    setCategory(active, c);
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if (active === "FOOD") {
      setRefreshTick((t) => t + 1);
    } else {
      await useServiceHomeStore.getState().loadProducts(active, true);
    }
    setRefreshing(false);
  }, [active]);

  // Header color transition. The prev/target colors follow the store's single
  // `active` value (kept here in state — the React-sanctioned "adjust state
  // during render" pattern) and `colorProgress` animates 0→1 on every change,
  // smoothly interpolating between the two theme colors.
  const [headerColors, setHeaderColors] = useState<{ active: string; from: string; to: string }>({
    active,
    from: config.theme.primary,
    to: config.theme.primary,
  });
  if (headerColors.active !== active) {
    setHeaderColors({ active, from: headerColors.to, to: config.theme.primary });
  }

  const [colorProgress] = useState(() => new Animated.Value(1));
  useEffect(() => {
    colorProgress.setValue(0);
    Animated.timing(colorProgress, {
      toValue: 1,
      duration: HEADER_COLOR_TRANSITION_MS,
      useNativeDriver: false,
      easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    }).start();
  }, [headerColors.to, colorProgress]);

  const animatedHeaderColor = useMemo(
    () =>
      colorProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [headerColors.from, headerColors.to],
        extrapolate: "clamp",
      }),
    [headerColors.from, headerColors.to, colorProgress],
  );

  // Foreground contrast is decided by the active theme color (single source of
  // truth): white text/icons on strong colors, dark on light ones (e.g. Bike
  // Taxi's yellow). The header CONTENT stays pristine — only its background
  // color interpolates.
  const headerForeground = pickForegroundColor(config.theme.primary);

  const scrollPaddingBottom = config.kind === "products"
    ? TAB_BAR_CONTENT_HEIGHT + bottomInset + STICKY_CART_CLEARANCE + ACTIVE_ORDER_BAR_CLEARANCE
    : spacing.xxl + ACTIVE_ORDER_BAR_CLEARANCE;

  const showFoodSkeleton = config.kind === "food" && foodFeedLoading && !selectedCategory;

  return (
    // Top inset is applied on the colored header itself so the theme color
    // runs edge-to-edge under the status bar (no white gap above the pill).
    <SafeAreaView style={styles.safe} edges={[]}>
      {/* ===== Top Header (background = active service theme color) ===== */}
      <Animated.View
        style={[
          styles.header,
          {
            backgroundColor: animatedHeaderColor,
            paddingTop: insets.top + 12,
          },
        ]}
      >
        <Pressable style={styles.locationWrap} onPress={() => router.push("/location")} accessibilityRole="button">
          <View style={[styles.locationPin, { backgroundColor: headerForeground.pinBg }]}>
            <Icon name="location" size={18} color={headerForeground.icon} />
          </View>
          <View style={styles.locationText}>
            <Text style={[styles.deliveringTo, { color: headerForeground.icon }]}>Delivering to</Text>
            <View style={styles.locationTitleRow}>
              <Text style={[styles.locationLabel, { color: headerForeground.text }]} numberOfLines={1} ellipsizeMode="tail">
                {locationTitle}
              </Text>
              {locationSubtitle ? (
                <Text style={[styles.locationPlace, { color: headerForeground.icon }]} numberOfLines={1} ellipsizeMode="tail">
                  {locationSubtitle}
                </Text>
              ) : null}
              <Icon name="chevronDown" size={15} color={headerForeground.icon} />
            </View>
          </View>
        </Pressable>

        <View style={styles.headerRight}>
          <Pressable
            style={[styles.profileAvatar, { backgroundColor: headerForeground.profile }]}
            onPress={() => router.push("/(tabs)/account")}
            accessibilityLabel="Account"
          >
            <Text style={[styles.profileText, { color: config.theme.primary }]}>
              {(user?.name ?? "G").slice(0, 1).toUpperCase()}
            </Text>
          </Pressable>
        </View>
      </Animated.View>

      <Animated.ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: scrollPaddingBottom }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.primary} />}
      >
        {/* Food / Grocery / … tabs, then search directly under them.
            When a subcategory (Biryani/Pizza/…) is selected, hide the global
            search + promo carousel — the category view already has its own
            "Search within …" bar. */}
        <ServiceTabs />
        {outOfServiceArea ? (
          <OutOfServiceAreaState />
        ) : (
          <>
            {config.type !== "MART" ? (
              <ServiceSubcategoryStrip selectedCategory={selectedCategory} onSelectCategory={onSelectCategory} refreshTick={refreshTick} />
            ) : null}
            {(config.kind === "food" || config.kind === "products") && !selectedCategory ? (
              <View style={styles.searchWrap}>
                <ServiceSearch />
              </View>
            ) : null}

            {/* FadeSlide wraps banner + feed so it transitions on tab switch */}
            <FadeSlide trigger={active}>
              {publishedHomepage && !selectedCategory ? (
                <>
                  <PublishedHomepageSections service={active} components={publishedHomepage.components} />
                  {config.kind === "job" ? <JobContent service={active} /> : null}
                </>
              ) : (
                <>
                  {!selectedCategory ? <HomeBannerCarousel /> : null}
                  {!selectedCategory && active === "VEGETABLES" ? <VegetableComboEntry /> : null}
                  {!selectedCategory && config.kind !== "job" ? <ServiceBenefits service={active} /> : null}
                  {config.type === "MART" ? (
                    <ServiceSubcategoryStrip layout="grid" selectedCategory={selectedCategory} onSelectCategory={onSelectCategory} refreshTick={refreshTick} />
                  ) : null}
                  {config.kind === "food" ? (
                    <>
                      {showFoodSkeleton ? <HomeFeedSkeleton /> : null}
                      <FoodContent
                        key={active}
                        refreshTick={refreshTick}
                        isFavorite={isFavorite}
                        toggleFav={toggleFav}
                        selectedCategory={selectedCategory}
                        suppressBody={showFoodSkeleton}
                        onLoadingChange={setFoodFeedLoading}
                      />
                    </>
                  ) : config.kind === "products" ? (
                    <ProductContent key={active} config={config} refreshTick={refreshTick} selectedCategory={selectedCategory} />
                  ) : (
                    <JobContent key={active} service={active} />
                  )}
                </>
              )}
            </FadeSlide>
          </>
        )}
      </Animated.ScrollView>
    </SafeAreaView>
  );
}

/* ===================== Food portal ===================== */

function FoodContent({
  refreshTick,
  isFavorite,
  toggleFav,
  selectedCategory,
  suppressBody = false,
  onLoadingChange,
}: {
  refreshTick: number;
  isFavorite: (id: string) => boolean;
  toggleFav: (id: string) => void;
  selectedCategory: HomeCategory | null;
  suppressBody?: boolean;
  onLoadingChange?: (loading: boolean) => void;
}) {
  const location = useLocationStore((s) => s.selected);
  const config = serviceConfig("FOOD");
  const [vegOnly, setVegOnly] = useState(false);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restaurantsLoading, setRestaurantsLoading] = useState(true);
  const [restaurantsError, setRestaurantsError] = useState<string | null>(null);
  const hasLoadedOnce = useRef(false);

  // Restaurant cards always come from the live catalog API. If the request
  // fails or no restaurants are open, show that state instead of demo data.
  useEffect(() => {
    let cancelled = false;
    setRestaurantsLoading(true);
    // Full-page skeleton only on the first load — pull-to-refresh keeps the
    // existing feed visible behind RefreshControl.
    if (!hasLoadedOnce.current) onLoadingChange?.(true);
    restaurantService
      .listRestaurants({ latitude: location?.latitude, longitude: location?.longitude })
      .then((list) => {
        if (cancelled) return;
        const open = normalizeRestaurantData(list.filter((r) => r.isOpen));
        setRestaurants(open);
        setRestaurantsError(null);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Restaurant API error:", error);
        setRestaurants([]);
        setRestaurantsError(error instanceof Error ? error.message : "Could not load restaurants.");
      })
      .finally(() => {
        if (!cancelled) {
          hasLoadedOnce.current = true;
          setRestaurantsLoading(false);
          onLoadingChange?.(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [refreshTick, onLoadingChange, location?.latitude, location?.longitude]);

  // Live restaurants are restricted to the selected food subcategory. A null
  // selection means "All Food" (no subcategory filter).
  const byCategory = useMemo(
    () => filterRestaurantsByCategory(restaurants, selectedCategory),
    [restaurants, selectedCategory],
  );

  // The Veg toggle filters the live restaurant list.
  const visible = useMemo(
    () => (vegOnly ? byCategory.filter((r) => r.vegOnly) : byCategory),
    [byCategory, vegOnly],
  );
  const fastDelivery = useMemo(
    () => [...byCategory].sort((a, b) => a.deliveryTimeMin - b.deliveryTimeMin).slice(0, 6),
    [byCategory],
  );

  // A selected subcategory (Biryani/Pizza/…) swaps the content area below the
  // strip to that subcategory's real dishes (catalog-backed grid). "All"
  // restores the full food homepage sections.
  if (selectedCategory) {
    return <FoodDishSection category={selectedCategory} accent={config.theme.primary} primaryMuted={config.theme.primaryMuted} />;
  }

  // Parent is showing HomeFeedSkeleton for the sections below categories.
  if (suppressBody) return null;

  return (
    <>
      <View style={styles.section}>
        <RecommendedSection category="food" />
      </View>

      <View style={styles.popularSection}>
        <View style={styles.sectionHeaderRow}>
          <Text style={typography.h2}>Popular Near You</Text>
          <View style={styles.vegToggleWrap}>
            <Text style={styles.vegLabel}>VEG</Text>
            <Switch
              value={vegOnly}
              onValueChange={setVegOnly}
              trackColor={{ false: "#E7E4E1", true: colors.success }}
              thumbColor={colors.white}
              ios_backgroundColor="#E7E4E1"
              style={styles.vegSwitch}
              accessibilityLabel="Vegetarian only"
            />
          </View>
        </View>
        {restaurantsLoading ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
            {[1, 2, 3].map((i) => (
              <RestaurantCardSkeleton key={i} />
            ))}
          </ScrollView>
        ) : visible.length === 0 ? (
          <Text style={styles.offlineText}>
            {restaurantsError ? `Couldn’t load restaurants: ${restaurantsError}` : "No restaurants right now."}
          </Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
            {visible.map((r) => (
              <RestaurantCard
                key={r.id}
                restaurant={r}
                favorite={isFavorite(r.id)}
                onToggleFav={() => toggleFav(r.id)}
                onPress={() => router.push({ pathname: "/food/restaurant/[id]", params: { id: r.id } })}
              />
            ))}
          </ScrollView>
        )}
      </View>

      {fastDelivery.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Fast Delivery" subtitle="Quickest first" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
            {fastDelivery.map((r) => (
              <RestaurantCard
                key={r.id}
                restaurant={r}
                favorite={isFavorite(r.id)}
                onToggleFav={() => toggleFav(r.id)}
                onPress={() => router.push({ pathname: "/food/restaurant/[id]", params: { id: r.id } })}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title="Offers for you" subtitle="Live discounts & coupons" />
        <OffersSection />
      </View>

    </>
  );
}

/* ===================== Grocery / Veg / Mart portal ===================== */

function ProductContent({
  config,
  refreshTick,
  selectedCategory,
}: {
  config: ReturnType<typeof serviceConfig>;
  refreshTick: number;
  selectedCategory: HomeCategory | null;
}) {
  const products = useServiceProducts(config.type);

  useEffect(() => {
    void useServiceHomeStore.getState().loadProducts(config.type, refreshTick > 0);
  }, [refreshTick, config.type]);

  // A selected subcategory (Fruits/Dairy/…/Cleaning) swaps the content area
  // below the strip to that subcategory's real, server-scoped product grid.
  // "All" restores the full service homepage sections.
  if (selectedCategory) {
    return <SubCategoryProductSection config={config} category={selectedCategory} />;
  }

  if (config.type === "GROCERY") {
    return <GroceryHomeSections selectedCategory={selectedCategory} />;
  }

  if (config.type === "MEDICINE") {
    return <MedicineHomeSections selectedCategory={selectedCategory} />;
  }

  return (
    <>
      <View style={styles.section}>
        <RecommendedSection category={serviceToRecCategory(config.type)} />
      </View>

      {config.type !== "VEGETABLES" && products.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title={`Popular ${config.tabLabel} stores`} subtitle="Live stock from vendors near you" />
          <StoresSection products={products} service={config.type} />
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title={`Fresh ${config.tabLabel} picks`} subtitle="Pay at checkout \u2022 Live pricing" />
        <ProductSection config={config} category={null} />
      </View>

      <View style={styles.section}>
        <SectionHeader title="Offers for you" subtitle="Live discounts & coupons" />
        <OffersSection />
      </View>

      <View style={styles.section}>
        <SectionHeader title={`Top ${config.tabLabel} brands`} />
        <BrandsSection brands={config.brands} service={config.type} />
      </View>
    </>
  );
}

/* ===================== Bike Taxi / Parcel portal ===================== */

function JobContent({ service }: { service: ReturnType<typeof serviceConfig>["type"] }) {
  const config = serviceConfig(service);
  return (
    <>
      <View style={styles.section}>
        <SectionHeader title={config.type === "BIKE_TAXI" ? "Book a ride" : "Send a parcel"} subtitle="Set pickup & drop to see the live fare" />
        <JobBookingCard config={config} />
      </View>

      <View style={styles.section}>
        <SectionHeader title="Recent trips" subtitle="Tap to view details" />
        <RecentTripsSection service={service} />
      </View>
    </>
  );
}

/* ===================== Transition helper ===================== */

function FadeSlide({ trigger, children }: { trigger: string; children: React.ReactNode }) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(14));

  useEffect(() => {
    opacity.setValue(0);
    translateY.setValue(14);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 280, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 280, useNativeDriver: true }),
    ]).start();
  }, [trigger, opacity, translateY]);

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      {children}
    </Animated.View>
  );
}

/* ===================== Styles ===================== */

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.sm },

  // -------- Header --------
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingBottom: 14,
    backgroundColor: colors.surface,
    gap: spacing.md,
    elevation: 4,
  },
  locationWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minWidth: 0,
    paddingVertical: 2,
  },
  locationPin: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primaryMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  locationText: { flex: 1, minWidth: 0, justifyContent: "center" },
  deliveringTo: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "500",
    lineHeight: 14,
    opacity: 0.9,
  },
  locationTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
    maxWidth: "100%",
    minWidth: 0,
  },
  // Highlighted place label (Home / Work / city) — stays prominent.
  locationLabel: {
    flexShrink: 0,
    maxWidth: "42%",
    color: colors.dark,
    fontSize: 17,
    fontWeight: "800",
    lineHeight: 22,
  },
  // Area / address beside the label — smaller, truncates with …
  locationPlace: {
    flex: 1,
    minWidth: 0,
    color: colors.muted,
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 16,
    opacity: 0.9,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
  },
  profileAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.dark,
    alignItems: "center",
    justifyContent: "center",
  },
  profileText: { color: colors.white, fontSize: 15, fontWeight: "800" },

  // -------- Search under categories --------
  searchWrap: { paddingHorizontal: spacing.lg, paddingTop: 2, paddingBottom: spacing.xs },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  vegToggleWrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    gap: 6,
    backgroundColor: colors.white,
    paddingLeft: spacing.md,
    paddingRight: 3,
    height: 32,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.successMuted,
    overflow: "hidden",
  },
  vegLabel: { color: colors.success, fontSize: 12, fontWeight: "800", letterSpacing: 0.5 },
  vegSwitch: { transform: [{ scaleX: 0.6 }, { scaleY: 0.6 }], marginHorizontal: -6 },

  offlineText: { marginHorizontal: spacing.lg, color: colors.muted, fontSize: 13 },

  // -------- Sections --------
  section: { gap: spacing.sm, marginTop: spacing.sm },
  popularSection: { gap: spacing.sm, paddingTop: spacing.md },
  hScroll: { gap: 12, paddingHorizontal: spacing.lg },
  offlineCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: spacing.lg,
    marginHorizontal: spacing.lg,
    gap: 4,
  },
});
