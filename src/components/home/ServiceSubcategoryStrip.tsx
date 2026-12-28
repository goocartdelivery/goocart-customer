import { useCallback, useMemo, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { HomeCategory, serviceConfig } from "@/constants/serviceHome";
import { GroceryCategoryGrid } from "@/components/home/GroceryCategoryGrid";
import { RemoteImage } from "@/components/RemoteImage";
import { useServiceHomeStore, useServiceProducts, useServiceProductCategories } from "@/store/useServiceHomeStore";
import { productCategoriesFromProducts } from "@/utils/productCategories";
import { foodCategoriesFromRestaurants } from "@/constants/foodCategories";
import { restaurantService } from "@/services/RestaurantService";
import { serviceOrderService, ServiceProductCategory } from "@/services/ServiceOrderService";
import type { MenuCategory, Restaurant } from "@/types";
import { useLocationStore } from "@/store/useLocationStore";
import { colors, radius, spacing, typography } from "@/theme";
import { GooCartLoader } from "@/components/GooCartLoader";

type Props = {
  selectedCategory: HomeCategory | null;
  onSelectCategory: (c: HomeCategory | null) => void;
  refreshTick: number;
  layout?: "horizontal" | "grid";
};

// Sentinel key + "All" tile shown first in the subcategory row. Selecting it
// clears any subcategory filter so the full service listing is shown.
const ALL_KEY = "__all__";
const ALL_EMOJI: Record<string, string> = {
  FOOD: "🍽️",
  GROCERY: "🛒",
  VEGETABLES: "🥬",
  MART: "🛍️",
  MEDICINE: "💊",
  MEAT: "🥩",
};

// Shared category card grid used by Food and product services.
export function ServiceSubcategoryStrip({ selectedCategory, onSelectCategory, refreshTick, layout = "horizontal" }: Props) {
  const active = useActiveServiceStore((s) => s.active);
  const config = serviceConfig(active);
  const products = useServiceProducts(active);
  const backendCategories = useServiceProductCategories(active);
  const productsState = useServiceHomeStore((s) => s.productsState[active] ?? "idle");
  const location = useLocationStore((s) => s.selected);
  const [foodRestaurants, setFoodRestaurants] = useState<Restaurant[]>([]);
  const [adminFoodCategories, setAdminFoodCategories] = useState<ServiceProductCategory[]>([]);
  const [foodMenuCategories, setFoodMenuCategories] = useState<MenuCategory[]>([]);
  const [foodCategoriesLoading, setFoodCategoriesLoading] = useState(false);
  const hasFoodCategoriesLoaded = useRef(false);

  useFocusEffect(useCallback(() => {
    if (config.kind !== "food") return;
    let cancelled = false;
    if (refreshTick > 0) hasFoodCategoriesLoaded.current = false;
    if (!hasFoodCategoriesLoaded.current) setFoodCategoriesLoading(true);
    setFoodMenuCategories([]);
    Promise.all([
      restaurantService.listRestaurants({ latitude: location?.latitude, longitude: location?.longitude, noCache: refreshTick > 0 }).catch(() => []),
      serviceOrderService.productCategories("FOOD").catch(() => []),
    ])
      .then(([restaurants, categories]) => {
        if (cancelled) return;
        const openRestaurants = restaurants.filter((row) => row.isOpen);
        setFoodRestaurants(openRestaurants);
        setAdminFoodCategories(categories);
        hasFoodCategoriesLoaded.current = true;
        // Refine the row with the categories customers can actually order.
        // Keep this bounded so a large restaurant catalog cannot cause an
        // unbounded burst of menu requests during home-screen rendering.
        void Promise.allSettled(openRestaurants.slice(0, 12).map((restaurant) => restaurantService.getRestaurantWithMenu(restaurant.id)))
          .then((menuResults) => {
            if (cancelled) return;
            const byName = new Map<string, MenuCategory>();
            for (const result of menuResults) {
              if (result.status !== "fulfilled" || !result.value) continue;
              const availableItems = result.value.items.filter((item) => item.available);
              const itemCategoryIds = new Set(availableItems.map((item) => item.categoryId));
              for (const category of result.value.categories) {
                if (!itemCategoryIds.has(category.id)) continue;
                const normalized = category.name.trim().toLowerCase();
                if (!normalized) continue;
                // Use the first available dish image when the category itself
                // has no artwork. This gives every live category a useful
                // visual card without bundling static food images.
                const dishImage = availableItems.find((item) => item.categoryId === category.id)?.imageUrl;
                const existing = byName.get(normalized);
                byName.set(normalized, {
                  ...(existing ?? category),
                  imageUrl: existing?.imageUrl || category.imageUrl || dishImage || null,
                  restaurantIds: [...new Set([...(existing?.restaurantIds ?? []), result.value.restaurant.id])],
                });
              }
            }
            setFoodMenuCategories([...byName.values()]);
          })
          .catch(() => {
            // Cuisine/Admin categories remain available when menus are
            // unavailable on the current backend deployment.
          });
      })
      .finally(() => {
        if (!cancelled) setFoodCategoriesLoading(false);
      });
    return () => { cancelled = true; };
  }, [config.kind, location?.latitude, location?.longitude, refreshTick]));
  const serviceCategories = useMemo(
    () => config.kind === "products"
      ? productCategoriesFromProducts(products, config.categories, backendCategories)
      : config.kind === "food" ? foodCategoriesFromRestaurants(foodRestaurants, adminFoodCategories, foodMenuCategories) : config.categories,
    [config, products, backendCategories, foodRestaurants, adminFoodCategories, foodMenuCategories],
  );

  // Job services (Bike Taxi / Parcel) have no categories.
  if (config.kind === "job") return null;

  // "All" tile styled to match the service row (photo tile for Food, emoji
  // chip for product services) and placed at the very start.
  const allCategory: HomeCategory = {
    key: ALL_KEY,
    label: "All",
    keywords: [],
    emoji: ALL_EMOJI[active] ?? "🛒",
    accent: config.theme.primaryMuted,
  };
  const categories = [allCategory, ...serviceCategories];

  // "All" is the active state whenever no subcategory is picked.
  const activeKey = selectedCategory?.key ?? ALL_KEY;

  const handleSelect = (c: HomeCategory | null) => {
    // Tapping "All" (or the already-selected item again) clears the filter.
    onSelectCategory(!c || c.key === ALL_KEY ? null : c);
  };

  const loading = config.kind === "food"
    ? foodCategoriesLoading && !hasFoodCategoriesLoaded.current
    : config.kind === "products" && (productsState === "idle" || productsState === "loading") && serviceCategories.length === 0;
  if (config.kind === "products" && productsState === "loaded" && serviceCategories.length === 0) return null;
  if (layout === "grid") {
    return (
      <GroceryCategoryGrid
        categories={categories}
        loading={loading}
        selectedKey={activeKey}
        onSelectCategory={handleSelect}
        accentColor={config.theme.primary}
        accentMutedColor={config.theme.primaryMuted}
      />
    );
  }
  if (loading) return <View style={styles.loading}><GooCartLoader compact label="Loading categories…" /></View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {categories.map((category) => {
        const selected = activeKey === category.key;
        return (
          <Pressable key={category.key} onPress={() => handleSelect(category)} accessibilityRole="button"
            accessibilityLabel={`Shop ${category.label}`} accessibilityState={{ selected }}
            style={({ pressed }) => [styles.category, selected && { backgroundColor: config.theme.primaryMuted }, pressed && styles.pressed]}>
            <View style={[styles.iconWrap, { backgroundColor: category.accent || colors.primaryMuted }]}>
              {category.imageUrl ? <RemoteImage uri={category.imageUrl} fallbackLabel={category.label} fallbackEmoji={category.emoji} style={styles.image} />
                : category.image ? <Image source={category.image} style={styles.image} resizeMode="contain" />
                  : <Text style={styles.emoji}>{category.emoji || "🛒"}</Text>}
            </View>
            <Text style={[styles.label, selected && { color: config.theme.primary }]} numberOfLines={2} ellipsizeMode="tail">{category.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.md, alignItems: "flex-start" },
  category: { width: 86, height: 96, alignItems: "center", justifyContent: "flex-start", gap: 6, paddingVertical: 7, borderRadius: radius.md },
  iconWrap: { width: 54, height: 54, borderRadius: 16, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  image: { width: 46, height: 46, borderRadius: 11 },
  emoji: { fontSize: 26 },
  label: { ...typography.captionStrong, color: colors.muted, fontSize: 11, lineHeight: 14, textAlign: "center", width: 82, height: 28 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.97 }] },
  loading: { height: 64, justifyContent: "center", paddingHorizontal: spacing.lg },
  loadingText: { ...typography.caption, color: colors.muted },
});
