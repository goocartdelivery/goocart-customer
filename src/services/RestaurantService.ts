import { apiGetForService } from "@/services/ServiceabilityService";
import { useLocationStore } from "@/store/useLocationStore";
import { FoodItem, MenuCategory, Restaurant } from "@/types";
import { getCatalogCache, setCatalogCache } from "@/services/SmartStorageService";

function normalizeImageUrl(value: unknown, depth = 0): string | null {
  if (depth > 3 || value == null) return null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  for (const key of ["url", "src", "secure_url", "secureUrl", "publicUrl", "imageUrl", "image_url", "image", "logo", "photo", "thumbnail", "path"]) {
    const found = normalizeImageUrl(record[key], depth + 1);
    if (found) return found;
  }
  return null;
}

function normalizeRestaurant(restaurant: Restaurant): Restaurant {
  const raw = restaurant as Restaurant & Record<string, unknown>;
  return {
    ...restaurant,
    imageUrl: normalizeImageUrl(raw.imageUrl ?? raw.image_url ?? raw.image ?? raw.logo ?? raw.photo ?? raw.thumbnail),
  };
}

export type RestaurantFilter = {
  search?: string;
  minRating?: number;
  maxDeliveryMinutes?: number;
  vegOnly?: boolean;
  withOffers?: boolean;
  cuisine?: string;
  latitude?: number | null;
  longitude?: number | null;
  /** Skip the short-lived catalog cache for pull-to-refresh. */
  noCache?: boolean;
};

export type SearchResult = {
  restaurants: Restaurant[];
  items: { id: string; restaurantId: string; restaurantName: string; name: string; price: number; veg: boolean; imageUrl: string | null }[];
};

// A real dish returned by the subcategory-scoped catalog lookup
// (GET /api/v1/catalog/dishes?q=...). Driving the Food subcategory grid.
export type Dish = {
  id: string;
  restaurantId: string;
  restaurantName: string;
  categoryId: string;
  name: string;
  description: string;
  imageUrl: string | null;
  price: number;
  discountPercent: number;
  veg: boolean;
  bestseller: boolean;
  rating: number | null;
};

// Backed by the Goocart catalog API — no restaurant or menu data is bundled
// into the app. Prices, availability and images come from the database at
// runtime, so vendor edits take effect without an app release.
export interface RestaurantServiceInterface {
  listRestaurants(filter?: RestaurantFilter): Promise<Restaurant[]>;
  getRestaurantWithMenu(id: string): Promise<{ restaurant: Restaurant; categories: MenuCategory[]; items: FoodItem[] } | null>;
  searchFood(query: string, latitude?: number | null, longitude?: number | null): Promise<SearchResult>;
  dishesByCategory(keywords: string[]): Promise<Dish[]>;
}

class ApiRestaurantService implements RestaurantServiceInterface {
  private readonly restaurantCache = new Map<string, { expiresAt: number; result: Restaurant[] }>();
  private readonly restaurantRequests = new Map<string, Promise<Restaurant[]>>();
  private readonly menuCache = new Map<string, { expiresAt: number; result: { restaurant: Restaurant; categories: MenuCategory[]; items: FoodItem[] } | null }>();
  private readonly menuRequests = new Map<string, Promise<{ restaurant: Restaurant; categories: MenuCategory[]; items: FoodItem[] } | null>>();

