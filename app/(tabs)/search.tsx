import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { SearchBar } from "@/components/SearchBar";
import { EmptyState } from "@/components/EmptyState";
import { VegBadge } from "@/components/VegBadge";
import { RemoteImage } from "@/components/RemoteImage";
import { Icon } from "@/components/Icon";
import { GooCartLoader } from "@/components/GooCartLoader";
import { colors, radius, spacing, typography } from "@/theme";
import { restaurantService, type SearchResult } from "@/services/RestaurantService";
import { trackBehavior, trackSearch, serviceToRecCategory } from "@/services/RecommendationService";
import { clearRecentSearches, loadRecentSearches, pushRecentSearch } from "@/services/RecentSearchesStorage";
import { filterSearchByCategory } from "@/utils/foodFilter";
import { ServiceType } from "@/types";
import { serviceOrderService, ServiceProductCategory } from "@/services/ServiceOrderService";
import { useLocationStore } from "@/store/useLocationStore";
import { serviceMeta } from "@/constants/services";

const EMPTY_RESULTS: SearchResult = { restaurants: [], items: [] };
const PRODUCT_SERVICE_KEYS: ServiceType[] = ["GROCERY", "VEGETABLES", "MART", "MEDICINE", "MEAT"];

type ServiceSearchHit = Awaited<ReturnType<typeof serviceOrderService.products>>[number] & { serviceKey: ServiceType };

