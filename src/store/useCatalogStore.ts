import { useMemo } from "react";
import { create } from "zustand";
import { fetchCoupons } from "@/services/CouponService";
import { fetchBanners } from "@/services/BannerService";
import { Banner, Coupon, ServiceType } from "@/types";
import { useLocationStore } from "@/store/useLocationStore";

type CatalogState = {
  coupons: Coupon[];
  banners: Banner[];
  bannersService: ServiceType | null;
  loaded: boolean;
  loadFailed: boolean;
  couponsScopeKey: string | null;
  load: (service: ServiceType, force?: boolean) => Promise<void>;
  /** Load active banners for one home-tab service (FOOD, GROCERY, …). */
  loadBanners: (service: ServiceType) => Promise<void>;
};

function locationScopeKey(service: ServiceType) {
  const location = useLocationStore.getState().selected;
  if (!location) return null;
  const lat = Number.isFinite(location.latitude) ? Number(location.latitude).toFixed(5) : "";
  const lng = Number.isFinite(location.longitude) ? Number(location.longitude).toFixed(5) : "";
  return `${service}|${lat}|${lng}|${location.pincode?.trim() ?? ""}`;
}

let couponRequestVersion = 0;
let bannerRequestVersion = 0;

// Coupons are branch-scoped from the selected delivery location. Banners are
// fetched per active service when the home tab changes so each carousel stays scoped.
export const useCatalogStore = create<CatalogState>((set, get) => ({
  coupons: [],
  banners: [],
  bannersService: null,
  loaded: false,
  loadFailed: false,
  couponsScopeKey: null,
  load: async (service, force = false) => {
    const requestVersion = ++couponRequestVersion;
    const scopeKey = locationScopeKey(service);
    if (!scopeKey) {
      set({ coupons: [], loaded: false, loadFailed: false, couponsScopeKey: null });
      return;
    }
    if (get().loaded && get().couponsScopeKey === scopeKey && !force) return;
    set({ coupons: get().couponsScopeKey === scopeKey ? get().coupons : [], loaded: false, loadFailed: false, couponsScopeKey: scopeKey });
    try {
      const coupons = await fetchCoupons(service);
      if (requestVersion !== couponRequestVersion || get().couponsScopeKey !== scopeKey || locationScopeKey(service) !== scopeKey) return;
      set({ coupons, loaded: true, loadFailed: false, couponsScopeKey: scopeKey });
    } catch {
      if (requestVersion !== couponRequestVersion || get().couponsScopeKey !== scopeKey || locationScopeKey(service) !== scopeKey) return;
      set({ coupons: [], loaded: true, loadFailed: true, couponsScopeKey: scopeKey });
    }
  },
  loadBanners: async (service) => {
    const requestVersion = ++bannerRequestVersion;
    const scopeKey = locationScopeKey(service);
    set({ banners: [], bannersService: service });
    if (!scopeKey) return;
    try {
      const banners = await fetchBanners(service);
      if (requestVersion !== bannerRequestVersion || locationScopeKey(service) !== scopeKey) return;
      set({ banners, bannersService: service });
    } catch {
      if (requestVersion !== bannerRequestVersion || locationScopeKey(service) !== scopeKey) return;
      set({ banners: [], bannersService: service });
    }
  },
}));

export function useCoupon(code: string | null): Coupon | null {
  const coupons = useCatalogStore((s) => s.coupons);
  return useMemo(() => (code ? coupons.find((c) => c.code.toLowerCase() === code.toLowerCase()) ?? null : null), [coupons, code]);
}
