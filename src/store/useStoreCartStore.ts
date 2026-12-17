import { useMemo } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { usePricingStore } from "@/store/usePricingStore";
import { StoreCartBill, StoreCartLineItem } from "@/types";
import { userStorageKey } from "@/services/userKey";

// Base for the per-user store (Grocery/Vegetables/Mart) cart key. Resolved to a
// user-scoped key at read/write time so two accounts never share a store cart.
const STORAGE_BASE = "goocart.storecart.v1";

// The store cart holds products from all store services (Grocery, Vegetables,
// Mart, Medicine) together — they all belong to the GoCart Store and are
// checked out as one order. Store services are a single store cart domain,
// intentionally independent from the FOOD cart.
export type StoreProductRef = {
  productId: string;
  service: string;
  name: string;
  imageUrl?: string | null;
  price: number;
  /** Included units when this SKU is part of a Pick-N combo pack. */
  quantity?: number;
  variantId?: string;
  variantName?: string;
  unit?: string | null;
  category?: string | null;
  prescriptionRequired?: boolean;
};

export type StoreComboPack = {
  /** Pack id used as comboPackId on lines (combo offer id or legacy banner id). */
  bannerId: string;
  price: number;
  productIds: string[];
  /** How many distinct products the pack requires. Defaults to 15 for legacy banner combos. */
  maxItems: number;
  /** When set, checkout sends comboOfferId instead of (or in addition to) bannerId. */
  comboOfferId?: string | null;
};

// Backend `Product.service` is title-cased ("Grocery"); the frontend ServiceType
// is upper-cased ("GROCERY"). Normalise once so a line never depends on the
// source casing of the product feed.
export function normalizeStoreService(service: string): "GROCERY" | "VEGETABLES" | "MART" | "MEDICINE" | "MEAT" | "OTHER" {
  const key = service.trim().toUpperCase();
  if (key === "GROCERY" || key === "GRO") return "GROCERY";
  if (key === "VEGETABLES" || key === "VEGETABLE" || key === "VEG") return "VEGETABLES";
  if (key === "MART") return "MART";
  if (key === "MEDICINE" || key === "MED") return "MEDICINE";
  if (key === "MEAT") return "MEAT";
  return "OTHER";
}

function storeLineId(productId: string, variantId?: string): string {
  return `store|${productId}${variantId ? `|${variantId}` : ""}`;
}

function comboStoreLineId(bannerId: string, productId: string, variantId?: string): string {
  return `store|combo|${bannerId}|${productId}${variantId ? `|${variantId}` : ""}`;
}

// Maps a backend ServiceProduct onto a StoreProductRef so any store product
// screen (Grocery/Veg/Mart/Medicine) can hand it straight to the shared store
// cart. The prescription flag travels with the line so Rx products stay tagged
// even after a re-add.
export function storeProductRef(p: { id: string; service: string; name: string; imageUrl?: string | null; price: number; quantity?: number; variantId?: string; variantName?: string; unit?: string | null; category?: string | null; prescriptionRequired?: boolean }): StoreProductRef {
  return { productId: p.id, service: p.service, name: p.name, imageUrl: p.imageUrl, price: p.price, quantity: p.quantity, variantId: p.variantId, variantName: p.variantName, unit: p.unit, category: p.category ?? null, prescriptionRequired: p.prescriptionRequired ?? false };
}

type StoreCartState = {
  items: StoreCartLineItem[];
  couponCode: string | null;
  tip: number;
  comboPack: StoreComboPack | null;
  /** Attribution for first-N banner offers — sent with store checkout. */
  bannerId: string | null;

  addItem: (product: StoreProductRef) => void;
  addComboPack: (
    products: StoreProductRef[],
    bannerId: string,
    price: number,
    opts?: { maxItems?: number; comboOfferId?: string | null },
  ) => void;
  updateQty: (lineId: string, delta: number) => void;
  removeLine: (lineId: string) => void;
  applyCoupon: (code: string) => void;
  removeCoupon: () => void;
  setTip: (amount: number) => void;
  setBannerId: (bannerId: string | null) => void;
  clear: () => void;
  hydrate: () => Promise<void>;
};

function persist(state: StoreCartState) {
  void AsyncStorage.setItem(
    userStorageKey(STORAGE_BASE),
    JSON.stringify({ items: state.items, couponCode: state.couponCode, tip: state.tip, bannerId: state.bannerId, comboPack: state.comboPack }),
  );
}

