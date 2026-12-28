import { create } from "zustand";
import { serviceOrderService, ServiceOrder, ServiceProduct, ServiceProductCategory } from "@/services/ServiceOrderService";
import { ServiceType } from "@/types";
import { useLocationStore } from "@/store/useLocationStore";

type LoadState = "idle" | "loading" | "loaded" | "error";

// Keep catalog navigation fast while allowing edits made in Admin to appear
// in an already-open Customer app without requiring an app restart.
const PRODUCT_CACHE_TTL_MS = 30_000;

type ServiceHomeState = {
  products: Partial<Record<ServiceType, ServiceProduct[]>>;
  productCategories: Partial<Record<ServiceType, ServiceProductCategory[]>>;
  productsState: Partial<Record<ServiceType, LoadState>>;
  productsError: Partial<Record<ServiceType, string>>;
  productsLoadedAt: Partial<Record<ServiceType, number>>;
  productsScopeKey: Partial<Record<ServiceType, string>>;
  loadProducts: (service: ServiceType, force?: boolean) => Promise<void>;

  // Subcategory-scoped products: fetched server-side per (service, category),
  // cached under that exact key so switching subcategories never shows the
  // previous subcategory's results during the transition — a fresh key starts
  // at "idle"/"loading" until its own fetch resolves.
  categoryProducts: Partial<Record<ServiceType, Record<string, ServiceProduct[]>>>;
  categoryProductsState: Partial<Record<ServiceType, Record<string, LoadState>>>;
  categoryProductsError: Partial<Record<ServiceType, Record<string, string>>>;
  categoryProductsLoadedAt: Partial<Record<ServiceType, Record<string, number>>>;
  categoryProductsScopeKey: Partial<Record<ServiceType, Record<string, string>>>;
  loadCategoryProducts: (service: ServiceType, categoryKey: string, force?: boolean) => Promise<void>;

  quantity: Partial<Record<ServiceType, Record<string, number>>>;
  setQuantity: (service: ServiceType, productId: string, delta: number) => void;
  clearCart: (service: ServiceType) => void;

  favorites: Partial<Record<ServiceType, Record<string, boolean>>>;
  toggleFavorite: (service: ServiceType, productId: string) => void;

  trips: Partial<Record<ServiceType, ServiceOrder[]>>;
  tripsState: Partial<Record<ServiceType, LoadState>>;
  loadTrips: (service: ServiceType, force?: boolean) => Promise<void>;
};

