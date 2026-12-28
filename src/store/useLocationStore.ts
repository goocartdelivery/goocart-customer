import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { locationService, type LocationUnavailableReason } from "@/services/LocationService";
import { readLegacyUser, readToken } from "@/services/SessionStorage";
import { getAuthToken } from "@/services/apiClient";
import type { Address, CustomerUser } from "@/types";
import { MAX_ADDRESSES, useAddressStore } from "@/store/useAddressStore";
import { formatReadableAddress, getReadableLocationName, isGenericLocationText } from "@/utils/locationAddress";
import { GOOCART_MAIN_STORE_LOCATION } from "@/constants/serviceArea";

const LEGACY_KEY = "goocart.location.v1";
const STORAGE_KEY = "goocart.location.v2";
const DENIED_KEY = "goocart.location.denied.v1";
export const MAX_SAVED_LOCATIONS = MAX_ADDRESSES;

export type SelectedLocation = {
  label: string;
  address: string;
  city: string;
  region: string;
  latitude: number | null;
  longitude: number | null;
  street?: string;
  suburb?: string;
  state?: string;
  pincode?: string;
  country?: string;
  village?: string;
  town?: string;
  district?: string;
  county?: string;
};

export type SavedLocation = SelectedLocation & { id: string };

export type LocationStatus = "idle" | "fetching" | "detected" | "unavailable";

type PersistedV2 = {
  selectedId: string | null;
  saved: SavedLocation[];
};

type LocationState = {
  selected: SelectedLocation | null;
  saved: SavedLocation[];
  selectedId: string | null;
  hasHydrated: boolean;
  hasCachedLocation: boolean;
  isResolving: boolean;
  status: LocationStatus;
  statusReason: LocationUnavailableReason | null;
  deniedAsked: boolean;
  hydrate: () => Promise<void>;
  /** Pull server addresses into the location UI (when logged in). */
  syncWithServer: () => Promise<void>;
  detectCurrentLocation: (forcePrompt?: boolean) => Promise<boolean>;
  refreshCurrentLocation: () => Promise<void>;
  resolveCurrentLocation: () => Promise<boolean>;
  chooseLocation: (location: SelectedLocation) => Promise<{ ok: true } | { ok: false; reason: "limit" }>;
  selectSavedLocation: (id: string) => Promise<void>;
  removeSavedLocation: (id: string) => Promise<void>;
  /** Wipe guest AsyncStorage + in-memory pins (call on login / logout). */
  clearGuestLocation: () => Promise<void>;
};

let detectInFlight: Promise<boolean> | null = null;
let syncInFlight: Promise<void> | null = null;