export const useStoreCartStore = create<StoreCartState>((set, get) => ({
  items: [],
  couponCode: null,
  tip: 0,
  bannerId: null,
  comboPack: null,

  addItem: (product) => {
    const service = normalizeStoreService(product.service);
    if (service === "OTHER") return;
    const lineId = storeLineId(product.productId, product.variantId);
    const existing = get().items.find((i) => i.lineId === lineId);
    if (existing?.comboPackId) return;
    const items = existing
      ? get().items.map((i) =>
          i.lineId === lineId
            ? { ...i, quantity: Math.min(20, i.quantity + 1), lineTotal: Math.round(i.unitPrice * Math.min(20, i.quantity + 1)) }
            : i,
        )
      : [
          ...get().items,
          {
            lineId,
            productId: product.productId,
            variantId: product.variantId,
            variantName: product.variantName,
            unit: product.unit,
            service,
            name: product.name,
            imageUrl: product.imageUrl ?? null,
            quantity: 1,
            unitPrice: product.price,
            lineTotal: product.price,
            category: product.category ?? null,
            prescriptionRequired: product.prescriptionRequired ?? false,
          },
        ];
    set({ items });
    persist(get());
  },

  addComboPack: (products, bannerId, price, opts) => {
    const state = get();
    const selected = products.filter((product) => normalizeStoreService(product.service) !== "OTHER");
    const maxItems = Math.max(1, Math.floor(opts?.maxItems ?? 15));
    if (selected.length !== maxItems) return;
    // A combo has its own cart lines. Keep separately purchased vegetables
    // untouched so the customer can add extra quantities outside the pack.
    const packItems = state.items.filter((item) => !item.comboPackId);
    for (const product of selected) {
      const service = normalizeStoreService(product.service);
      const quantity = Math.max(1, Math.min(20, Math.floor(product.quantity ?? 1)));
      const lineId = comboStoreLineId(bannerId, product.productId, product.variantId);
      const comboLine: StoreCartLineItem = {
        lineId,
        productId: product.productId,
        variantId: product.variantId,
        variantName: product.variantName,
        unit: product.unit,
        service: service as StoreCartLineItem["service"],
        name: product.name,
        imageUrl: product.imageUrl ?? null,
        quantity,
        unitPrice: product.price,
        lineTotal: Math.round(product.price * quantity),
        prescriptionRequired: product.prescriptionRequired ?? false,
        comboPackId: bannerId,
      };
      packItems.push(comboLine);
    }
    set({
      items: packItems,
      bannerId: opts?.comboOfferId ? state.bannerId : bannerId,
      comboPack: {
        bannerId,
        price: Math.max(0, price),
        productIds: selected.map((product) => product.productId),
        maxItems,
        comboOfferId: opts?.comboOfferId ?? null,
      },
    });
    persist(get());
  },

  updateQty: (lineId, delta) => {
    if (get().items.find((item) => item.lineId === lineId)?.comboPackId) return;
    const items = get()
      .items.map((i) =>
        i.lineId === lineId
          ? { ...i, quantity: Math.min(20, Math.max(0, i.quantity + delta)), lineTotal: Math.round(i.unitPrice * Math.min(20, Math.max(0, i.quantity + delta))) }
          : i,
      )
      .filter((i) => i.quantity > 0);
    set({ items, couponCode: items.length ? get().couponCode : null });
    persist(get());
  },

  removeLine: (lineId) => {
    if (get().items.find((item) => item.lineId === lineId)?.comboPackId) return;
    const items = get().items.filter((i) => i.lineId !== lineId);
    set({ items, couponCode: items.length ? get().couponCode : null });
    persist(get());
  },

  applyCoupon: (code) => {
    set({ couponCode: code.toUpperCase() });
    persist(get());
  },
  removeCoupon: () => {
    set({ couponCode: null });
    persist(get());
  },
  setTip: (amount) => {
    set({ tip: Math.max(0, amount) });
    persist(get());
  },
  setBannerId: (bannerId) => {
    set({ bannerId });
    persist(get());
  },
  clear: () => {
    set({ items: [], couponCode: null, tip: 0, bannerId: null, comboPack: null });
    void AsyncStorage.removeItem(userStorageKey(STORAGE_BASE));
  },

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(userStorageKey(STORAGE_BASE));
      if (!raw) return;
      const saved = JSON.parse(raw) as { items?: StoreCartLineItem[]; couponCode?: string | null; tip?: number; bannerId?: string | null; comboPack?: StoreCartState["comboPack"] };
      const items = (saved.items ?? []).map((item) =>
        item.comboPackId && item.lineId === storeLineId(item.productId)
          ? { ...item, lineId: comboStoreLineId(item.comboPackId, item.productId, item.variantId) }
          : item,
      );
      const comboPack = saved.comboPack
        ? {
            ...saved.comboPack,
            maxItems: Math.max(1, Math.floor(saved.comboPack.maxItems ?? saved.comboPack.productIds?.length ?? 15)),
            comboOfferId: saved.comboPack.comboOfferId ?? null,
          }
        : null;
      set({ items, couponCode: saved.couponCode ?? null, tip: saved.tip ?? 0, bannerId: saved.bannerId ?? null, comboPack });
    } catch {
      // A corrupt store cart is discarded rather than blocking app start.
    }
  },
}));

export function useStoreCartItemCount(): number {
  const items = useStoreCartStore((s) => s.items);
  return useMemo(() => items.reduce((sum, i) => sum + i.quantity, 0), [items]);
}

// Client-side estimate includes the fixed-price banner pack discount. The
// server re-derives the authoritative total at order time.
export function useStoreCartBill(): StoreCartBill {
  const items = useStoreCartStore((s) => s.items);
  const tip = useStoreCartStore((s) => s.tip);
  const comboPack = useStoreCartStore((s) => s.comboPack);
  const settings = usePricingStore((s) => s.settings);
  return useMemo(() => {
    const itemTotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
    const required = comboPack?.maxItems ?? 15;
    const comboItems = comboPack
      ? items.filter((item) => comboPack.productIds.includes(item.productId) && item.comboPackId === comboPack.bannerId)
      : [];
    const comboGross =
      comboItems.length === required && comboItems.length === (comboPack?.productIds.length ?? 0)
        ? comboItems.reduce((sum, item) => sum + item.lineTotal, 0)
        : 0;
    const couponDiscount = comboGross > 0 ? Math.max(0, comboGross - comboPack!.price) : 0;
    const payableItems = Math.max(0, itemTotal - couponDiscount);
    const deliveryFee = settings.deliveryFee;
    const platformFee = settings.platformFee;
    const taxes = Math.round((payableItems * settings.taxRatePercent) / 100);
    const total = payableItems + deliveryFee + platformFee + taxes + tip;
    return { itemTotal, couponDiscount, deliveryFee, platformFee, taxes, tip, total };
  }, [items, comboPack, tip, settings]);
}
