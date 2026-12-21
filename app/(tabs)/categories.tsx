import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { RemoteImage } from "@/components/RemoteImage";
import { HomeCategory, serviceConfig } from "@/constants/serviceHome";
import { colors, radius, spacing, typography } from "@/theme";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { useBackendServicesStore } from "@/store/useBackendServicesStore";
import { useCategorySelectionStore } from "@/store/useCategorySelectionStore";
import { useServiceHomeStore, useServiceProducts, useServiceProductCategories } from "@/store/useServiceHomeStore";
import { productCategoriesFromProducts } from "@/utils/productCategories";
import { foodCategoriesFromRestaurants } from "@/constants/foodCategories";
import { restaurantService } from "@/services/RestaurantService";
import { serviceOrderService, ServiceProductCategory } from "@/services/ServiceOrderService";
import { Restaurant, ServiceType } from "@/types";
import { useLocationStore } from "@/store/useLocationStore";

export default function CategoriesScreen() {
  const active = useActiveServiceStore((s) => s.active);
  const setActive = useActiveServiceStore((s) => s.setActive);
  const setCategory = useCategorySelectionStore((s) => s.setCategory);
  const selection = useCategorySelectionStore((s) => s.selection);
  const services = useBackendServicesStore((s) => s.services);
  const servicesState = useBackendServicesStore((s) => s.state);
  const loadServices = useBackendServicesStore((s) => s.loadServices);

  const browseServices = services.filter((service) => serviceConfig(service.type).kind !== "job");
  const browseService = browseServices.some((service) => service.type === active)
    ? active
    : browseServices[0]?.type ?? active;
  const config = serviceConfig(browseService);
  const products = useServiceProducts(browseService);
  const backendCategories = useServiceProductCategories(browseService);
  const loadProducts = useServiceHomeStore((s) => s.loadProducts);
  const location = useLocationStore((s) => s.selected);
  const [foodRestaurants, setFoodRestaurants] = useState<Restaurant[]>([]);
  const [adminFoodCategories, setAdminFoodCategories] = useState<ServiceProductCategory[]>([]);
  const [foodCategoriesLoading, setFoodCategoriesLoading] = useState(false);

  useEffect(() => { void loadServices(); }, [loadServices]);

  useEffect(() => {
    if (servicesState === "loaded" && browseServices.length && !browseServices.some((service) => service.type === active)) {
      setActive(browseServices[0].type);
    }
  }, [active, browseServices, servicesState, setActive]);

  useFocusEffect(useCallback(() => {
    if (config.kind === "products") {
      void loadProducts(browseService, true);
      return;
    }
    if (config.kind !== "food") return;
    let cancelled = false;
    setFoodCategoriesLoading(true);
    Promise.all([
      restaurantService.listRestaurants({ latitude: location?.latitude, longitude: location?.longitude }).catch(() => []),
      serviceOrderService.productCategories("FOOD").catch(() => []),
    ])
      .then(([restaurants, categories]) => {
        if (cancelled) return;
        setFoodRestaurants(restaurants.filter((row) => row.isOpen));
        setAdminFoodCategories(categories);
      })
      .finally(() => {
        if (!cancelled) setFoodCategoriesLoading(false);
      });
    return () => { cancelled = true; };
  }, [browseService, config.kind, loadProducts, location?.latitude, location?.longitude]));

  const categories = useMemo(
    () => config.kind === "products"
      ? productCategoriesFromProducts(products, config.categories, backendCategories)
      : config.kind === "food"
        ? foodCategoriesFromRestaurants(foodRestaurants, adminFoodCategories)
        : config.categories,
    [config, products, backendCategories, foodRestaurants, adminFoodCategories],
  );

  const selectedKey = useMemo(() => {
    if (selection?.service === browseService) return selection.category.key;
    return null;
  }, [selection, browseService]);

  const onPickService = (type: ServiceType) => {
    setActive(type);
    setCategory(type, null);
  };

  const onPickCategory = (category: HomeCategory) => {
    setActive(browseService);
    setCategory(browseService, category);
    router.push("/(tabs)/home");
  };

  const onPickAll = () => {
    setActive(browseService);
    setCategory(browseService, null);
    router.push("/(tabs)/home");
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Text style={typography.h2}>Categories</Text>
        <Text style={typography.caption}>Browse by service, then pick a category</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionLabel}>Service</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.serviceRow}>
          {browseServices.map((svc) => {
            const type = svc.type;
            const selected = browseService === type;
            return (
              <Pressable
                key={type}
                onPress={() => onPickService(type)}
                style={[styles.serviceChip, selected && styles.serviceChipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text style={[styles.serviceChipText, selected && styles.serviceChipTextActive]}>
                  {svc.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={styles.sectionLabel}>{config.tabLabel} categories</Text>
        <View style={styles.grid}>
          <Pressable
            onPress={onPickAll}
            style={[styles.tile, !selectedKey && styles.tileActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: !selectedKey }}
          >
            <View style={[styles.tileMedia, !selectedKey && styles.tileMediaActive]}>
              <Text style={styles.allEmoji}>✨</Text>
            </View>
            <Text style={styles.tileLabel} numberOfLines={2}>
              All
            </Text>
          </Pressable>

          {config.kind === "food" && foodCategoriesLoading ? (
            <View style={styles.loadingRow} accessibilityLiveRegion="polite">
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={typography.caption}>Refreshing live food categories…</Text>
            </View>
          ) : null}

          {!foodCategoriesLoading && categories.length === 0 ? (
            <Text style={styles.emptyCategories}>No categories available right now.</Text>
          ) : null}

          {categories.map((c) => {
            const selected = selectedKey === c.key;
            return (
              <Pressable
                key={c.key}
                onPress={() => onPickCategory(c)}
                style={[styles.tile, selected && styles.tileActive]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <View style={[styles.tileMedia, selected && styles.tileMediaActive]}>
                  {c.imageUrl ? (
                    <RemoteImage uri={c.imageUrl} fallbackLabel={c.label} style={styles.tileImage} />
                  ) : c.image ? (
                    <Image source={c.image} style={styles.tileImage} resizeMode="cover" />
                  ) : (
                    <Text style={styles.tileEmoji}>{c.emoji ?? "🛒"}</Text>
                  )}
                </View>
                <Text style={styles.tileLabel} numberOfLines={2}>
                  {c.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
    gap: 2,
  },
  scroll: { paddingBottom: spacing.xxl, gap: spacing.md },
  sectionLabel: {
    ...typography.h3,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
  },
  serviceRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  serviceChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  serviceChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  serviceChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
  },
  serviceChipTextActive: {
    color: colors.white,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  tile: {
    width: "30%",
    flexGrow: 1,
    maxWidth: "31.5%",
    alignItems: "center",
    gap: spacing.xs,
  },
  tileActive: {},
  tileMedia: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  tileMediaActive: {
    borderColor: colors.primary,
  },
  tileImage: {
    width: "100%",
    height: "100%",
  },
  tileEmoji: {
    fontSize: 32,
  },
  allEmoji: {
    fontSize: 28,
  },
  tileLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },
  loadingRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  emptyCategories: {
    ...typography.caption,
    width: "100%",
    paddingVertical: spacing.lg,
    textAlign: "center",
  },
});