export default function SearchScreen() {
  const location = useLocationStore((s) => s.selected);
  const { service, category, categoryLabel } = useLocalSearchParams<{ service?: ServiceType; category?: string; categoryLabel?: string }>();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [foodCategories, setFoodCategories] = useState<ServiceProductCategory[]>([]);
  const [productResults, setProductResults] = useState<ServiceSearchHit[]>([]);

  useEffect(() => {
    let cancelled = false;
    serviceOrderService.productCategories("FOOD")
      .then((rows) => { if (!cancelled) setFoodCategories(rows); })
      .catch(() => { if (!cancelled) setFoodCategories([]); });
    return () => { cancelled = true; };
  }, []);

  // Resolve the selected subcategory (Biryani/Pizza/Burger/...) so search stays
  // scoped within it. "All Food" (no category param) applies no filter.
  const selectedCategory = useMemo(() => {
    if (!category) return null;
    const row = foodCategories.find((candidate) => candidate.key === category);
    return row
      ? { key: row.key, label: row.label, imageUrl: row.imageUrl || undefined, keywords: [row.key, row.label] }
      : { key: category, label: categoryLabel || category, keywords: [categoryLabel || category, category] };
  }, [category, categoryLabel, foodCategories]);

  // The dedicated search endpoint is preferred. If an older backend does not
  // expose it (or a browser proxy temporarily blocks it), fall back to the
  // live restaurant catalog and a small number of restaurant menus so search
  // still returns useful restaurants and dishes.
  const searchWithFallback = useCallback(async (term: string): Promise<SearchResult> => {
    try {
      return await restaurantService.searchFood(term, location?.latitude, location?.longitude);
    } catch (primaryError) {
      try {
        const searchedRestaurants = await restaurantService.listRestaurants({
          search: term,
          latitude: location?.latitude,
          longitude: location?.longitude,
        });
        const normalized = term.toLowerCase();
        // Some older catalog deployments search only restaurant names. If
        // that returns nothing, load the nearby restaurant list once and
        // search their menus locally as well.
        const restaurants = searchedRestaurants.length > 0
          ? searchedRestaurants
          : await restaurantService.listRestaurants({ latitude: location?.latitude, longitude: location?.longitude });
        const matchingRestaurants = restaurants.filter((restaurant) =>
          restaurant.name.toLowerCase().includes(normalized)
          || restaurant.cuisines.some((cuisine) => cuisine.toLowerCase().includes(normalized)),
        );
        const menuCandidates = matchingRestaurants.length > 0 ? matchingRestaurants : restaurants;
        const menuResults = await Promise.allSettled(
          menuCandidates.slice(0, 6).map((restaurant) => restaurantService.getRestaurantWithMenu(restaurant.id)),
        );
        const items = menuResults.flatMap((result) => {
          if (result.status !== "fulfilled" || !result.value) return [];
          return result.value.items
            .filter((item) => item.available && item.name.toLowerCase().includes(normalized))
            .map((item) => ({
              id: item.id,
              restaurantId: item.restaurantId,
              restaurantName: result.value!.restaurant.name,
              name: item.name,
              price: item.price,
              veg: item.veg,
              imageUrl: item.imageUrl,
            }));
        });
        if (matchingRestaurants.length > 0 || items.length > 0) {
          return { restaurants: matchingRestaurants, items };
        }
      } catch {
        // Re-throw the original search error below for a useful message.
      }
      throw primaryError;
    }
  }, [location?.latitude, location?.longitude]);

  useEffect(() => {
    let cancelled = false;
    loadRecentSearches().then((terms) => {
      if (!cancelled) setRecentSearches(terms);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const rememberSearch = useCallback(async (term: string) => {
    const next = await pushRecentSearch(term);
    setRecentSearches(next);
  }, []);

  const clearRecents = useCallback(async () => {
    await clearRecentSearches();
    setRecentSearches([]);
  }, []);

  useEffect(() => {
    const term = query.trim();
    if (!term) {
      setResults(null);
      setLoading(false);
      setError(null);
      return;
    }

    // A service-specific search is handled by the product search below. Do
    // not also call the Food endpoint, which used to mask valid product hits
    // with a Food network error.
    if (service && service !== "FOOD") {
      setResults(EMPTY_RESULTS);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const timer = setTimeout(() => {
      searchWithFallback(term)
        .then((r) => {
          if (cancelled) return;
          setResults(filterSearchByCategory(r, selectedCategory));
          setLoading(false);
        })
        .catch((e) => {
          // Never let a TIMEOUT / network failure bubble as an uncaught redbox.
          if (cancelled) return;
          setResults(EMPTY_RESULTS);
          setError(e instanceof Error ? e.message : "Search failed. Try again.");
          setLoading(false);
        });
      // Feed the personalization engine so "Recommended for You" reflects the
      // query (fire-and-forget; search must never block the UI).
      void trackSearch(serviceToRecCategory(service ?? "FOOD"), term);
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, selectedCategory, service, searchWithFallback]);

  // Search the live, branch-scoped product catalogs as well as Food. The
  // service client adds the saved latitude/longitude to every request, so a
  // result can never leak in from another delivery area.
  useEffect(() => {
    const term = query.trim().toLowerCase();
    if (!term) {
      setProductResults([]);
      return;
    }
    const requested = service && service !== "FOOD" ? [service] : PRODUCT_SERVICE_KEYS;
    let cancelled = false;
    const timer = setTimeout(() => {
      Promise.allSettled(requested.map(async (key) => {
        const rows = await serviceOrderService.products(key);
        return rows
          .filter((product) => [product.name, product.description, product.vendorName, product.category, product.unit ?? ""]
            .some((value) => value.toLowerCase().includes(term)))
          .map((product) => ({ ...product, serviceKey: key }));
      })).then((settled) => {
        if (cancelled) return;
        setProductResults(settled.flatMap((result) => result.status === "fulfilled" ? result.value : []));
      });
    }, 280);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, service]);

  const commitRecentSearch = useCallback(() => {
    const term = query.trim();
    if (term.length < 2) return;
    void rememberSearch(term);
  }, [query, rememberSearch]);

  const goHome = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/home");
  };

  const showIdle = !query.trim();
  const showSkeleton = !showIdle && loading;
  const showError = !showIdle && !loading && Boolean(error);
  const showEmpty =
    !showIdle &&
    !loading &&
    !error &&
    results != null &&
    results.restaurants.length === 0 &&
    results.items.length === 0 &&
    productResults.length === 0;
  const showResults = !showIdle && !loading && !error && results != null && !showEmpty;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to home"
          onPress={goHome}
          style={styles.backBtn}
          hitSlop={8}
        >
          <Icon name="back" size={20} color={colors.text} />
        </Pressable>
        <View style={styles.searchFlex}>
          <SearchBar
            placeholder="Search food, grocery, products or stores..."
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={commitRecentSearch}
          />
        </View>
      </View>

      {showIdle ? (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={styles.recentSection}>
            <View style={styles.sectionHeader}>
              <Text style={typography.h3}>Recent Searches</Text>
              {recentSearches.length > 0 ? (
                <Pressable onPress={() => void clearRecents()} hitSlop={8} accessibilityRole="button">
                  <Text style={styles.clearLabel}>Clear</Text>
                </Pressable>
              ) : null}
            </View>
            {recentSearches.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipScroll}
                keyboardShouldPersistTaps="handled"
              >
                {recentSearches.map((term) => (
                  <Pressable key={term} style={styles.chip} onPress={() => setQuery(term)}>
                    <Text style={typography.captionStrong}>{term}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <Text style={styles.emptyRecent}>No recent search items</Text>
            )}
          </View>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {showSkeleton ? <View style={styles.searchLoader}><GooCartLoader compact label="Searching Goocart…" /></View> : null}

          {showError ? (
            <EmptyState icon="alert" title="Couldn't search right now" copy={error ?? "Check your connection and try again."} />
          ) : null}

          {showEmpty ? <EmptyState icon="search" title="No results found" copy={`Nothing matches "${query}".`} /> : null}

          {showResults ? (
            <>
              {productResults.length > 0 ? (
                <View style={styles.resultSection}>
                  <Text style={styles.resultLabel}>PRODUCTS NEAR YOU</Text>
                  {productResults.map((product) => (
                    <Pressable
                      key={`${product.serviceKey}-${product.id}`}
                      style={styles.resultRow}
                      onPress={() => router.push({ pathname: "/service/[type]", params: { type: product.serviceKey, search: product.name } })}
                    >
                      <RemoteImage uri={product.imageUrl} fallbackLabel={product.name} style={styles.resultThumb} />
                      <View style={{ flex: 1 }}>
                        <Text style={typography.bodyStrong} numberOfLines={1}>{product.name}</Text>
                        <Text style={typography.caption} numberOfLines={1}>
                          {product.vendorName || serviceMeta(product.serviceKey).label} · {serviceMeta(product.serviceKey).label} · ₹{product.price}
                        </Text>
                        {product.stock <= 0 ? <Text style={styles.outOfStock}>Out of stock</Text> : null}
                      </View>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {results!.restaurants.length > 0 ? (
                <View style={styles.resultSection}>
                  <Text style={styles.resultLabel}>RESTAURANTS</Text>
                  {results!.restaurants.map((r) => (
                    <Pressable
                      key={r.id}
                      style={styles.resultRow}
                      onPress={() => {
                        trackBehavior({ type: "VIEW_RESTAURANT", category: "food", refType: "restaurant", refId: r.id });
                        router.push({ pathname: "/food/restaurant/[id]", params: { id: r.id } });
                      }}
                    >
                      <RemoteImage uri={r.imageUrl} fallbackLabel={r.name} style={styles.resultThumb} />
                      <View style={{ flex: 1 }}>
                        <Text style={typography.bodyStrong}>{r.name}</Text>
                        <Text style={typography.caption} numberOfLines={1}>
                          {r.cuisines.join(", ")} · ★ {r.rating.toFixed(1)}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {results!.items.length > 0 ? (
                <View style={styles.resultSection}>
                  <Text style={styles.resultLabel}>DISHES</Text>
                  {results!.items.map((item) => (
                    <Pressable
                      key={item.id}
                      style={styles.resultRow}
                      onPress={() => {
                        trackBehavior({ type: "VIEW_PRODUCT", category: "food", refType: "foodItem", refId: item.id });
                        router.push({ pathname: "/food/restaurant/[id]", params: { id: item.restaurantId } });
                      }}
                    >
                      <RemoteImage uri={item.imageUrl} fallbackLabel={item.name} style={styles.resultThumb} />
                      <View style={{ flex: 1 }}>
                        <View style={styles.dishTitleRow}>
                          <VegBadge veg={item.veg} />
                          <Text style={typography.bodyStrong} numberOfLines={1}>
                            {item.name}
                          </Text>
                        </View>
                        <Text style={typography.caption} numberOfLines={1}>
                          {item.restaurantName} · ₹{item.price}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  searchFlex: { flex: 1, minWidth: 0 },
  body: { flexGrow: 1, padding: spacing.xl, paddingTop: 0 },
  searchLoader: { alignItems: "center", paddingVertical: spacing.xl },
  recentSection: { marginBottom: 0 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  clearLabel: { ...typography.captionStrong, color: colors.primary },
  emptyRecent: { ...typography.caption, color: colors.muted, marginTop: spacing.sm },
  chipScroll: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingTop: spacing.sm, paddingRight: spacing.xl },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
  chip: { paddingHorizontal: spacing.md, height: 34, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  resultSection: { gap: spacing.sm, marginBottom: spacing.lg },
  resultLabel: { ...typography.captionStrong, letterSpacing: 1 },
  resultRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  resultThumb: { width: 52, height: 52, borderRadius: radius.sm },
  dishTitleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  outOfStock: { ...typography.caption, color: colors.muted },
});
