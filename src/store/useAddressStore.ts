import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/services/apiClient";
import { Address } from "@/types";
import { reverseGeocodeDetailed } from "@/services/PlacesService";
import { formatReadableAddress, isCoordinatePair } from "@/utils/locationAddress";

// Signed-out / offline cache. When authenticated, the server
// (server/src/routes/customer.ts) is the source of truth.
const CACHE_KEY = "goocart.addresses.cache.v1";

export const MAX_ADDRESSES = 4;

type ServerAddress = {
  id: string;
  label: string;
  house: string;
  street: string;
  landmark: string;
  area: string;
  city: string;
  pincode: string;
  latitude: number;
  longitude: number;
  contactName: string;
  contactPhone: string;
  isDefault: boolean;
};

// The server has no separate "building" or "state" field — building is
// folded into street, and state maps to area for display.
function fromServer(a: ServerAddress): Address {
  return {
    id: a.id,
    label: a.label,
    line1: a.house,
    street: a.street || undefined,
    landmark: a.landmark || undefined,
    city: a.city,
    state: a.area || "",
    pincode: a.pincode,
    contactName: a.contactName,
    contactPhone: a.contactPhone,
    latitude: a.latitude,
    longitude: a.longitude,
  };
}

function toServerPayload(a: Omit<Address, "id"> & { isDefault?: boolean }) {
  return {
    label: a.label,
    house: a.line1,
    street: [a.building, a.street].filter(Boolean).join(", "),
    landmark: a.landmark ?? "",
    area: a.state ?? "",
    city: a.city,
    pincode: a.pincode,
    latitude: a.latitude,
    longitude: a.longitude,
    contactName: a.contactName,
    contactPhone: a.contactPhone,
    isDefault: a.isDefault,
  };
}

/** Repair older saved addresses where a previous app build stored GPS text in the house field. */
async function resolveCoordinateOnlyAddress(address: Address): Promise<Address> {
  if (!isCoordinatePair(address.line1)) return address;
  const place = await reverseGeocodeDetailed(address.latitude, address.longitude);
  if (!place) return address;

  const line1 = [place.street, place.name, place.village, place.town, place.suburb, place.city, place.district, place.county]
    .map((part) => part?.trim())
    .find((part) => Boolean(part) && !isCoordinatePair(part)) || "";
  if (!line1) return address;

  const street = isCoordinatePair(address.street) ? place.street || "" : address.street || place.street || "";
  const landmark = formatReadableAddress(
    [
      isCoordinatePair(address.landmark) ? "" : address.landmark,
      place.village,
      place.town,
      place.suburb,
      place.district,
      place.county,
    ],
  );
  const updated: Address = {
    ...address,
    line1,
    street: street || undefined,
    landmark: landmark || undefined,
    city: address.city || place.city || place.town || place.village || place.suburb || "",
    state: address.state || place.state || "",
    pincode: address.pincode || place.pincode || "",
  };

  // Keep the corrected address for future sessions when the backend is reachable.
  try {
    const data = await apiPatch<{ address: ServerAddress }>(`/api/v1/customer/addresses/${address.id}`, {
      house: updated.line1,
      street: updated.street || "",
      landmark: updated.landmark || "",
      city: updated.city,
      area: updated.state,
      pincode: updated.pincode,
    });
    return fromServer(data.address);
  } catch {
    return updated;
  }
}

type AddressState = {
  addresses: Address[];
  selectedId: string | null;
  hasHydrated: boolean;
  loading: boolean;
  error: string | null;
  hydrate: () => Promise<void>;
  refresh: () => Promise<void>;
  select: (id: string) => void;
  addAddress: (address: Omit<Address, "id"> & { isDefault?: boolean }) => Promise<Address>;
  updateAddress: (id: string, patch: Partial<Omit<Address, "id">> & { isDefault?: boolean }) => Promise<void>;
  removeAddress: (id: string) => Promise<void>;
  selected: () => Address | null;
  /** Clear in-memory addresses and wipe the AsyncStorage cache (call on logout). */
  reset: () => Promise<void>;
};

function cache(addresses: Address[], selectedId: string | null) {
  void AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ addresses, selectedId }));
}

