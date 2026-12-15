import * as Location from "expo-location";
import { SERVICE_AREA_CENTER, SERVICE_AREA_RADIUS_KM, isInsideServiceArea } from "@/constants/serviceArea";

// Photon is an OpenStreetMap geocoder. Search uses a configured endpoint in
// production; reverse lookup can fall back to the public instance when the
// device geocoder cannot identify a street.
export type PlaceSuggestion = { label: string; placeId?: string; latitude?: number; longitude?: number };

// Use a configured Photon server when provided; otherwise use the public
// instance for moderate, user-triggered lookups in development and release.
const PHOTON_URL = process.env.EXPO_PUBLIC_PHOTON_URL?.trim().replace(/\/$/, "") || "https://photon.komoot.io";
const PHOTON_REVERSE_URL = PHOTON_URL;
const DEVICE_GEOCODE_TIMEOUT_MS = 5_000;

async function reverseGeocodeDeviceWithTimeout(latitude: number, longitude: number) {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Location.reverseGeocodeAsync({ latitude, longitude }),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("device-geocode-timeout")), DEVICE_GEOCODE_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: { name?: string; street?: string; housenumber?: string; district?: string; suburb?: string; locality?: string; city?: string; town?: string; village?: string; county?: string; state?: string; postcode?: string; country?: string };
};

function photonLabel(place: NonNullable<PhotonFeature["properties"]>): string {
  const street = [place.housenumber, place.street].filter(Boolean).join(" ");
  const locality = place.city || place.town || place.village || place.suburb || place.locality || place.district || place.county;
  const parts = [place.name, street, locality, place.state, place.postcode, place.country].filter(Boolean) as string[];
  const seen = new Set<string>();
  return parts.filter((part) => { const key = part.trim().toLocaleLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; }).join(", ");
}

function serviceAreaBounds(): string {
  const latDelta = SERVICE_AREA_RADIUS_KM / 111.32;
  const lonDelta = SERVICE_AREA_RADIUS_KM / (111.32 * Math.cos((SERVICE_AREA_CENTER.latitude * Math.PI) / 180));
  return [SERVICE_AREA_CENTER.longitude - lonDelta, SERVICE_AREA_CENTER.latitude - latDelta, SERVICE_AREA_CENTER.longitude + lonDelta, SERVICE_AREA_CENTER.latitude + latDelta].join(",");
}

