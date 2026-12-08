import * as Location from "expo-location";
import { apiGet } from "@/services/apiClient";

// Search suggestions for the pickup/drop map picker. Primary path is
// Google Places Autocomplete via our own server (server/src/lib/googlePlaces.ts)
// — the same provider Rapido/Ola use — which needs no client API key since
// it's called server-side. Falls back to free Nominatim (OpenStreetMap) if
// the server doesn't have GOOGLE_PLACES_API_KEY configured yet, or the
// request fails, so search never goes fully dead.
//
// Google results carry a placeId (coordinates need a separate Place
// Details call — see resolvePlace); Nominatim results already carry
// coordinates directly.
export type PlaceSuggestion = { label: string; placeId?: string; latitude?: number; longitude?: number };

const NOMINATIM_URL = "https://nominatim.openstreetmap.org";
const USER_AGENT = "Goocart-Customer/1.0 (pickup/drop location picker)";

async function searchNominatim(query: string, near?: { latitude: number; longitude: number }): Promise<PlaceSuggestion[]> {
  try {
    const params = new URLSearchParams({ format: "json", limit: "6", q: query, countrycodes: "in" });
    // India bounding box: south-west (68.0, 6.5) to north-east (97.5, 37.1)
    params.set("viewbox", "68.0,6.5,97.5,37.1");
    if (near) {
      // ~20 km service radius around Jangareddygudem Bus Stand (1° lat ≈ 111 km).
      const delta = 0.22;
      params.set("viewbox", `${near.longitude - delta},${near.latitude + delta},${near.longitude + delta},${near.latitude - delta}`);
      params.set("bounded", "1");
    }
    const res = await fetch(`${NOMINATIM_URL}/search?${params.toString()}`, { headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ display_name?: string; lat?: string; lon?: string }>;
    return rows
      .filter((row) => row.display_name && row.lat && row.lon)
      .map((row) => ({ label: row.display_name!, latitude: Number(row.lat), longitude: Number(row.lon) }))
      .filter((row) => Number.isFinite(row.latitude) && Number.isFinite(row.longitude));
  } catch {
    return [];
  }
}

export async function searchPlaces(query: string, near?: { latitude: number; longitude: number }): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  try {
    const data = await apiGet<{ results: { placeId: string; label: string }[] }>("/api/v1/customer/places/autocomplete", {
      input: trimmed,
      lat: near?.latitude,
      lng: near?.longitude,
    });
    if (data.results.length > 0) return data.results.map((r) => ({ label: r.label, placeId: r.placeId }));
  } catch {
    // Fall through to Nominatim below.
  }
  return searchNominatim(trimmed, near);
}

/** OSM Nominatim search — always returns lat/lng (best fit for the Leaflet map). */
export async function searchPlacesOsm(query: string, near?: { latitude: number; longitude: number }): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];
  return searchNominatim(trimmed, near);
}

// Resolves a suggestion to exact coordinates — a second call for Google
// results (Autocomplete never returns coordinates, only Place Details
// does); Nominatim results already have them. Falls back to Nominatim by
// label when Place Details is unavailable so the map can still fly there.
export async function resolvePlace(suggestion: PlaceSuggestion): Promise<{ latitude: number; longitude: number; address: string } | null> {
  if (suggestion.latitude != null && suggestion.longitude != null) {
    return { latitude: suggestion.latitude, longitude: suggestion.longitude, address: suggestion.label };
  }
  if (suggestion.placeId) {
    try {
      const details = await apiGet<{ latitude: number; longitude: number; address: string }>("/api/v1/customer/places/details", {
        placeId: suggestion.placeId,
      });
      if (Number.isFinite(details.latitude) && Number.isFinite(details.longitude)) {
        return details;
      }
    } catch {
      // Fall through to Nominatim by label.
    }
  }
  const rows = await searchNominatim(suggestion.label);
  const hit = rows[0];
  if (hit?.latitude != null && hit?.longitude != null) {
    return { latitude: hit.latitude, longitude: hit.longitude, address: hit.label || suggestion.label };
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

// OpenStreetMap Nominatim reverse geocode — pairs with the Leaflet/OSM map
// picker and returns every structured field we can store (lat/lng stay with
// the caller). Falls back to the device geocoder when Nominatim is offline.
export async function reverseGeocodeDetailedOsm(latitude: number, longitude: number): Promise<OsmReverseResult | null> {
  try {
    const params = new URLSearchParams({
      format: "jsonv2",
      lat: String(latitude),
      lon: String(longitude),
      addressdetails: "1",
      zoom: "18",
    });
    const res = await fetch(`${NOMINATIM_URL}/reverse?${params.toString()}`, {
      headers: { "User-Agent": USER_AGENT },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        display_name?: string;
        name?: string;
        address?: Record<string, string>;
      };
      const a = data.address ?? {};
      const street = [a.house_number, a.road || a.pedestrian || a.path].filter(Boolean).join(" ").trim();
      const suburb = a.suburb || a.neighbourhood || a.village || a.hamlet || "";
      const city = a.city || a.town || a.municipality || a.county || a.state_district || "";
      const state = a.state || a.region || "";
      const pincode = a.postcode || "";
      const country = a.country || "";
      const label = data.name || suburb || city || "Selected location";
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
        data.display_name ||
        `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      return { label, address, street, city, state, pincode, country, suburb };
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