async function clearAddressDisk(): Promise<void> {
  await AsyncStorage.removeItem(CACHE_KEY);
}

export const useAddressStore = create<AddressState>((set, get) => ({
  addresses: [],
  selectedId: null,
  hasHydrated: false,
  loading: false,
  error: null,

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { addresses: Address[]; selectedId: string | null };
        set({ addresses: parsed.addresses ?? [], selectedId: parsed.selectedId ?? null });
      }
    } catch {
      // Corrupt cache is discarded rather than blocking app start.
    } finally {
      set({ hasHydrated: true });
    }
  },

  refresh: async () => {
    set({ loading: true, error: null });
    try {
      const data = await apiGet<{ addresses: ServerAddress[] }>("/api/v1/customer/addresses");
      const addresses = await Promise.all(data.addresses.map((item) => resolveCoordinateOnlyAddress(fromServer(item))));
      const defaultServerAddress = data.addresses.find((s) => s.isDefault);
      const selectedId = defaultServerAddress?.id ?? addresses[0]?.id ?? null;
      set({ addresses, selectedId, loading: false });
      cache(addresses, selectedId);
    } catch (e) {
      // Guest / offline keeps whatever was cached.
      set({ loading: false, error: e instanceof Error ? e.message : "Could not load addresses" });
    }
  },

  select: (id) => {
    set({ selectedId: id });
    cache(get().addresses, id);
    // Persist active delivery pin on the server (isDefault).
    void apiPatch(`/api/v1/customer/addresses/${id}`, { isDefault: true }).catch(() => {});
  },

  addAddress: async (address) => {
    const data = await apiPost<{ address: ServerAddress }>("/api/v1/customer/addresses", toServerPayload(address));
    const created = fromServer(data.address);
    const makeDefault = address.isDefault !== false;
    const addresses = [...get().addresses, created];
    const selectedId = makeDefault ? created.id : get().selectedId ?? created.id;
    set({ addresses, selectedId });
    cache(addresses, selectedId);
    return created;
  },

  updateAddress: async (id, patch) => {
    const payload: Record<string, unknown> = {};
    if (patch.label !== undefined) payload.label = patch.label;
    if (patch.line1 !== undefined) payload.house = patch.line1;
    if (patch.street !== undefined || patch.building !== undefined) {
      payload.street = [patch.building, patch.street].filter(Boolean).join(", ");
    }
    if (patch.landmark !== undefined) payload.landmark = patch.landmark;
    if (patch.city !== undefined) payload.city = patch.city;
    if (patch.state !== undefined) payload.area = patch.state;
    if (patch.pincode !== undefined) payload.pincode = patch.pincode;
    if (patch.latitude !== undefined) payload.latitude = patch.latitude;
    if (patch.longitude !== undefined) payload.longitude = patch.longitude;
    if (patch.contactName !== undefined) payload.contactName = patch.contactName;
    if (patch.contactPhone !== undefined) payload.contactPhone = patch.contactPhone;
    if (patch.isDefault === true) payload.isDefault = true;

    const data = await apiPatch<{ address: ServerAddress }>(`/api/v1/customer/addresses/${id}`, payload);
    const updated = fromServer(data.address);
    let addresses = get().addresses.map((a) => (a.id === id ? updated : a));
    let selectedId = get().selectedId;
    if (patch.isDefault === true) selectedId = id;
    set({ addresses, selectedId });
    cache(addresses, selectedId);
  },

  removeAddress: async (id) => {
    await apiDelete(`/api/v1/customer/addresses/${id}`);
    const addresses = get().addresses.filter((a) => a.id !== id);
    const selectedId = get().selectedId === id ? addresses[0]?.id ?? null : get().selectedId;
    set({ addresses, selectedId });
    cache(addresses, selectedId);
  },

  selected: () => get().addresses.find((a) => a.id === get().selectedId) ?? get().addresses[0] ?? null,

  reset: async () => {
    set({ addresses: [], selectedId: null, loading: false, error: null });
    await clearAddressDisk();
  },
}));

export function useSelectedAddress(): Address | null {
  const addresses = useAddressStore((s) => s.addresses);
  const selectedId = useAddressStore((s) => s.selectedId);
  return addresses.find((a) => a.id === selectedId) ?? addresses[0] ?? null;
}
