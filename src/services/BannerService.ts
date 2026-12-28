import { apiGetForService } from "@/services/ServiceabilityService";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { Banner, BannerOfferDetail, ServiceType } from "@/types";
import { getCatalogCache, setCatalogCache } from "@/services/SmartStorageService";
import { useLocationStore } from "@/store/useLocationStore";

function imageValue(value: unknown, depth = 0): string | null {
  if (depth > 3 || value == null) return null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  for (const key of ["url", "src", "secure_url", "secureUrl", "publicUrl", "imageUrl", "image_url", "image", "photo", "thumbnail", "path"]) {
    const found = imageValue(record[key], depth + 1);
    if (found) return found;
  }
  return null;
}

function normalizeBanner(banner: Banner): Banner {
  const raw = banner as Banner & Record<string, unknown>;
  return {
    ...banner,
    imageUrl: imageValue(raw.imageUrl ?? raw.image_url ?? raw.image ?? raw.photo ?? raw.thumbnail) ?? "",
  };
}

// Banners are the admin-managed home-screen promo carousel — image-first
// display content scoped to one service tab (FOOD, GROCERY, …).
export async function fetchBanners(service: ServiceType): Promise<Banner[]> {
  const location = useLocationStore.getState().selected;
  const scope = `${service}|${location?.latitude ?? ""}|${location?.longitude ?? ""}|${location?.pincode ?? ""}`;
  const cacheKey = `banners:${service}`;
  const cached = await getCatalogCache<Banner[]>(cacheKey, scope);
  try {
    const data = await apiGetForService<{ banners: Banner[] }>(service, "/api/v1/catalog/banners", { service });
    const rows = (data.banners ?? []).map(normalizeBanner);
    void setCatalogCache(cacheKey, "banners", scope, rows);
    return rows;
  } catch (error) {
    if (cached) return cached;
    throw error;
  }
}

/** Curated product offer behind a PRODUCTS banner (first-N customer limit). */
export async function fetchBannerOffer(bannerId: string): Promise<BannerOfferDetail> {
  return apiGetForService<BannerOfferDetail>(useActiveServiceStore.getState().active, `/api/v1/catalog/banners/${encodeURIComponent(bannerId)}`);
}
