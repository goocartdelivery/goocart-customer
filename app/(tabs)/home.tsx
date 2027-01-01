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
import { FoodMenuFeed } from "@/components/home/FoodMenuFeed";
import { RecentTripsSection } from "@/components/home/RecentTripsSection";
import { RestaurantCard } from "@/components/RestaurantCard";
import { HomeFeedSkeleton, RestaurantCardSkeleton } from "@/components/SkeletonBlock";
import { GooCartLoader } from "@/components/GooCartLoader";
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
  // The house/flat number is often saved as both the label and the first
  // address component. Avoid showing the same text twice in the header.
  const addressParts = readableAddress.split(",").map((part) => part.trim()).filter(Boolean);
  const addressWithoutTitle = addressParts[0]?.toLocaleLowerCase() === title.toLocaleLowerCase()
    ? addressParts.slice(1).join(", ")
    : readableAddress;
  const subtitle =
    addressWithoutTitle && addressWithoutTitle.toLowerCase() !== title.toLowerCase()
      ? addressWithoutTitle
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
  const locationHydrated = useLocationStore((s) => s.hasHydrated);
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
  // The home tab opens on a single, cross-service catalogue. Individual
  // service tabs still switch to their focused experiences below it.
  const [allSelected, setAllSelected] = useState(true);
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
  // Keep the shell interactive as soon as the cached location is ready. Each
  // catalogue shelf already owns a compact loading state, so a full-screen
  // overlay here only made the home page feel slower and hid the discovery UI.
  const homeDataLoading = !locationHydrated;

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
        <ServiceTabs
          allSelected={allSelected}
          onSelectAll={() => setAllSelected(true)}
          onSelectService={() => setAllSelected(false)}
        />
        {/* The primary discovery action stays immediately below the service
            rail, matching the compact grocery-app pattern and making search
            available on the aggregate All view as well. */}
        {allSelected ? (
          <View style={styles.globalSearchWrap}>
            <ServiceSearch />
          </View>
        ) : null}
        {outOfServiceArea ? (
          <OutOfServiceAreaState />
        ) : (
          <>
            {!allSelected && config.type !== "MART" ? (
              <ServiceSubcategoryStrip selectedCategory={selectedCategory} onSelectCategory={onSelectCategory} refreshTick={refreshTick} />
            ) : null}
            {!allSelected && (config.kind === "food" || config.kind === "products") && !selectedCategory ? (
              <View style={styles.searchWrap}>
                <ServiceSearch />
              </View>
            ) : null}

            {/* FadeSlide wraps banner + feed so it transitions on tab switch */}
            <FadeSlide trigger={active}>
              {allSelected ? (
                <AllHomeSections
                  isFavorite={isFavorite}
                  toggleFav={toggleFav}
                  refreshTick={refreshTick}
                  onLoadingChange={setFoodFeedLoading}
                />
              ) : publishedHomepage && !selectedCategory ? (
                <>
                  <PublishedHomepageSections service={active} components={publishedHomepage.components} />
                  <OffersSection />
                  {config.kind === "job" ? <JobContent service={active} /> : null}
                </>
              ) : (
                <>
                  {!selectedCategory ? <HomeBannerCarousel /> : null}
                  {!selectedCategory ? <OffersSection /> : null}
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
      {homeDataLoading ? (
        <View pointerEvents="none" style={styles.homeLoaderOverlay}>
          <GooCartLoader label="Loading your Goocart…" />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

/** Cross-service home catalogue shown by the new All category. Each shelf is
 * backed by the same location-scoped stores used by the focused service tabs,
 * so cards, stock and prices stay live instead of being duplicated demo data. */
function AllHomeSections({
  isFavorite,
  toggleFav,
  refreshTick,
  onLoadingChange,
}: {
  isFavorite: (id: string) => boolean;
  toggleFav: (id: string) => void;
  refreshTick: number;
  onLoadingChange?: (loading: boolean) => void;
}) {
  const shelf = (service: Parameters<typeof serviceConfig>[0], title: string, subtitle: string) => {
    const config = serviceConfig(service);
    return (
      <View key={service} style={styles.section}>
        <SectionHeader title={title} subtitle={subtitle} />
        <ProductSection config={config} category={null} layout="horizontal" />
      </View>
    );
  };

  return (
    <>
      <HomeBannerCarousel allServices />
      <HomeEssentialsStrip />
      <Fresh365EntryCard />
      <OffersSection />
      <View style={styles.allIntro}>
        <Text style={styles.allIntroTitle}>Everything you need, nearby</Text>
        <Text style={styles.allIntroCopy}>Fresh food, groceries, vegetables, mart essentials and medicines in one place.</Text>
      </View>
      <View style={styles.section}>
        <SectionHeader title="Food recommendations" subtitle="Popular restaurants and dishes near you" />
        <FoodContent
          refreshTick={refreshTick}
          isFavorite={isFavorite}
          toggleFav={toggleFav}
          selectedCategory={null}
          onLoadingChange={onLoadingChange}
        />
      </View>
      {shelf("GROCERY", "Grocery picks", "Daily essentials delivered quickly")}
      {shelf("VEGETABLES", "Fresh vegetables", "Picked for your delivery area")}
      {shelf("MART", "Mart essentials", "Useful things for every room")}
      {shelf("MEDICINE", "Health and wellness", "Everyday care from nearby pharmacies")}
    </>
  );
}

function Fresh365EntryCard() {
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push("/(tabs)/fresh365")} style={styles.fresh365Entry}>
      <View style={styles.fresh365Badge}><Text style={styles.fresh365BadgeText}>365</Text></View>
      <View style={styles.fresh365Copy}><Text style={styles.fresh365Title}>Fresh365 membership</Text><Text style={styles.fresh365Subtitle}>Daily fresh boxes · Gold and Platinum plans</Text></View>
      <Text style={styles.fresh365Arrow}>›</Text>
    </Pressable>
  );
}

/** Small, glanceable trust/value cards used between search and the first
 * catalogue shelf. They are intentionally informational; all live products,
 * prices and availability remain sourced from the sections below. */
function HomeEssentialsStrip() {
  const items = [
    { icon: "⚡", title: "Fast delivery", copy: "From nearby" },
    { icon: "🥬", title: "Fresh today", copy: "Picked locally" },
    { icon: "🏷️", title: "Daily offers", copy: "Save on every order" },
    { icon: "✓", title: "Secure checkout", copy: "Trusted payments" },
  ];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.essentialsRow}>
      {items.map((item) => (
        <View key={item.title} style={styles.essentialCard}>
          <View style={styles.essentialIcon}><Text style={styles.essentialIconText}>{item.icon}</Text></View>
          <Text style={styles.essentialTitle} numberOfLines={1}>{item.title}</Text>
          <Text style={styles.essentialCopy} numberOfLines={1}>{item.copy}</Text>
        </View>
      ))}
    </ScrollView>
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
  const locationHydrated = useLocationStore((s) => s.hasHydrated);
  const config = serviceConfig("FOOD");
  const [vegOnly, setVegOnly] = useState(false);
  const [quickFilter, setQuickFilter] = useState<"all" | "fast" | "topRated" | "offers">("all");
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restaurantsLoading, setRestaurantsLoading] = useState(true);
  const [restaurantsError, setRestaurantsError] = useState<string | null>(null);
  const hasLoadedOnce = useRef(false);

  // Restaurant cards always come from the live catalog API. If the request
  // fails or no restaurants are open, show that state instead of demo data.
  useEffect(() => {
    // The root hydrates the location store asynchronously. Do not send an
    // initial catalog request with a null location, which only produces a
    // misleading LOCATION_REQUIRED error while the saved pin is loading.
    if (!locationHydrated) return;

    let cancelled = false;
    setRestaurantsLoading(true);
    if (!location) {
      setRestaurants([]);
      setRestaurantsError(null);
      setRestaurantsLoading(false);
      onLoadingChange?.(false);
      return () => {
        cancelled = true;
      };
    }
    // Full-page skeleton only on the first load — pull-to-refresh keeps the
    // existing feed visible behind RefreshControl.
    if (!hasLoadedOnce.current) onLoadingChange?.(true);
    restaurantService
      .listRestaurants({ latitude: location?.latitude, longitude: location?.longitude, noCache: refreshTick > 0 })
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
  }, [refreshTick, onLoadingChange, locationHydrated, location, location?.latitude, location?.longitude]);

  // Live restaurants are restricted to the selected food subcategory. A null
  // selection means "All Food" (no subcategory filter).
  const byCategory = useMemo(
    () => filterRestaurantsByCategory(restaurants, selectedCategory),
    [restaurants, selectedCategory],
  );

  // The Veg toggle filters the live restaurant list.
  const visible = useMemo(() => {
    const vegetarian = vegOnly ? byCategory.filter((r) => r.vegOnly) : byCategory;
    if (quickFilter === "fast") return vegetarian.filter((r) => r.deliveryTimeMax <= 30);
    if (quickFilter === "topRated") return vegetarian.filter((r) => r.rating >= 4);
    if (quickFilter === "offers") return vegetarian.filter((r) => r.offers.length > 0);
    return vegetarian;
  }, [byCategory, quickFilter, vegOnly]);
  const fastDelivery = useMemo(
    () => [...visible].sort((a, b) => a.deliveryTimeMin - b.deliveryTimeMin).slice(0, 6),
    [visible],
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
        <View style={styles.foodQuickFilters}>
          <Text style={styles.foodQuickFiltersTitle}>Quick filters</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.foodQuickFiltersRow}>
            {[
              ["all", "All"],
              ["fast", "Under 30 min"],
              ["topRated", "Top rated"],
              ["offers", "Offers"],
            ].map(([value, label]) => (
              <Pressable
                key={value}
                onPress={() => setQuickFilter(value as "all" | "fast" | "topRated" | "offers")}
                accessibilityRole="button"
                accessibilityState={{ selected: quickFilter === value }}
                style={[styles.foodFilterChip, quickFilter === value && { borderColor: config.theme.primary, backgroundColor: config.theme.primaryMuted }]}
              >
                <Text style={[styles.foodFilterChipText, quickFilter === value && { color: config.theme.primary }]}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>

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

      <FoodMenuFeed restaurants={visible} />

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
  const location = useLocationStore((s) => s.selected);
  const locationHydrated = useLocationStore((s) => s.hasHydrated);

  useEffect(() => {
    if (!locationHydrated || !location) return;
    void useServiceHomeStore.getState().loadProducts(config.type, refreshTick > 0);
  }, [refreshTick, config.type, locationHydrated, location, location?.latitude, location?.longitude, location?.pincode]);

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
        <SectionHeader title={config.type === "VEGETABLES" ? "Fresh vegetable picks" : `${config.tabLabel} picks`} />
        <ProductSection config={config} category={null} />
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
  homeLoaderOverlay: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 30,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(246,243,240,0.94)",
  },
  scroll: { paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.sm },
  globalSearchWrap: { paddingHorizontal: spacing.lg, paddingTop: 0, paddingBottom: spacing.xs },
  essentialsRow: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
  essentialCard: {
    width: 142,
    minHeight: 84,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: "center",
    gap: 2,
    shadowColor: "#1A120B",
    shadowOpacity: 0.05,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  essentialIcon: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryMuted, marginBottom: 2 },
  essentialIconText: { fontSize: 15 },
  essentialTitle: { ...typography.captionStrong, color: colors.text, fontSize: 11 },
  essentialCopy: { ...typography.caption, color: colors.muted, fontSize: 10 },
  fresh365Entry: { marginHorizontal: spacing.lg, marginTop: spacing.xs, padding: spacing.md, borderRadius: radius.lg, backgroundColor: "#E5F5EB", borderWidth: 1, borderColor: "#A8DAB8", flexDirection: "row", alignItems: "center", gap: spacing.md },
  fresh365Badge: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#12633A", alignItems: "center", justifyContent: "center" },
  fresh365BadgeText: { color: "#D8F5DF", fontWeight: "800", fontSize: 14 },
  fresh365Copy: { flex: 1, gap: 2 },
  fresh365Title: { ...typography.bodyStrong, color: "#12633A" },
  fresh365Subtitle: { ...typography.caption, color: colors.muted },
  fresh365Arrow: { color: "#12633A", fontSize: 28 },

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
  section: { gap: spacing.sm, marginTop: spacing.sm, width: "100%" },
  allIntro: {
    marginHorizontal: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  allIntroTitle: { ...typography.h3, color: colors.text },
  allIntroCopy: { ...typography.caption, color: colors.muted },
  popularSection: { gap: spacing.sm, paddingTop: spacing.md, width: "100%" },
  hScroll: { gap: spacing.md, paddingHorizontal: spacing.lg, alignItems: "flex-start" },
  foodQuickFilters: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  foodQuickFiltersTitle: { ...typography.h3, fontSize: 16 },
  foodQuickFiltersRow: { gap: spacing.sm, paddingRight: spacing.lg },
  foodFilterChip: { minHeight: 36, paddingHorizontal: spacing.md, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  foodFilterChipText: { ...typography.captionStrong, color: colors.text },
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
