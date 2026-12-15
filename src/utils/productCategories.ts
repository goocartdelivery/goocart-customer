import type { HomeCategory } from "@/constants/serviceHome";
import type { ServiceProduct } from "@/services/ServiceOrderService";
import type { ServiceProductCategory } from "@/services/ServiceOrderService";

function categoryKey(value: string): string {
  return value.trim().toLowerCase().replace(/[_\s]+/g, "-");
}

export function formatProductCategoryLabel(value: string): string {
  const words = value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .split(/\s+/);

  return words
    .map((word) => (word === "&" ? word : `${word.slice(0, 1).toUpperCase()}${word.slice(1)}`))
    .join(" ");
}

/**
 * Build the customer-facing shelves from the category keys on live products.
 * The optional configured entries only provide friendly labels/visuals for
 * known keys; they never add shelves that are absent from the backend.
 */
export function productCategoriesFromProducts(
  products: ServiceProduct[],
  configured: HomeCategory[] = [],
  backendCategories: ServiceProductCategory[] = [],
): HomeCategory[] {
  const configuredByKey = new Map(configured.map((category) => [categoryKey(category.key), category]));
  const liveCategories = new Map<string, HomeCategory>();

  for (const product of products) {
    const key = product.category?.trim();
    if (!key) continue;

    const normalizedKey = categoryKey(key);
    if (liveCategories.has(normalizedKey)) continue;

    const template = configuredByKey.get(normalizedKey);
    liveCategories.set(normalizedKey, {
      key,
      label: template?.label ?? formatProductCategoryLabel(key),
      imageUrl: product.imageUrl || undefined,
      emoji: template?.emoji ?? "🛒",
      accent: template?.accent ?? "#F4F4F5",
      keywords: [key],
    });
  }

  // Backend category records are authoritative when the category endpoint is
  // available. Product-derived shelves remain a compatibility fallback.
  if (backendCategories.length) {
    return backendCategories.map((category) => {
      const key = category.key.trim();
      const template = configuredByKey.get(categoryKey(key));
      const productImage = products.find((product) => categoryKey(product.category ?? "") === categoryKey(key))?.imageUrl;
      return {
        key,
        label: category.label || template?.label || formatProductCategoryLabel(key),
        imageUrl: category.imageUrl || productImage || undefined,
        emoji: template?.emoji ?? "🛒",
        accent: template?.accent ?? "#F4F4F5",
        keywords: [key],
      };
    });
  }

  return [...liveCategories.values()];
}
