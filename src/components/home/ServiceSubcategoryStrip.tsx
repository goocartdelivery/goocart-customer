import { useCallback, useMemo, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { HomeCategory, serviceConfig } from "@/constants/serviceHome";
import { GroceryCategoryGrid } from "@/components/home/GroceryCategoryGrid";
import { RemoteImage } from "@/components/RemoteImage";
import { useServiceProducts, useServiceProductCategories } from "@/store/useServiceHomeStore";
import { productCategoriesFromProducts } from "@/utils/productCategories";
import { foodCategoriesFromRestaurants } from "@/constants/foodCategories";
import { restaurantService } from "@/services/RestaurantService";
import { serviceOrderService, ServiceProductCategory } from "@/services/ServiceOrderService";
import type { Restaurant } from "@/types";
import { useLocationStore } from "@/store/useLocationStore";
import { colors, radius, spacing, typography } from "@/theme";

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
  const location = useLocationStore((s) => s.selected);
  const [foodRestaurants, setFoodRestaurants] = useState<Restaurant[]>([]);
  const [adminFoodCategories, setAdminFoodCategories] = useState<ServiceProductCategory[]>([]);
  const [foodCategoriesLoading, setFoodCategoriesLoading] = useState(false);
  const hasFoodCategoriesLoaded = useRef(false);

  useFocusEffect(useCallback(() => {
    if (config.kind !== "food") return;
    let cancelled = false;
    if (refreshTick > 0) hasFoodCategoriesLoaded.current = false;
    if (!hasFoodCategoriesLoaded.current) setFoodCategoriesLoading(true);
    Promise.all([
      restaurantService.listRestaurants({ latitude: location?.latitude, longitude: location?.longitude }).catch(() => []),
      serviceOrderService.productCategories("FOOD").catch(() => []),
    ])
      .then(([restaurants, categories]) => {
        if (cancelled) return;
        setFoodRestaurants(restaurants.filter((row) => row.isOpen));
        setAdminFoodCategories(categories);
        hasFoodCategoriesLoaded.current = true;
      })
      .finally(() => {
        if (!cancelled) setFoodCategoriesLoading(false);
      });
    return () => { cancelled = true; };
  }, [config.kind, location?.latitude, location?.longitude, refreshTick]));
  const serviceCategories = useMemo(
    () => config.kind === "products"
      ? productCategoriesFromProducts(products, config.categories, backendCategories)
      : config.kind === "food" ? foodCategoriesFromRestaurants(foodRestaurants, adminFoodCategories) : config.categories,
    [config, products, backendCategories, foodRestaurants, adminFoodCategories],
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

  const loading = config.kind === "food" && foodCategoriesLoading && !hasFoodCategoriesLoaded.current;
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
  if (loading) return <View style={styles.loading}><Text style={styles.loadingText}>Loading categories…</Text></View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {categories.map((category) => {
        const selected = activeKey === category.key;
        return (
          <Pressable key={category.key} onPress={() => handleSelect(category)} accessibilityRole="button"
            accessibilityLabel={`Shop ${category.label}`} accessibilityState={{ selected }}
            style={({ pressed }) => [styles.category, selected && { backgroundColor: config.theme.primaryMuted }, pressed && styles.pressed]}>
            <View style={[styles.iconWrap, { backgroundColor: category.accent || colors.primaryMuted }]}>
              {category.imageUrl ? <RemoteImage uri={category.imageUrl} fallbackLabel={category.label} style={styles.image} />
                : category.image ? <Image source={category.image} style={styles.image} resizeMode="contain" />
                  : <Text style={styles.emoji}>{category.emoji || "🛒"}</Text>}
            </View>
            <Text style={[styles.label, selected && { color: config.theme.primary }]} numberOfLines={1}>{category.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, gap: spacing.sm },
  category: { width: 62, alignItems: "center", gap: 5, paddingVertical: 6, borderRadius: radius.md },
  iconWrap: { width: 44, height: 44, borderRadius: 15, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  image: { width: 34, height: 34, borderRadius: 10 },
  emoji: { fontSize: 24 },
  label: { ...typography.captionStrong, color: colors.muted, fontSize: 10, textAlign: "center", maxWidth: 58 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.97 }] },
  loading: { height: 64, justifyContent: "center", paddingHorizontal: spacing.lg },
  loadingText: { ...typography.caption, color: colors.muted },
});
