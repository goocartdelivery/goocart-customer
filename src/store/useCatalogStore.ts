import { useMemo } from "react";
import { create } from "zustand";
import { fetchCoupons } from "@/services/CouponService";
import { fetchBanners } from "@/services/BannerService";
import { Banner, Coupon, ServiceType } from "@/types";

type CatalogState = {
  coupons: Coupon[];
  banners: Banner[];
  bannersService: ServiceType | null;
  loaded: boolean;
  load: (force?: boolean) => Promise<void>;
  /** Load active banners for one home-tab service (FOOD, GROCERY, …). */
  loadBanners: (service: ServiceType) => Promise<void>;
};

// Coupons are fetched once per session. Banners are fetched per active
// service when the home tab changes so each category gets its own carousel.
export const useCatalogStore = create<CatalogState>((set, get) => ({
  coupons: [],
  banners: [],
  bannersService: null,
  loaded: false,
  load: async (force = false) => {
    if (get().loaded && !force) return;
    try {
      const coupons = await fetchCoupons();
      set({ coupons, loaded: true });
    } catch {
      set({ coupons: [], loaded: true });
    }
  },
  loadBanners: async (service) => {
    try {
      const banners = await fetchBanners(service);
      set({ banners, bannersService: service });
    } catch {
      set({ banners: [], bannersService: service });
    }
  },
}));

export function useCoupon(code: string | null): Coupon | null {
  const coupons = useCatalogStore((s) => s.coupons);
  return useMemo(() => (code ? coupons.find((c) => c.code.toLowerCase() === code.toLowerCase()) ?? null : null), [coupons, code]);
}
