import type { Restaurant } from "@/types";
import type { HomeCategory } from "@/constants/serviceHome";
import type { ServiceProductCategory } from "@/services/ServiceOrderService";

/** Build food filters only from cuisines present in the live restaurant feed. */
export function foodCategoriesFromRestaurants(restaurants: Restaurant[], configured: ServiceProductCategory[] = []): HomeCategory[] {
  if (configured.length) {
    const categories = new Map<string, HomeCategory>();
    for (const category of configured) {
      categories.set(category.label.trim().toLowerCase(), {
        key: category.key,
        label: category.label,
        imageUrl: category.imageUrl || undefined,
        keywords: [category.key, category.label],
      });
    }
    for (const restaurant of restaurants) {
      for (const cuisine of restaurant.cuisines ?? []) {
        const label = cuisine.trim();
        const key = label.toLowerCase();
        if (!label || categories.has(key)) continue;
        categories.set(key, { key: label, label, imageUrl: restaurant.imageUrl || undefined, keywords: [label] });
      }
    }
    const saved = configured.map((category) => categories.get(category.label.trim().toLowerCase())!).filter(Boolean);
    const savedLabels = new Set(saved.map((category) => category.label.trim().toLowerCase()));
    const live = [...categories.values()].filter((category) => !savedLabels.has(category.label.trim().toLowerCase())).sort((a, b) => a.label.localeCompare(b.label));
    return [...saved, ...live];
  }

  const categories = new Map<string, HomeCategory>();
  for (const restaurant of restaurants) {
    for (const cuisine of restaurant.cuisines ?? []) {
      const label = cuisine.trim();
      const key = label.toLowerCase();
      if (!label || categories.has(key)) continue;
      categories.set(key, {
        key: label,
        label,
        imageUrl: restaurant.imageUrl || undefined,
        keywords: [label],
      });
    }
  }
  return [...categories.values()].sort((a, b) => a.label.localeCompare(b.label));
}
