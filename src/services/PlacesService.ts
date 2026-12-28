import * as Location from "expo-location";
import { SERVICE_AREA_CENTER, SERVICE_AREA_RADIUS_KM, isInsideServiceArea } from "@/constants/serviceArea";
import { formatReadableAddress } from "@/utils/locationAddress";

// Photon is an OpenStreetMap geocoder. Search uses a configured endpoint in
// production; reverse lookup can fall back to the public instance when the
// device geocoder cannot identify a street.
export type PlaceSuggestion = { label: string; placeId?: string; latitude?: number; longitude?: number };

// Use a configured Photon server when provided; otherwise use the public
// instance for moderate, user-triggered lookups in development and release.
const PHOTON_URL = process.env.EXPO_PUBLIC_PHOTON_URL?.trim().replace(/\/$/, "") || "https://photon.komoot.io";
const PHOTON_REVERSE_URL = PHOTON_URL;
// Nominatim is used as a street-level fallback. Photon often resolves a pin
// to the town but omits the actual road, which leaves the picker showing only
// a generic "Pinned location" label. No key is required for this read-only
// reverse lookup.
const NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse";
const DEVICE_GEOCODE_TIMEOUT_MS = 5_000;

function validIndianPincode(value: string | null | undefined): string {
  const candidate = String(value ?? "").trim();
  return /^\d{6}$/.test(candidate) ? candidate : "";
}

function agreedIndianPincode(first: string | null | undefined, second: string | null | undefined): string {
  const primary = validIndianPincode(first);
  const secondary = validIndianPincode(second);
  // A disagreement usually means the coordinates fall near a mapped postal
  // boundary. Leave the field empty for customer confirmation instead of
  // silently saving a neighboring PIN code.
  if (primary && secondary && primary !== secondary) return "";
  return primary || secondary;
}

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

async function reverseWithDevice(latitude: number, longitude: number): Promise<ReverseGeocodeDetailedResult | null> {
  try {
    const [place] = await reverseGeocodeDeviceWithTimeout(latitude, longitude);
    if (!place) return null;
    return {
      street: place.street || place.name || "",
      name: place.name || "",
      city: place.city || "",
      state: place.region || "",
      pincode: validIndianPincode(place.postalCode),
      district: place.district || "",
      county: place.subregion || "",
      country: place.country || "",
    };
  } catch {
    return null;
  }
}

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
    const pincode = validIndianPincode(place.postcode);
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

/** Resolve the road/house number that Photon or the device geocoder may omit. */
async function reverseWithNominatim(latitude: number, longitude: number): Promise<ReverseGeocodeDetailedResult | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const params = new URLSearchParams({
      format: "jsonv2",
      lat: String(latitude),
      lon: String(longitude),
      zoom: "18",
      addressdetails: "1",
      "accept-language": "en",
    });
    const response = await fetch(`${NOMINATIM_REVERSE_URL}?${params.toString()}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      display_name?: string;
      address?: Record<string, string | undefined>;
    };
    const address = data.address ?? {};
    const street = [address.house_number, address.road].filter(Boolean).join(" ").trim();
    const city = address.city || address.town || address.village || address.municipality || address.suburb || "";
    const name = address.amenity || address.shop || address.building || address.house_name || "";
    const state = address.state || address.state_district || "";
    const pincode = validIndianPincode(address.postcode);
    const country = address.country || "";
    if (!street && !city && !state && !pincode && !name) return null;
    return {
      street,
      name,
      city,
      state,
      pincode,
      suburb: address.suburb || address.neighbourhood || "",
      village: address.village || "",
      town: address.town || "",
      district: address.county || address.state_district || "",
      county: address.county || "",
      country,
    };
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
  // Ask both geocoders at once. The native result is useful on its own, while
  // Photon fills rural locality and postal-code fields that Android often omits.
  const [deviceResult, photonResult] = await Promise.all([
    reverseWithDevice(latitude, longitude),
    reverseWithPhoton(latitude, longitude),
  ]);
  if (!photonResult) return deviceResult;
  if (!deviceResult) return photonResult;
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
    pincode: agreedIndianPincode(deviceResult?.pincode, photonResult.pincode),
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

// Photon and the native device geocoder work together for map picks. Photon
// provides rural locality data; the native provider is a direct fallback.
export async function reverseGeocodeDetailedOsm(latitude: number, longitude: number): Promise<OsmReverseResult | null> {
  // Run the independent providers together. The old fallback called
  // reverseGeocodeDetailed(), which queried Photon a second time; its timeout
  // then expired before a valid native geocoder result could be returned.
  const [photon, device, nominatim] = await Promise.all([
    reverseWithPhoton(latitude, longitude),
    reverseWithDevice(latitude, longitude),
    // Run the street-level fallback in parallel so it cannot add another
    // network timeout to the picker.
    reverseWithNominatim(latitude, longitude),
  ]);
  // Nominatim is deliberately queried as a third provider for map picks: it
  // returns road and house-number data at zoom 18, even when Photon only
  // returns Jangareddygudem. The provider is best-effort and never blocks a
  // valid device/Photon result if it is unavailable.
  if (!photon && !device && !nominatim) return null;

  const place: ReverseGeocodeDetailedResult = {
    ...(photon || device || nominatim)!,
    // Prefer the street-level OSM result, then the native result, then Photon.
    street: nominatim?.street || device?.street || photon?.street || "",
    name: device?.name || nominatim?.name || photon?.name || "",
    village: nominatim?.village || photon?.village || device?.village || "",
    town: nominatim?.town || photon?.town || device?.town || "",
    city: nominatim?.city || photon?.city || device?.city || "",
    suburb: nominatim?.suburb || photon?.suburb || device?.suburb || "",
    district: nominatim?.district || photon?.district || device?.district || "",
    county: nominatim?.county || photon?.county || device?.county || "",
    state: nominatim?.state || photon?.state || device?.state || "",
    pincode: agreedIndianPincode(device?.pincode, nominatim?.pincode || photon?.pincode),
    country: nominatim?.country || photon?.country || device?.country || "",
  };
  const label = place.name || place.street || place.village || place.town || place.suburb || place.city || place.district || place.county || place.state || "Selected location";
  const address = formatReadableAddress([
    place.name, place.street, place.village, place.town, place.suburb, place.city,
    place.district, place.county, place.state, place.pincode, place.country,
  ]);
  if (!address) return null;
  return {
    label,
    address,
    street: place.street || "",
    city: place.city || place.town || place.village || place.suburb || "",
    state: place.state || "",
    pincode: place.pincode || "",
    country: place.country || "",
    suburb: place.suburb || "",
    village: place.village || "",
    town: place.town || "",
    district: place.district || "",
    county: place.county || "",
  };
}
