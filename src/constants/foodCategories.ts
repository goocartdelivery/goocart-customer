import type { MenuCategory, Restaurant } from "@/types";
import type { HomeCategory } from "@/constants/serviceHome";
import type { ServiceProductCategory } from "@/services/ServiceOrderService";

/**
 * Build Food filters from the live catalog. Menu categories are preferred
 * because they represent what customers can actually order. Restaurant
 * cuisines are added as useful broader filters, and the Admin category list
 * is used only for visual metadata or as a fallback while menus are loading.
 */
export function foodCategoriesFromRestaurants(
  restaurants: Restaurant[],
  configured: ServiceProductCategory[] = [],
  menuCategories: MenuCategory[] = [],
): HomeCategory[] {
  const configuredByLabel = new Map(configured.map((category) => [category.label.trim().toLowerCase(), category]));
  const categories = new Map<string, HomeCategory>();

  const addCategory = (
    labelValue: string,
    keywords: string[],
    keyValue?: string,
    imageUrl?: string | null,
    menuCategoryId?: string,
    menuRestaurantIds: string[] = [],
  ) => {
    const label = labelValue.trim();
    const normalized = label.toLowerCase();
    if (!label) return;
    const configuredCategory = configuredByLabel.get(normalized);
    const existing = categories.get(normalized);
    if (existing) {
      categories.set(normalized, {
        ...existing,
        keywords: [...new Set([...existing.keywords, ...keywords].filter(Boolean))],
        menuCategoryIds: [...new Set([...(existing.menuCategoryIds ?? []), ...(menuCategoryId ? [menuCategoryId] : [])])],
        menuRestaurantIds: [...new Set([...(existing.menuRestaurantIds ?? []), ...menuRestaurantIds])],
      });
      return;
    }
    categories.set(normalized, {
      key: configuredCategory?.key || keyValue || normalized,
      label,
      imageUrl: configuredCategory?.imageUrl || imageUrl || undefined,
      keywords: [...new Set(keywords.filter(Boolean))],
      menuCategoryIds: menuCategoryId ? [menuCategoryId] : undefined,
      menuRestaurantIds: menuRestaurantIds.length ? [...new Set(menuRestaurantIds)] : undefined,
    });
  };

  // A menu category is the most accurate source: it is tied to real dishes,
  // unlike a restaurant-level cuisine tag which may be broad or stale.
  for (const category of menuCategories) {
    addCategory(category.name, [category.name], category.id, category.imageUrl, category.id, category.restaurantIds);
  }

  // While menu requests are still resolving, keep the categories configured
  // by Admin visible. Once live menu categories arrive, only matching Admin
  // records are used for their images/labels and stale records disappear.
  if (menuCategories.length === 0) {
    for (const category of configured) {
      addCategory(category.label, [category.key, category.label], category.key, category.imageUrl);
    }
  }

  for (const restaurant of restaurants) {
    for (const cuisine of restaurant.cuisines ?? []) {
      addCategory(cuisine, [cuisine], undefined, restaurant.imageUrl);
    }
  }

  const menuLabels = new Set(menuCategories.map((category) => category.name.trim().toLowerCase()).filter(Boolean));
  return [...categories.values()].sort((a, b) => {
    const aMenu = menuLabels.has(a.label.toLowerCase()) ? 0 : 1;
    const bMenu = menuLabels.has(b.label.toLowerCase()) ? 0 : 1;
    return aMenu - bMenu || a.label.localeCompare(b.label);
  });
}
