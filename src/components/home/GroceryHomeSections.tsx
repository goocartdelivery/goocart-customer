import { useEffect, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { GroceryHorizontalCarousel } from "@/components/home/GroceryHorizontalCarousel";
import { EmptyState } from "@/components/EmptyState";
import { HomeCategory, serviceConfig } from "@/constants/serviceHome";
import { useServiceHomeStore, useServiceProducts, useServiceProductCategories } from "@/store/useServiceHomeStore";
import { ServiceProduct } from "@/services/ServiceOrderService";
import { productCategoriesFromProducts } from "@/utils/productCategories";
import { colors, radius, spacing, typography } from "@/theme";

type Props = {
  selectedCategory: HomeCategory | null;
};

const SERVICE = "GROCERY";

function byRatingDesc(a: ServiceProduct, b: ServiceProduct) {
  return (b.rating || 0) - (a.rating || 0);
}

export function GroceryHomeSections({ selectedCategory: _selectedCategory }: Props) {
  const products = useServiceProducts(SERVICE);
  const backendCategories = useServiceProductCategories(SERVICE);
  const state = useServiceHomeStore((s) => s.productsState[SERVICE] ?? "idle");
  const errorMessage = useServiceHomeStore((s) => s.productsError[SERVICE]);
  const loadProducts = useServiceHomeStore((s) => s.loadProducts);

  useEffect(() => {
    void loadProducts(SERVICE);
  }, [loadProducts]);

  const loading = state === "idle" || state === "loading";
  const error = state === "error";
  const loaded = state === "loaded";

  const config = serviceConfig(SERVICE);
  const categories = useMemo(() => productCategoriesFromProducts(products, config.categories, backendCategories), [products, config.categories, backendCategories]);
  const categoryShelves = useMemo(
    () => categories.map((category) => ({
      category,
      products: products.filter((product) => product.category.toLowerCase() === category.key.toLowerCase()),
    })).filter((shelf) => shelf.products.length > 0),
    [categories, products],
  );
  const bestDeals = useMemo(() => {
    const sorted = [...products].sort(byRatingDesc);
    return sorted.slice(0, 10);
  }, [products]);
  const popularNearYou = useMemo(() => {
    const sorted = [...products].sort(byRatingDesc);
    return sorted.slice(0, 12);
  }, [products]);

  const handleViewAll = () => {
    router.push({ pathname: "/service/[type]", params: { type: SERVICE } });
  };

  if (error) {
    return (
      <View style={styles.errorCard}>
        <Text style={typography.bodyStrong}>Couldn\u2019t load grocery products</Text>
        {errorMessage ? <Text style={styles.errorDetail}>{errorMessage}</Text> : null}
        <Pressable onPress={() => void loadProducts(SERVICE, true)} accessibilityRole="button">
          <Text style={styles.retry}>Tap to retry</Text>
        </Pressable>
      </View>
    );
  }

  if (loaded && products.length === 0) {
    return (
      <View style={{ paddingHorizontal: spacing.lg }}>
        <EmptyState
          icon="grocery"
          title="No grocery items yet"
          copy="Live products and stock are added by admin. Check back soon."
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <GroceryHorizontalCarousel
        title="Best Deals"
        products={bestDeals}
        loading={loading}
        accent={config.theme.primary}
        onViewAll={handleViewAll}
      />

      {categoryShelves.map(({ category, products: shelfProducts }) => (
        <GroceryHorizontalCarousel
          key={category.key}
          title={category.label}
          products={shelfProducts}
          loading={loading}
          accent={config.theme.primary}
          onViewAll={handleViewAll}
        />
      ))}

      <GroceryHorizontalCarousel
        title="Popular Near You"
        products={popularNearYou}
        loading={loading}
        accent={config.theme.primary}
        onViewAll={handleViewAll}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.lg },
  errorCard: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  retry: { ...typography.caption, color: colors.primary, fontWeight: "800" },
  errorDetail: { ...typography.caption, color: colors.error, fontSize: 10.5 },
});