function newId(): string {
  return `loc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function isLoggedIn(): boolean {
  return Boolean(getAuthToken());
}

/** Guest-only disk write. Logged-in users never touch location AsyncStorage. */
async function persistGuest(selectedId: string | null, saved: SavedLocation[]) {
  if (isLoggedIn()) return;
  const payload: PersistedV2 = { selectedId, saved };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

async function clearLocationDisk(): Promise<void> {
  await Promise.all([AsyncStorage.removeItem(STORAGE_KEY), AsyncStorage.removeItem(LEGACY_KEY)]);
}

function emptyLocationPatch(): Partial<LocationState> {
  return {
    selected: null,
    saved: [],
    selectedId: null,
    hasCachedLocation: false,
    status: "idle",
    statusReason: null,
  };
}

function pickSelected(saved: SavedLocation[], selectedId: string | null): SelectedLocation | null {
  if (!saved.length) return null;
  const match = selectedId ? saved.find((s) => s.id === selectedId) : null;
  return match ?? saved[0] ?? null;
}

function norm(value: string | undefined | null): string {
  return (value ?? "").trim().toLowerCase();
}

function normalizeCoordinate(value: number | string | null | undefined, min: number, max: number): number | null {
  const parsed = typeof value === "number" ? value : Number(String(value ?? "").trim());
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : null;
}

/** Placeholder GPS rows that never got a real place name / address. */
function isPlaceholderLocation(loc: SelectedLocation): boolean {
  const label = norm(loc.label);
  const address = norm(loc.address);
  const city = norm(loc.city);
  if (label === "current location") return true;
  if (!address || address === "current location") {
    if (!city || city === "current location") return true;
  }
  // A named pin with coordinates is still a real saved place even when
  // reverse geocoding could only provide its coordinates. The old check
  // discarded these rows after the picker returned, reopening the required
  // location sheet as if nothing had been saved.
  return false;
}

function coordsKey(lat: number | null | undefined, lng: number | null | undefined): string | null {
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return `${lat.toFixed(4)},${lng.toFixed(4)}`;
}

function sanitizeSaved(saved: SavedLocation[]): SavedLocation[] {
  const named = saved.filter((loc) => !isPlaceholderLocation(loc));
  const namedCoords = new Set(
    named.map((loc) => coordsKey(loc.latitude, loc.longitude)).filter((k): k is string => Boolean(k)),
  );

  const cleaned: SavedLocation[] = [];
  const seenCoords = new Set<string>();
  const seenLabels = new Set<string>();

  // When an older generic pin and a real reverse-geocoded address share the
  // same coordinates, keep the richer address instead of letting insertion
  // order preserve the generic placeholder.
  const detailScore = (loc: SavedLocation) =>
    (loc.address?.split(",").filter(Boolean).length ?? 0)
    + (loc.street ? 2 : 0)
    + (loc.pincode ? 1 : 0)
    + (loc.city ? 1 : 0);
  const ordered = [...named].sort((a, b) => detailScore(b) - detailScore(a));

  for (const loc of ordered) {
    const labelKey = norm(loc.label) || "other";
    const cKey = coordsKey(loc.latitude, loc.longitude);

    if (seenLabels.has(labelKey)) continue;
    if (cKey && seenCoords.has(cKey)) continue;

    seenLabels.add(labelKey);
    if (cKey) seenCoords.add(cKey);
    cleaned.push(loc);
  }

  return cleaned
    .filter((loc) => {
      if (!isPlaceholderLocation(loc)) return true;
      const cKey = coordsKey(loc.latitude, loc.longitude);
      return !(cKey && namedCoords.has(cKey));
    })
    .slice(0, MAX_SAVED_LOCATIONS);
}

function normalizeIncoming(location: SelectedLocation): SelectedLocation {
  let label = location.label?.trim() || "Other";
  if (norm(label) === "current location") label = "Other";
  if (isGenericLocationText(label)) label = "Pinned location";
  const rawAddress = location.address?.trim() || "";
  const addressParts = !isGenericLocationText(rawAddress) && norm(rawAddress) !== "current location" ? [rawAddress] : [];
  const parsedCity = location.city?.trim() && norm(location.city) !== "current location" && !isGenericLocationText(location.city)
    ? location.city.trim()
    : (location.village || location.town || "");
  // Older builds persisted the serviceability message as the address and left
  // the locality empty. Repair those rows on read so the same coordinates can
  // still be used without showing or sending the status message as an address.
  const city = parsedCity || (isGenericLocationText(rawAddress) ? "Jangareddygudem" : "");
  const fallback = formatReadableAddress(
    [city, location.region || location.state, location.pincode, location.country],
    getReadableLocationName(label, "", city),
  );
  const address = formatReadableAddress(
    [...addressParts, location.street, location.village, location.town, location.suburb, city, location.district, location.county, location.region || location.state, location.pincode, location.country],
    fallback || "Pinned location",
  );
  // Server address payloads from older records may contain coordinates as
  // strings. Keep them numeric so serviceability/catalog requests do not
  // silently drop latitude and longitude.
  let latitude = normalizeCoordinate(location.latitude, -90, 90);
  let longitude = normalizeCoordinate(location.longitude, -180, 180);
  let pincode = location.pincode?.trim() || "";

  // Very early guest builds saved the broad city name as a delivery pin and
  // dropped its coordinates. Recover that one known GooCart service-area pin
  // using the authoritative main-store location instead of sending a catalog
  // request with no coordinates (which the backend must reject).
  const genericJangareddygudem =
    !latitude && !longitude &&
    [label, rawAddress, city].some((part) => norm(part).includes("jangareddygudem"));
  if (genericJangareddygudem) {
    latitude = GOOCART_MAIN_STORE_LOCATION.latitude;
    longitude = GOOCART_MAIN_STORE_LOCATION.longitude;
    if (!pincode) pincode = "534447";
  }

  return { ...location, label, address, city: city || location.city, latitude, longitude, pincode };
}

function addressToSaved(a: Address): SavedLocation {
  const line = formatReadableAddress(
    [a.line1, a.street, a.landmark, a.city, a.state, a.pincode],
    formatReadableAddress([a.city, a.state, a.pincode], "Address details unavailable"),
  );
  const normalized = normalizeIncoming({
    label: a.label || "Other",
    address: line,
    city: a.city || "",
    region: a.state || "",
    latitude: a.latitude,
    longitude: a.longitude,
    street: a.street,
    state: a.state,
    pincode: a.pincode,
    suburb: a.landmark || undefined,
  });
  return {
    id: a.id,
    ...normalized,
  };
}

async function locationToAddressPayload(loc: SelectedLocation): Promise<Omit<Address, "id"> & { isDefault?: boolean }> {
  const user = await readLegacyUser<CustomerUser>();
  const readableAddress = formatReadableAddress([loc.address]);
  const addressHead = readableAddress.split(",").map((part) => part.trim()).find((part) => part && !/^address details unavailable$/i.test(part));
  const house = [loc.street, loc.suburb, addressHead, getReadableLocationName(loc.label, loc.address, loc.city)]
    .map((part) => part?.trim())
    .find((part) => Boolean(part) && norm(part) !== "other") || "Selected location";
  return {
    label: loc.label.trim().slice(0, 40) || "Other",
    line1: house,
    street: loc.street?.trim() || undefined,
    landmark: [loc.village, loc.town, loc.suburb, loc.district, loc.county]
      .map((part) => part?.trim())
      .filter((part) => Boolean(part) && norm(part!) !== norm(loc.city))
      .join(", ") || undefined,
    city: loc.city?.trim() || "",
    state: (loc.region || loc.state || "").trim(),
    pincode: loc.pincode?.trim() || "",
    contactName: user?.name || "Customer",
    contactPhone: user?.phone || "",
    latitude: loc.latitude as number,
    longitude: loc.longitude as number,
    isDefault: true,
  };
}

async function applyLocal(
  set: (partial: Partial<LocationState>) => void,
  saved: SavedLocation[],
  selectedId: string | null,
) {
  const cleaned = sanitizeSaved(saved);
  const selected = pickSelected(cleaned, selectedId);
  const sid =
    selected && "id" in selected ? (selected as SavedLocation).id : cleaned[0]?.id ?? null;
  // Disk only for guests — logged-in session is memory/server only.
  if (!isLoggedIn()) {
    await persistGuest(sid, cleaned);
  }
  set({
    saved: cleaned,
    selectedId: sid,
    selected,
    hasCachedLocation: cleaned.length > 0,
    status: selected ? "detected" : "idle",
    statusReason: null,
  });
}

function applyFromAddressStore(set: (partial: Partial<LocationState>) => void) {
  const { addresses, selectedId } = useAddressStore.getState();
  const saved = sanitizeSaved(addresses.map(addressToSaved));
  const selected = pickSelected(saved, selectedId);
  const sid =
    selected && "id" in selected ? (selected as SavedLocation).id : saved[0]?.id ?? null;
  // Server is source of truth — never mirror into guest localStorage.
  void clearLocationDisk();
  set({
    saved,
    selectedId: sid,
    selected,
    hasCachedLocation: saved.length > 0,
    status: selected ? "detected" : "idle",
    statusReason: null,
  });
}

export const useLocationStore = create<LocationState>((set, get) => ({
  selected: null,
  saved: [],
  selectedId: null,
  hasHydrated: false,
  hasCachedLocation: false,
  isResolving: false,
  status: "idle",
  statusReason: null,
  deniedAsked: false,

  hydrate: async () => {
    try {
      const deniedRaw = await AsyncStorage.getItem(DENIED_KEY);
      const deniedAsked = deniedRaw === "1";

      // Prefer persisted auth token so parallel root hydrate is correct even
      // before useAuthStore.token is set.
      const token = (await readToken()) || getAuthToken();
      if (token) {
        await clearLocationDisk();
        set({
          ...emptyLocationPatch(),
          deniedAsked,
          hasHydrated: true,
        });
        void get().syncWithServer();
        return;
      }

      const [rawV2, rawLegacy] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEY),
        AsyncStorage.getItem(LEGACY_KEY),
      ]);

      let saved: SavedLocation[] = [];
      let selectedId: string | null = null;

      if (rawV2) {
        const parsed = JSON.parse(rawV2) as PersistedV2;
        saved = Array.isArray(parsed.saved) ? parsed.saved : [];
        selectedId = parsed.selectedId;
      } else if (rawLegacy) {
        const legacy = JSON.parse(rawLegacy) as SelectedLocation;
        if (!isPlaceholderLocation(legacy)) {
          const id = newId();
          saved = [{ ...normalizeIncoming(legacy), id }];
          selectedId = id;
        }
        await AsyncStorage.removeItem(LEGACY_KEY);
      }

      saved = sanitizeSaved(saved.map((s) => ({ ...normalizeIncoming(s), id: s.id })));
      const selected = pickSelected(saved, selectedId);
      selectedId = selected && "id" in selected ? (selected as SavedLocation).id : saved[0]?.id ?? null;

      await persistGuest(selectedId, saved);
      set({
        saved,
        selectedId,
        selected,
        hasCachedLocation: saved.length > 0,
        deniedAsked,
        hasHydrated: true,
        status: selected ? "detected" : "idle",
      });
    } catch {
      set({
        ...emptyLocationPatch(),
        deniedAsked: false,
        hasHydrated: true,
      });
    }
  },

  syncWithServer: async () => {
    if (!isLoggedIn()) return;
    if (syncInFlight) return syncInFlight;
    syncInFlight = (async () => {
      try {
        // Guest pins must not survive into a signed-in session.
        await clearLocationDisk();
        await useAddressStore.getState().refresh();
        applyFromAddressStore(set);
      } catch {
        // Keep in-memory server projection if refresh already applied; otherwise empty.
        if (!useAddressStore.getState().addresses.length) {
          set(emptyLocationPatch());
        }
      } finally {
        syncInFlight = null;
      }
    })();
    return syncInFlight;
  },

  clearGuestLocation: async () => {
    await clearLocationDisk();
    set(emptyLocationPatch());
  },

  detectCurrentLocation: (forcePrompt = false) => {
    if (detectInFlight) return detectInFlight;
    detectInFlight = (async () => {
      set({ isResolving: true, status: "fetching", statusReason: null });
      try {
        const granted = await locationService.hasPermission();
        if (!granted) {
          if (!forcePrompt && get().deniedAsked) {
            set({ isResolving: false, status: "unavailable", statusReason: "permission" });
            return false;
          }
          const ok = await locationService.requestPermission();
          const canAskAgain = await locationService.canAskAgain();
          if (!ok) {
            await AsyncStorage.setItem(DENIED_KEY, "1");
            set({
              deniedAsked: true,
              isResolving: false,
              status: "unavailable",
              statusReason: canAskAgain ? "permission" : "permanently-denied",
            });
            return false;
          }
          await AsyncStorage.removeItem(DENIED_KEY);
          set({ deniedAsked: false });
        } else if (get().deniedAsked) {
          await AsyncStorage.removeItem(DENIED_KEY);
          set({ deniedAsked: false });
        }

        const resolution = await locationService.resolve();
        if (resolution.state !== "success") {
          set({ isResolving: false, status: "unavailable", statusReason: resolution.state });
          return false;
        }

        if (get().saved.length > 0 && get().selected && !isPlaceholderLocation(get().selected!)) {
          set({ isResolving: false, status: "detected", statusReason: null });
          return true;
        }

        set({
          isResolving: false,
          status: "detected",
          statusReason: null,
          selected: {
            label: resolution.location.label || "Other",
            address: resolution.location.address,
            city: resolution.location.city,
            region: resolution.location.region,
            latitude: resolution.location.latitude,
            longitude: resolution.location.longitude,
            street: resolution.location.street,
            pincode: resolution.location.pincode,
            suburb: resolution.location.suburb,
            village: resolution.location.village,
            town: resolution.location.town,
            district: resolution.location.district,
            county: resolution.location.county,
            country: resolution.location.country,
          },
        });
        return true;
      } catch {
        set({ isResolving: false, status: "unavailable", statusReason: "unavailable" });
        return false;
      } finally {
        detectInFlight = null;
      }
    })();
    return detectInFlight;
  },

  refreshCurrentLocation: async () => {
    // Named pins only — do not auto-create "Current location" rows.
  },

  resolveCurrentLocation: async () => get().detectCurrentLocation(true),

  chooseLocation: async (location) => {
    const incoming = normalizeIncoming(location);

    if (isLoggedIn()) {
      if (
        incoming.latitude == null ||
        incoming.longitude == null ||
        !Number.isFinite(incoming.latitude) ||
        !Number.isFinite(incoming.longitude)
      ) {
        // No coords to save on the server — memory only, never guest disk.
        const id = newId();
        await applyLocal(set, [{ ...incoming, id }, ...get().saved], id);
        return { ok: true };
      } else {
        const addrStore = useAddressStore.getState();
        const labelKey = norm(incoming.label);
        const incomingCoords = coordsKey(incoming.latitude, incoming.longitude);
        const existing =
          addrStore.addresses.find((a) => norm(a.label) === labelKey) ??
          addrStore.addresses.find(
            (a) => coordsKey(a.latitude, a.longitude) === incomingCoords,
          );

        try {
          if (existing) {
            await addrStore.updateAddress(existing.id, {
              ...await locationToAddressPayload(incoming),
              isDefault: true,
            });
          } else if (addrStore.addresses.length >= MAX_SAVED_LOCATIONS) {
            return { ok: false, reason: "limit" };
          } else {
            await addrStore.addAddress(await locationToAddressPayload(incoming));
          }
          applyFromAddressStore(set);
          return { ok: true };
        } catch (e) {
          const msg = e instanceof Error ? e.message : "";
          if (/limit|ADDRESS_LIMIT|409/i.test(msg)) return { ok: false, reason: "limit" };
          // Offline logged-in: memory only — never write guest AsyncStorage.
          const id = existing?.id ?? newId();
          const rest = get().saved.filter(
            (s) => s.id !== id && norm(s.label) !== norm(incoming.label),
          );
          await applyLocal(set, [{ ...incoming, id }, ...rest], id);
          return { ok: true };
        }
      }
    }

    // Guest: AsyncStorage only.
    let saved = sanitizeSaved([...get().saved]);
    const incomingCoords = coordsKey(incoming.latitude, incoming.longitude);
    saved = saved.filter((s) => {
      if (isPlaceholderLocation(s)) return false;
      const cKey = coordsKey(s.latitude, s.longitude);
      if (incomingCoords && cKey === incomingCoords) return false;
      return true;
    });

    const labelKey = norm(incoming.label);
    const existingIdx = saved.findIndex((s) => norm(s.label) === labelKey);

    let id: string;
    if (existingIdx >= 0) {
      id = saved[existingIdx].id;
      saved[existingIdx] = { ...incoming, id };
    } else if (saved.length < MAX_SAVED_LOCATIONS) {
      id = newId();
      saved = [{ ...incoming, id }, ...saved];
    } else {
      return { ok: false, reason: "limit" };
    }

    await applyLocal(set, saved, id);
    return { ok: true };
  },

  selectSavedLocation: async (id) => {
    const entry = get().saved.find((s) => s.id === id);
    if (!entry) return;

    if (isLoggedIn() && useAddressStore.getState().addresses.some((a) => a.id === id)) {
      useAddressStore.getState().select(id);
      applyFromAddressStore(set);
      return;
    }

    await persistGuest(id, get().saved);
    set({ selectedId: id, selected: entry, status: "detected", statusReason: null });
  },

  removeSavedLocation: async (id) => {
    if (isLoggedIn() && useAddressStore.getState().addresses.some((a) => a.id === id)) {
      try {
        await useAddressStore.getState().removeAddress(id);
        applyFromAddressStore(set);
        return;
      } catch {
        // Fall through to local remove.
      }
    }

    const saved = sanitizeSaved(get().saved.filter((s) => s.id !== id));
    let selectedId = get().selectedId === id ? saved[0]?.id ?? null : get().selectedId;
    const selected = pickSelected(saved, selectedId);
    if (selected && "id" in selected) selectedId = (selected as SavedLocation).id;
    await applyLocal(set, saved, selectedId);
  },
}));