// Products and trips are cached per service once fetched, so switching tabs
// back and forth doesn't re-hit the API on every toggle (perf requirement).
export const useServiceHomeStore = create<ServiceHomeState>((set, get) => ({
  products: {},
  productCategories: {},
  productsState: {},
  productsError: {},
  productsLoadedAt: {},
  productsScopeKey: {},
  loadProducts: async (service, force = false) => {
    // Several home sections share the same service catalog. They can mount in
    // the same render pass, so do not start duplicate requests while the first
    // one is still loading.
    const state = get();
    const location = useLocationStore.getState().selected;
    const scopeKey = `${Number(location?.latitude ?? NaN).toFixed(5)}|${Number(location?.longitude ?? NaN).toFixed(5)}|${location?.pincode ?? ""}`;
    const scopeChanged = state.productsScopeKey[service] !== undefined && state.productsScopeKey[service] !== scopeKey;
    const loadedAt = state.productsLoadedAt[service] ?? 0;
    const fresh = Date.now() - loadedAt < PRODUCT_CACHE_TTL_MS;
    if (!force && !scopeChanged && (state.productsState[service] === "loading" || (state.productsState[service] === "loaded" && fresh))) return;
    set({ productsState: { ...get().productsState, [service]: "loading" } });
    try {
      const [rows, categories] = await Promise.all([
        serviceOrderService.products(service),
        serviceOrderService.productCategories(service).catch(() => []),
      ]);
      const latestLocation = useLocationStore.getState().selected;
      const latestScopeKey = `${Number(latestLocation?.latitude ?? NaN).toFixed(5)}|${Number(latestLocation?.longitude ?? NaN).toFixed(5)}|${latestLocation?.pincode ?? ""}`;
      if (latestScopeKey !== scopeKey) return;
      set({
        products: { ...get().products, [service]: rows },
        productCategories: { ...get().productCategories, [service]: categories },
        productsState: { ...get().productsState, [service]: "loaded" },
        productsError: { ...get().productsError, [service]: undefined },
        productsLoadedAt: { ...get().productsLoadedAt, [service]: Date.now() },
        productsScopeKey: { ...get().productsScopeKey, [service]: scopeKey },
      });
    } catch (e) {
      set({
        productsState: { ...get().productsState, [service]: "error" },
        productsError: { ...get().productsError, [service]: e instanceof Error ? e.message : "Unknown error" },
      });
    }
  },

  categoryProducts: {},
  categoryProductsState: {},
  categoryProductsError: {},
  categoryProductsLoadedAt: {},
  categoryProductsScopeKey: {},
  loadCategoryProducts: async (service, categoryKey, force = false) => {
    const state = get();
    const location = useLocationStore.getState().selected;
    const scopeKey = `${Number(location?.latitude ?? NaN).toFixed(5)}|${Number(location?.longitude ?? NaN).toFixed(5)}|${location?.pincode ?? ""}`;
    const scopeChanged = state.categoryProductsScopeKey[service]?.[categoryKey] !== undefined
      && state.categoryProductsScopeKey[service]?.[categoryKey] !== scopeKey;
    const ready = state.categoryProductsState[service]?.[categoryKey] === "loaded";
    const loading = state.categoryProductsState[service]?.[categoryKey] === "loading";
    const loadedAt = state.categoryProductsLoadedAt[service]?.[categoryKey] ?? 0;
    const fresh = Date.now() - loadedAt < PRODUCT_CACHE_TTL_MS;
    if (!force && !scopeChanged && (loading || (ready && fresh))) return;
    set({
      categoryProductsState: {
        ...get().categoryProductsState,
        [service]: { ...(get().categoryProductsState[service] ?? {}), [categoryKey]: "loading" },
      },
    });
    try {
      const rows = await serviceOrderService.products(service, { category: categoryKey });
      const latestLocation = useLocationStore.getState().selected;
      const latestScopeKey = `${Number(latestLocation?.latitude ?? NaN).toFixed(5)}|${Number(latestLocation?.longitude ?? NaN).toFixed(5)}|${latestLocation?.pincode ?? ""}`;
      if (latestScopeKey !== scopeKey) return;
      set({
        categoryProducts: {
          ...get().categoryProducts,
          [service]: { ...(get().categoryProducts[service] ?? {}), [categoryKey]: rows },
        },
        categoryProductsState: {
          ...get().categoryProductsState,
          [service]: { ...(get().categoryProductsState[service] ?? {}), [categoryKey]: "loaded" },
        },
        categoryProductsError: {
          ...get().categoryProductsError,
          [service]: { ...(get().categoryProductsError[service] ?? {}), [categoryKey]: undefined },
        },
        categoryProductsLoadedAt: {
          ...get().categoryProductsLoadedAt,
          [service]: { ...(get().categoryProductsLoadedAt[service] ?? {}), [categoryKey]: Date.now() },
        },
        categoryProductsScopeKey: {
          ...get().categoryProductsScopeKey,
          [service]: { ...(get().categoryProductsScopeKey[service] ?? {}), [categoryKey]: scopeKey },
        },
      });
    } catch (e) {
      set({
        categoryProductsState: {
          ...get().categoryProductsState,
          [service]: { ...(get().categoryProductsState[service] ?? {}), [categoryKey]: "error" },
        },
        categoryProductsError: {
          ...get().categoryProductsError,
          [service]: { ...(get().categoryProductsError[service] ?? {}), [categoryKey]: e instanceof Error ? e.message : "Unknown error" },
        },
      });
    }
  },

  quantity: {},
  setQuantity: (service, productId, delta) => {
    const current: Record<string, number> = get().quantity[service] ?? {};
    const next = Math.max(0, Math.min(20, (current[productId] ?? 0) + delta));
    set({ quantity: { ...get().quantity, [service]: { ...current, [productId]: next } } });
  },
  clearCart: (service) => {
    const quantity = { ...get().quantity };
    delete quantity[service];
    set({ quantity });
  },

  favorites: {},
  toggleFavorite: (service, productId) => {
    const current: Record<string, boolean> = get().favorites[service] ?? {};
    set({ favorites: { ...get().favorites, [service]: { ...current, [productId]: !current[productId] } } });
  },

  trips: {},
  tripsState: {},
  loadTrips: async (service, force = false) => {
    if (get().tripsState[service] === "loaded" && !force) return;
    set({ tripsState: { ...get().tripsState, [service]: "loading" } });
    try {
      const all = await serviceOrderService.activity();
      set({
        trips: { ...get().trips, [service]: all.filter((o) => o.service === service).slice(0, 5) },
        tripsState: { ...get().tripsState, [service]: "loaded" },
      });
    } catch {
      set({ tripsState: { ...get().tripsState, [service]: "error" } });
    }
  },
}));

export function matchesCategory(product: ServiceProduct, keywords: string[]): boolean {
  if (!keywords.length) return true;
  const hay = `${product.name} ${product.description}`.toLowerCase();
  return keywords.some((k) => hay.includes(k.toLowerCase()));
}

// Stable empty defaults. Returning a module-level constant (instead of a
// fresh `[]` / `{}` per call) keeps zustand's snapshot reference-stable, so
// consumers can use these in useEffect/useMemo without causing re-render
// loops or dependency churn.
const EMPTY_PRODUCTS: ServiceProduct[] = [];
const EMPTY_PRODUCT_CATEGORIES: ServiceProductCategory[] = [];
const EMPTY_QUANTITY: Record<string, number> = {};
const EMPTY_FAVORITES: Record<string, boolean> = {};
const EMPTY_TRIPS: ServiceOrder[] = [];

export function useServiceProducts(service: ServiceType): ServiceProduct[] {
  return useServiceHomeStore((s) => s.products[service] ?? EMPTY_PRODUCTS);
}

export function useServiceProductCategories(service: ServiceType): ServiceProductCategory[] {
  return useServiceHomeStore((s) => s.productCategories[service] ?? EMPTY_PRODUCT_CATEGORIES);
}

export function useCategoryProducts(service: ServiceType, categoryKey: string): ServiceProduct[] {
  return useServiceHomeStore((s) => s.categoryProducts[service]?.[categoryKey] ?? EMPTY_PRODUCTS);
}

export function useServiceQuantity(service: ServiceType): Record<string, number> {
  return useServiceHomeStore((s) => s.quantity[service] ?? EMPTY_QUANTITY);
}

export function useServiceFavorites(service: ServiceType): Record<string, boolean> {
  return useServiceHomeStore((s) => s.favorites[service] ?? EMPTY_FAVORITES);
}

export function useServiceTrips(service: ServiceType): ServiceOrder[] {
  return useServiceHomeStore((s) => s.trips[service] ?? EMPTY_TRIPS);
}
