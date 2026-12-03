import { apiGet } from "@/services/apiClient";
import { Banner, BannerOfferDetail, ServiceType } from "@/types";

// Banners are the admin-managed home-screen promo carousel — image-first
// display content scoped to one service tab (FOOD, GROCERY, …).
export async function fetchBanners(service: ServiceType): Promise<Banner[]> {
  const data = await apiGet<{ banners: Banner[] }>(`/api/v1/catalog/banners?service=${encodeURIComponent(service)}`);
  return data.banners;
}

/** Curated product offer behind a PRODUCTS banner (first-N customer limit). */
export async function fetchBannerOffer(bannerId: string): Promise<BannerOfferDetail> {
  return apiGet<BannerOfferDetail>(`/api/v1/catalog/banners/${encodeURIComponent(bannerId)}`);
}
