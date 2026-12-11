import * as Location from "expo-location";
import { SERVICE_AREA_CENTER, SERVICE_AREA_RADIUS_KM, isInsideServiceArea } from "@/constants/serviceArea";

// Photon is an open-source OpenStreetMap geocoder with search-as-you-type,
// typo tolerance, multilingual data, and geographic bias. Configure a
// self-hosted Photon endpoint for production; the public demo is for
// occasional requests and has no uptime guarantee.
export type PlaceSuggestion = { label: string; placeId?: string; latitude?: number; longitude?: number };

const PHOTON_URL = process.env.EXPO_PUBLIC_PHOTON_URL?.trim().replace(/\/$/, "") || (__DEV__ ? "https://photon.komoot.io" : "");

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: { name?: string; street?: string; housenumber?: string; district?: string; suburb?: string; city?: string; town?: string; village?: string; county?: string; state?: string; postcode?: string; country?: string };
};

function photonLabel(place: NonNullable<PhotonFeature["properties"]>): string {
  const street = [place.housenumber, place.street].filter(Boolean).join(" ");
  const locality = place.city || place.town || place.village || place.suburb || place.district || place.county;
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
  if (!PHOTON_URL) throw new Error("Place search needs EXPO_PUBLIC_PHOTON_URL to point to your Photon server.");

  try {
    const params = new URLSearchParams({ q: trimmed, limit: "8", lang: "en", countrycode: "in", bbox: serviceAreaBounds(), lat: String(near.latitude), lon: String(near.longitude), zoom: "15", location_bias_scale: "0.2" });
    const res = await fetch(`${PHOTON_URL}/api?${params.toString()}`, { signal, headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`Photon search returned ${res.status}.`);
    const data = (await res.json()) as { features?: PhotonFeature[] };
    return (data.features ?? []).flatMap((feature) => {
      const coordinates = feature.geometry?.coordinates;
      if (!coordinates || coordinates.length < 2) return [];
      const [longitude, latitude] = coordinates;
      const label = feature.properties ? photonLabel(feature.properties) : "";
      if (!label || !Number.isFinite(latitude) || !Number.isFinite(longitude) || !isInsideServiceArea({ latitude, longitude })) return [];
      return [{ label, latitude, longitude }];
    });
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
  city: string;
  state: string;
  pincode: string;
};

// Same device geocoder as reverseGeocode, but returns the raw structured
// fields (street / city / region / pincode) instead of a single display
// string — the shape the address form needs when "detect and fill" runs.
// Null means the geocoder had no row for these coordinates (a different
// situation from "row exists but fields are sparse", which stays ok).
export async function reverseGeocodeDetailed(latitude: number, longitude: number): Promise<ReverseGeocodeDetailedResult | null> {
  try {
    const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
    if (!place) return null;
    return {
      street: place.street || place.name || "",
      city: place.city || place.subregion || place.district || "",
      state: place.region || place.subregion || place.district || "",
      pincode: place.postalCode || "",
    };
  } catch {
    return null;
  }
}

// The device's own geocoder (Google Play services on Android) — reliable
// and needs no API key of its own, unlike Nominatim's reverse endpoint
// which this replaced.
export async function reverseGeocode(latitude: number, longitude: number): Promise<string | null> {
  try {
    const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
    if (!place) return null;
    const city = place.city || place.subregion || "";
    const candidates = [place.name, place.street, place.district, city].filter((part): part is string => Boolean(part));
    const seen = new Set<string>();
    const address = candidates.filter((part) => {
      const key = part.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).join(", ");
    return address || null;
  } catch {
    return null;
  }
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
};

// Photon reverse geocoding pairs with the Leaflet/OSM map picker. If the
// geocoder is unavailable, fall back to the device geocoder.
export async function reverseGeocodeDetailedOsm(latitude: number, longitude: number): Promise<OsmReverseResult | null> {
  try {
    const params = new URLSearchParams({ lat: String(latitude), lon: String(longitude), lang: "en" });
    const res = await fetch(`${PHOTON_URL}/reverse?${params.toString()}`, { headers: { Accept: "application/json" } });
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const place = data.features?.[0]?.properties;
      if (place) {
      const street = [place.housenumber, place.street].filter(Boolean).join(" ").trim();
      const suburb = place.suburb || place.district || place.village || "";
      const city = place.city || place.town || place.village || place.county || "";
      const state = place.state || "";
      const pincode = place.postcode || "";
      const country = place.country || "";
      const label = place.name || suburb || city || "Selected location";
      const parts = [street, suburb, city, state, pincode, country].filter(Boolean);
      const seen = new Set<string>();
      const address =
        parts
          .filter((part) => {
            const key = part.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          })
          .join(", ") ||
        `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      return { label, address, street, city, state, pincode, country, suburb };
      }
    }
  } catch {
    // Fall through to device geocoder.
  }

  const device = await reverseGeocodeDetailed(latitude, longitude);
  if (!device) return null;
  const address =
    [device.street, device.city, device.state, device.pincode].filter(Boolean).join(", ") ||
    `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  return {
    label: device.city || device.street || "Selected location",
    address,
    street: device.street,
    city: device.city,
    state: device.state,
    pincode: device.pincode,
    country: "",
    suburb: "",
  };
}