export async function searchPlaces(query: string, near: { latitude: number; longitude: number } = SERVICE_AREA_CENTER, signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];
  try {
    const request = async (bounded: boolean) => {
      const params = new URLSearchParams({ q: trimmed, limit: "15", lang: "en", countrycode: "in", lat: String(near.latitude), lon: String(near.longitude), zoom: "15", location_bias_scale: "0.2" });
      if (bounded) params.set("bbox", serviceAreaBounds());
      const res = await fetch(`${PHOTON_URL}/api?${params.toString()}`, { signal, headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`Photon search returned ${res.status}.`);
      return (await res.json()) as { features?: PhotonFeature[] };
    };
    // Photon can return no hits for a tight bbox even when a matching local
    // landmark exists. Retry with location bias only, then keep the same
    // service-radius filter below so remote places are never selectable.
    const first = await request(true);
    const mapFeatures = (features: PhotonFeature[]) => features.flatMap((feature) => {
      const coordinates = feature.geometry?.coordinates;
      if (!coordinates || coordinates.length < 2) return [];
      const [longitude, latitude] = coordinates;
      const label = feature.properties ? photonLabel(feature.properties) : "";
      if (!label || !Number.isFinite(latitude) || !Number.isFinite(longitude) || !isInsideServiceArea({ latitude, longitude })) return [];
      return [{ label, latitude, longitude }];
    });
    const boundedResults = mapFeatures(first.features ?? []);
    if (boundedResults.length) return boundedResults.slice(0, 8);
    const fallback = await request(false);
    const seen = new Set<string>();
    return mapFeatures(fallback.features ?? []).filter((place) => {
      const key = `${place.latitude.toFixed(5)}:${place.longitude.toFixed(5)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 8);
  } catch {
    if (signal?.aborted) return [];
    throw new Error("Photon place search is unavailable.");
  }
}

/** Photon search returns coordinates for the Leaflet map. */
export async function searchPlacesOsm(query: string, near?: { latitude: number; longitude: number }, signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  return searchPlaces(query, near ?? SERVICE_AREA_CENTER, signal);
}

// Photon search predictions already include their coordinates.
export async function resolvePlace(suggestion: PlaceSuggestion): Promise<{ latitude: number; longitude: number; address: string } | null> {
  if (suggestion.latitude != null && suggestion.longitude != null) {
    return { latitude: suggestion.latitude, longitude: suggestion.longitude, address: suggestion.label };
  }
  return null;
}

export type ReverseGeocodeDetailedResult = {
  street: string;
  name?: string;
  city: string;
  state: string;
  pincode: string;
  village?: string;
  town?: string;
  district?: string;
  county?: string;
  suburb?: string;
  country?: string;
};

async function reverseWithPhoton(latitude: number, longitude: number): Promise<ReverseGeocodeDetailedResult | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    // `/reverse` rejects `zoom` (that parameter only applies to `/api`).
    // Sending it made Photon return 400, so the picker silently fell back
    // to showing raw coordinates instead of the place name/address.
    const params = new URLSearchParams({ lat: String(latitude), lon: String(longitude), lang: "en" });
    const response = await fetch(`${PHOTON_REVERSE_URL}/reverse?${params.toString()}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { features?: PhotonFeature[] };
    const place = data.features?.[0]?.properties;
    if (!place) return null;
    const street = [place.housenumber, place.street].filter(Boolean).join(" ").trim();
    const village = place.village || "";
    const town = place.town || "";
    const city = place.city || place.town || place.village || place.suburb || place.locality || "";
    const suburb = place.suburb || "";
    const district = place.district || "";
    const county = place.county || "";
    const state = place.state || "";
    const pincode = place.postcode || "";
    const country = place.country || "";
    return street || village || town || city || suburb || district || county || state || pincode || place.name
      ? { street, name: place.name || "", village, town, city, suburb, district, county, state, pincode, country }
      : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

// Return structured address parts and enrich native results with OSM locality
// data so villages, districts and postal codes are not discarded.
// Null means the geocoder had no row for these coordinates (a different
// situation from "row exists but fields are sparse", which stays ok).
export async function reverseGeocodeDetailed(latitude: number, longitude: number): Promise<ReverseGeocodeDetailedResult | null> {
  let deviceResult: ReverseGeocodeDetailedResult | null = null;
  try {
    const [place] = await reverseGeocodeDeviceWithTimeout(latitude, longitude);
    if (place) {
      deviceResult = {
        street: place.street || place.name || "",
        name: place.name || "",
        city: place.city || "",
        state: place.region || "",
        pincode: place.postalCode || "",
        district: place.district || "",
        county: place.subregion || "",
        country: place.country || "",
      };
      // Continue to Photon to fill village/town/district and missing postal data.
    }
  } catch {
    // Fall through to Photon when the device provider is unavailable.
  }
  const photonResult = await reverseWithPhoton(latitude, longitude);
  if (!photonResult) return deviceResult;
  return {
    ...photonResult,
    ...deviceResult,
    street: deviceResult?.street || photonResult.street,
    name: deviceResult?.name || photonResult.name || "",
    village: photonResult.village || deviceResult?.village || "",
    town: photonResult.town || deviceResult?.town || "",
    city: photonResult.city || deviceResult?.city || "",
    suburb: photonResult.suburb || deviceResult?.suburb || "",
    district: photonResult.district || deviceResult?.district || "",
    county: photonResult.county || deviceResult?.county || "",
    state: photonResult.state || deviceResult?.state || "",
    pincode: photonResult.pincode || deviceResult?.pincode || "",
    country: photonResult.country || deviceResult?.country || "",
  };
}

// The device's own geocoder (Google Play services on Android) — reliable
// and needs no API key of its own, unlike Nominatim's reverse endpoint
// which this replaced.
export async function reverseGeocode(latitude: number, longitude: number): Promise<string | null> {
  const place = await reverseGeocodeDetailed(latitude, longitude);
  if (!place) return null;
  const candidates = [place.name, place.street, place.village, place.town, place.suburb, place.city, place.district, place.county, place.state, place.pincode, place.country]
    .filter((part): part is string => Boolean(part));
  const seen = new Set<string>();
  return candidates.filter((part) => {
    const key = part.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).join(", ") || null;
}

export type OsmReverseResult = {
  label: string;
  address: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  suburb: string;
  village: string;
  town: string;
  district: string;
  county: string;
};

function uniqueAddressParts(parts: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  return parts.map((part) => part?.trim() ?? "").filter((part) => {
    const key = part.toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Photon reverse geocoding pairs with the Leaflet/OSM map picker. If the
// geocoder is unavailable, fall back to the device geocoder.
export async function reverseGeocodeDetailedOsm(latitude: number, longitude: number): Promise<OsmReverseResult | null> {
  try {
    const params = new URLSearchParams({ lat: String(latitude), lon: String(longitude), lang: "en" });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let res: Response;
    try {
      res = await fetch(`${PHOTON_REVERSE_URL}/reverse?${params.toString()}`, { signal: controller.signal, headers: { Accept: "application/json" } });
    } finally {
      clearTimeout(timeout);
    }
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const place = data.features?.[0]?.properties;
      if (place) {
      const street = [place.housenumber, place.street].filter(Boolean).join(" ").trim();
      const village = place.village || "";
      const town = place.town || "";
      const suburb = place.suburb || "";
      const city = place.city || place.town || place.village || place.suburb || place.locality || "";
      const district = place.district || "";
      const county = place.county || "";
      const state = place.state || "";
      const pincode = place.postcode || "";
      const country = place.country || "";
      const label = place.name || street || village || town || suburb || city || district || county || "Selected location";
      const parts = uniqueAddressParts([place.name, street, village, town, suburb, city, district, county, state, pincode, country]);
      const address = parts.join(", ") || place.name || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      return { label, address, street, city, state, pincode, country, suburb, village, town, district, county };
      }
    }
  } catch {
    // Fall through to device geocoder.
  }

  // The native geocoder can remain pending indefinitely on some Android
  // devices and web previews. Bound this fallback so a map pin can still be
  // confirmed with its exact coordinates when address lookup is unavailable.
  let device: ReverseGeocodeDetailedResult | null = null;
  try {
    device = await Promise.race([
      reverseGeocodeDetailed(latitude, longitude),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), DEVICE_GEOCODE_TIMEOUT_MS)),
    ]);
  } catch {
    device = null;
  }
  if (!device) return null;
  const address = uniqueAddressParts([
    device.name, device.street, device.village, device.town, device.suburb, device.city,
    device.district, device.county, device.state, device.pincode, device.country,
  ]).join(", ") || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  return {
    label: device.name || device.street || device.village || device.town || device.suburb || device.city || device.district || "Selected location",
    address,
    street: device.street,
    city: device.city,
    state: device.state,
    pincode: device.pincode,
    country: "",
    suburb: "",
    village: device.village || "",
    town: device.town || "",
    district: device.district || "",
    county: device.county || "",
  };
}