  async listRestaurants(filter: RestaurantFilter = {}): Promise<Restaurant[]> {
    const selected = useLocationStore.getState().selected;
    const location = filter.latitude !== undefined || filter.longitude !== undefined
      ? { latitude: filter.latitude ?? null, longitude: filter.longitude ?? null, pincode: selected?.pincode }
      : selected;
    const key = JSON.stringify({
      q: filter.search || "",
      minRating: filter.minRating || null,
      maxDeliveryMinutes: filter.maxDeliveryMinutes || null,
      vegOnly: Boolean(filter.vegOnly),
      withOffers: Boolean(filter.withOffers),
      cuisine: filter.cuisine || "",
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
      pincode: location?.pincode ?? null,
    });
    const now = Date.now();
    const cached = !filter.noCache ? this.restaurantCache.get(key) : undefined;
    if (cached && cached.expiresAt > now) return cached.result;
    const scope = `${location?.latitude ?? ""}|${location?.longitude ?? ""}|${location?.pincode ?? ""}`;
    const persistentKey = `restaurants:${key}`;
    const persistent = !filter.noCache ? await getCatalogCache<Restaurant[]>(persistentKey, scope) : null;
    const existing = !filter.noCache ? this.restaurantRequests.get(key) : undefined;
    if (existing) return existing;

    const request = apiGetForService<{ restaurants: Restaurant[] }>("FOOD", "/api/v1/catalog/restaurants", {
      q: filter.search,
      minRating: filter.minRating,
      maxDeliveryMinutes: filter.maxDeliveryMinutes,
      vegOnly: filter.vegOnly ? "true" : undefined,
      withOffers: filter.withOffers ? "true" : undefined,
      cuisine: filter.cuisine,
      latitude: filter.latitude ?? undefined,
      longitude: filter.longitude ?? undefined,
    }, location)
      .then((data) => {
        const result = (data.restaurants ?? []).map(normalizeRestaurant);
        if (!filter.noCache) this.restaurantCache.set(key, { expiresAt: Date.now() + 15_000, result });
        if (!filter.noCache) void setCatalogCache(persistentKey, "restaurants", scope, result);
        return result;
      })
      .catch((error) => {
        if (persistent) return persistent;
        throw error;
      })
      .finally(() => this.restaurantRequests.delete(key));
    if (!filter.noCache) this.restaurantRequests.set(key, request);
    return request;
  }

  async getRestaurantWithMenu(id: string) {
    const location = useLocationStore.getState().selected;
    const key = `${id}:${location?.latitude ?? ""}:${location?.longitude ?? ""}:${location?.pincode ?? ""}`;
    const cached = this.menuCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.result;
    const persistentKey = `menu:${key}`;
    const persistent = await getCatalogCache<{ restaurant: Restaurant; categories: MenuCategory[]; items: FoodItem[] } | null>(persistentKey, `${location?.latitude ?? ""}|${location?.longitude ?? ""}|${location?.pincode ?? ""}`);
    const existing = this.menuRequests.get(key);
    if (existing) return existing;
    const request = this.fetchRestaurantWithMenu(id, key)
      .then((result) => { void setCatalogCache(persistentKey, "menus", `${location?.latitude ?? ""}|${location?.longitude ?? ""}|${location?.pincode ?? ""}`, result); return result; })
      .catch((error) => { if (persistent) return persistent; throw error; })
      .finally(() => this.menuRequests.delete(key));
    this.menuRequests.set(key, request);
    return request;
  }

  private async fetchRestaurantWithMenu(id: string, cacheKey: string) {
    const data = await apiGetForService<{ restaurant: Restaurant; categories: MenuCategory[]; items: FoodItem[] }>("FOOD", `/api/v1/catalog/restaurants/${id}`);
    this.menuCache.set(cacheKey, { expiresAt: Date.now() + 60_000, result: data });
    return data;
  }

  async searchFood(query: string, latitude?: number | null, longitude?: number | null): Promise<SearchResult> {
    const selected = useLocationStore.getState().selected;
    const location = latitude != null && longitude != null ? { latitude, longitude, pincode: selected?.pincode } : selected;
    return apiGetForService<SearchResult>("FOOD", "/api/v1/catalog/search", { q: query, latitude: latitude ?? undefined, longitude: longitude ?? undefined }, location);
  }

  async dishesByCategory(keywords: string[]): Promise<Dish[]> {
    const data = await apiGetForService<{ items: Dish[] }>("FOOD", "/api/v1/catalog/dishes", { q: keywords.join(" ") });
    return data.items;
  }
}

export const restaurantService: RestaurantServiceInterface = new ApiRestaurantService();
