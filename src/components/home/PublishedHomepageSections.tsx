import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { HomeBannerCarousel } from "@/components/home/HomeBannerCarousel";
import { ProductSection } from "@/components/home/ProductSection";
import { VegetableComboEntry } from "@/components/home/VegetableComboEntry";
import { RestaurantCard } from "@/components/RestaurantCard";
import { RestaurantCardSkeleton } from "@/components/SkeletonBlock";
import { SectionHeader } from "@/components/SectionHeader";
import { EmptyState } from "@/components/EmptyState";
import { restaurantService } from "@/services/RestaurantService";
import { HomepageComponent } from "@/services/HomepageService";
import { Restaurant, ServiceType } from "@/types";
import { serviceConfig } from "@/constants/serviceHome";
import { colors, spacing, typography } from "@/theme";

type Props = { service: ServiceType; components: HomepageComponent[] };

export function PublishedHomepageSections({ service, components }: Props) {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [restaurantsLoading, setRestaurantsLoading] = useState(false);
  const [restaurantsFailed, setRestaurantsFailed] = useState(false);
  const restaurantSections = useMemo(() => components.filter((item) => item.kind === "RESTAURANTS"), [components]);
  const needsRestaurants = service === "FOOD" && restaurantSections.length > 0;

  useEffect(() => {
    let cancelled = false;
    if (!needsRestaurants) {
      setRestaurants([]);
      setRestaurantsFailed(false);
      setRestaurantsLoading(false);
      return;
    }
    setRestaurantsLoading(true);
    setRestaurantsFailed(false);
    restaurantService.listRestaurants().then((rows) => {
      if (!cancelled) setRestaurants(rows.filter((row) => row.isOpen));
    }).catch(() => {
      if (!cancelled) {
        setRestaurants([]);
        setRestaurantsFailed(true);
      }
    }).finally(() => {
      if (!cancelled) setRestaurantsLoading(false);
    });
    return () => { cancelled = true; };
  }, [needsRestaurants, service]);

  const productConfig = serviceConfig(service);
  const supported = components.filter((item) => ["BANNERS", "PRODUCTS", "RESTAURANTS", "INFO"].includes(item.kind));
  const showVegCombo = service === "VEGETABLES";
  const hasBanner = supported.some((item) => item.kind === "BANNERS");
  const firstBannerIndex = supported.findIndex((item) => item.kind === "BANNERS");

  return (
    <View style={styles.feed}>
      {/* A published page from an older Admin revision may contain products
          and restaurants but no BANNERS section. Keep the active service
          promotions visible instead of silently removing the carousel. */}
      {!hasBanner ? <HomeBannerCarousel /> : null}
      {!hasBanner && showVegCombo ? <VegetableComboEntry /> : null}
      {supported.map((component, index) => {
        const title = component.title?.trim();
        const layout = (component.layout ?? "horizontal").toUpperCase();
        if (component.kind === "BANNERS") {
          const bannerIds = component.ids ?? [];
          return (
            <View key={`banners-${index}`}>
              {title ? <SectionHeader title={title} /> : null}
              <HomeBannerCarousel bannerIds={bannerIds} />
              {showVegCombo && index === firstBannerIndex ? <VegetableComboEntry /> : null}
            </View>
          );
        }
        if (component.kind === "PRODUCTS") {
          if (productConfig.kind !== "products") return null;
          return <ProductSection key={`products-${index}`} config={productConfig} category={null} productIds={component.ids ?? []} sectionTitle={title} layout={layout === "GRID" ? "grid" : "horizontal"} />;
        }
        if (component.kind === "RESTAURANTS") {
          if (service !== "FOOD") return null;
          const ids = new Set(component.ids ?? []);
          const items = restaurants.filter((restaurant) => ids.has(restaurant.id));
          const restaurantLayout = layout === "GRID" ? "grid" : layout === "LIST" || layout === "VERTICAL" ? "list" : "horizontal";
          return (
            <View key={`restaurants-${index}`} style={styles.section}>
              {title ? <SectionHeader title={title} /> : null}
              {restaurantsLoading ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontal}>
                  {[0, 1, 2].map((item) => <RestaurantCardSkeleton key={item} />)}
                </ScrollView>
              ) : items.length ? (
                restaurantLayout === "grid" ? (
                  <View style={styles.gridItems}>
                    {items.map((restaurant) => (
                      <View key={restaurant.id} style={styles.gridItem}>
                        <RestaurantCard wide restaurant={restaurant} onPress={() => router.push({ pathname: "/food/restaurant/[id]", params: { id: restaurant.id } })} />
                      </View>
                    ))}
                  </View>
                ) : restaurantLayout === "list" ? (
                  <View style={styles.listItems}>
                    {items.map((restaurant) => (
                      <RestaurantCard key={restaurant.id} wide restaurant={restaurant} onPress={() => router.push({ pathname: "/food/restaurant/[id]", params: { id: restaurant.id } })} />
                    ))}
                  </View>
                ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontal}>
                  {items.map((restaurant) => (
                    <RestaurantCard key={restaurant.id} restaurant={restaurant} onPress={() => router.push({ pathname: "/food/restaurant/[id]", params: { id: restaurant.id } })} />
                  ))}
                </ScrollView>
                )
              ) : (
                <EmptyState icon="grid" title={restaurantsFailed ? "Restaurants unavailable" : "No featured restaurants"} copy={restaurantsFailed ? "Pull to refresh and try again." : "Featured restaurants will appear here when they are open."} />
              )}
            </View>
          );
        }
        if (component.kind === "INFO" && component.body?.trim()) {
          return (
            <View key={`info-${index}`} style={styles.infoCard}>
              {title ? <Text style={styles.infoTitle}>{title}</Text> : null}
              <Text style={styles.infoBody}>{component.body}</Text>
            </View>
          );
        }
        return null;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  feed: { gap: spacing.md },
  section: { gap: spacing.sm, marginTop: spacing.sm },
  horizontal: { gap: spacing.md, paddingHorizontal: spacing.lg },
  gridItems: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, paddingHorizontal: spacing.lg },
  gridItem: { width: "48%", minWidth: 145, flexGrow: 1, flexBasis: 150 },
  listItems: { gap: spacing.md, paddingHorizontal: spacing.lg },
  infoCard: { marginHorizontal: spacing.lg, padding: spacing.lg, gap: spacing.xs, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  infoTitle: { ...typography.h3, color: colors.text },
  infoBody: { ...typography.body, color: colors.muted },
});
