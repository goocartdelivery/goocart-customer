import { useEffect, useMemo, useState } from "react";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { serviceConfig } from "@/constants/serviceHome";
import { GroceryCategoryGrid } from "@/components/home/GroceryCategoryGrid";
import { HomeCategory } from "@/constants/serviceHome";
import { useServiceProducts, useServiceProductCategories } from "@/store/useServiceHomeStore";
import { productCategoriesFromProducts } from "@/utils/productCategories";
import { foodCategoriesFromRestaurants } from "@/constants/foodCategories";
import { restaurantService } from "@/services/RestaurantService";
import { serviceOrderService, ServiceProductCategory } from "@/services/ServiceOrderService";
import type { Restaurant } from "@/types";
import { useLocationStore } from "@/store/useLocationStore";

type Props = {
  selectedCategory: HomeCategory | null;
  onSelectCategory: (c: HomeCategory | null) => void;
  refreshTick: number;
};

// Sentinel key + "All" tile shown first in the subcategory row. Selecting it
// clears any subcategory filter so the full service listing is shown.
const ALL_KEY = "__all__";

// Shared category card grid used by Food and product services.
export function ServiceSubcategoryStrip({ selectedCategory, onSelectCategory, refreshTick }: Props) {
  const active = useActiveServiceStore((s) => s.active);
  const config = serviceConfig(active);
  const products = useServiceProducts(active);
  const backendCategories = useServiceProductCategories(active);
  const location = useLocationStore((s) => s.selected);
  const [foodRestaurants, setFoodRestaurants] = useState<Restaurant[]>([]);
  const [adminFoodCategories, setAdminFoodCategories] = useState<ServiceProductCategory[]>([]);
  useEffect(() => {
    if (config.kind !== "food") return;
    let cancelled = false;
    restaurantService.listRestaurants({ latitude: location?.latitude, longitude: location?.longitude })
      .then((rows) => { if (!cancelled) setFoodRestaurants(rows.filter((row) => row.isOpen)); })
      .catch(() => { if (!cancelled) setFoodRestaurants([]); });
    serviceOrderService.productCategories("FOOD")
      .then((rows) => { if (!cancelled) setAdminFoodCategories(rows); })
      .catch(() => { if (!cancelled) setAdminFoodCategories([]); });
    return () => { cancelled = true; };
  }, [config.kind, location?.latitude, location?.longitude, refreshTick]);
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
    ...(config.kind === "food"
      ? { emoji: "🍽️", accent: config.theme.primaryMuted }
      : { emoji: "🛒", accent: config.theme.primaryMuted }),
  };
  const categories = [allCategory, ...serviceCategories];

  // "All" is the active state whenever no subcategory is picked.
  const activeKey = selectedCategory?.key ?? ALL_KEY;

  const handleSelect = (c: HomeCategory | null) => {
    // Tapping "All" (or the already-selected item again) clears the filter.
    onSelectCategory(!c || c.key === ALL_KEY ? null : c);
  };

  return <GroceryCategoryGrid categories={categories} loading={false} selectedKey={activeKey} onSelectCategory={handleSelect} />;
}
