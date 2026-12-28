import * as Location from "expo-location";
import { Platform } from "react-native";
import { reverseGeocodeDetailed } from "@/services/PlacesService";
import { formatReadableAddress } from "@/utils/locationAddress";

export type ResolvedLocation = {
  latitude: number;
  longitude: number;
  label: string;
  city: string;
  region: string;
  // Street-level detail from reverse geocoding (house/building + street,
  // or the nearest named place) — this is the "exact" location shown on
  // the home screen, distinct from city/region which are used as a
  // fallback when reverse geocoding can't resolve anything more precise.
  address: string;
  street?: string;
  pincode?: string;
  suburb?: string;
  village?: string;
  town?: string;
  district?: string;
  county?: string;
  country?: string;
};

// Why the current location could not be resolved. Each maps to a distinct
// user-facing fallback in the LocationStatusBar (permission prompt, open
// settings, retry) so the Welcome/Sign-In screens never hang silently.
export type LocationUnavailableReason =
  | "permission"
  | "permanently-denied"
  | "services-disabled"
  | "timeout"
  | "unavailable";

export type LocationResolution =
  | { state: "success"; location: ResolvedLocation }
  | { state: LocationUnavailableReason };

function resolvedAddress(place: Awaited<ReturnType<typeof reverseGeocodeDetailed>>): Omit<ResolvedLocation, "latitude" | "longitude"> {
  const city = place?.city || place?.town || place?.village || place?.suburb || place?.district || place?.county || "Current location";
  const region = place?.state || "";
  const label = place?.name || place?.street || place?.village || place?.town || place?.suburb || place?.city || place?.district || place?.county || city;
  const address = formatReadableAddress(
    [place?.name, place?.street, place?.village, place?.town, place?.suburb, place?.city, place?.district, place?.county, region, place?.pincode, place?.country],
    city !== "Current location" || region ? [city !== "Current location" ? city : "", region].filter(Boolean).join(", ") : "Address details unavailable",
  );
  return {
    label,
    city,
    region,
    address,
    street: place?.street || place?.name || "",
    pincode: place?.pincode || "",
    suburb: place?.suburb || "",
    village: place?.village || "",
    town: place?.town || "",
    district: place?.district || "",
    county: place?.county || "",
    country: place?.country || "",
  };
}

// Foreground-only location, safe for Expo Go. Background tracking (needed for
// live delivery-partner/rider location in production) requires a custom dev
// build and is intentionally NOT implemented here — see LocationService.md
// note below. Any future background variant should implement this same
// interface so screens never need to know which one is active.
export interface LocationServiceInterface {
  requestPermission(): Promise<boolean>;
  hasPermission(): Promise<boolean>;
  canAskAgain(): Promise<boolean>;
  getCurrentLocation(): Promise<ResolvedLocation | null>;
  // A single GPS fix with no reverse geocoding and no permission prompt —
  // the Location layer for "give me coordinates and a reason if you can't".
  // Callers (resolve, detect-and-fill) layer geocoding and permission
  // policy on top without ever repeating the raw-fix semantics.
  getCoordinates(): Promise<
    | { state: "success"; latitude: number; longitude: number }
    | { state: "services-disabled" | "timeout" | "unavailable" }
  >;
  // Never prompts on its own — callers gate permission prompts. Returns a
  // reason so the UI can distinguish denied / permanently-denied /
  // services-disabled / timeout instead of collapsing everything to null.
  resolve(): Promise<LocationResolution>;
}

class ForegroundLocationService implements LocationServiceInterface {
  // Balanced can take a long time on a cold GPS lock, especially indoors.
  // Cap it so the welcome screen can't spin forever and the UI always gets a
  // actionable answer.
  private static readonly FIX_TIMEOUT_MS = 20_000;

  async requestPermission(): Promise<boolean> {
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === "granted";
  }

  async hasPermission(): Promise<boolean> {
    const { status } = await Location.getForegroundPermissionsAsync();
    return status === "granted";
  }

  async canAskAgain(): Promise<boolean> {
    const { canAskAgain } = await Location.getForegroundPermissionsAsync();
    return canAskAgain;
  }

  private async withFixTimeout<T>(task: Promise<T>): Promise<T> {
    return Promise.race([
      task,
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("location-fix-timeout")), ForegroundLocationService.FIX_TIMEOUT_MS);
      }),
    ]);
  }

  private async getBrowserCoordinates(): Promise<
    | { state: "success"; latitude: number; longitude: number }
    | { state: "timeout" | "unavailable" }
  > {
    const geolocation = typeof navigator !== "undefined" ? navigator.geolocation : undefined;
    if (!geolocation) return { state: "unavailable" };

    return new Promise((resolve) => {
      let finished = false;
      const finish = (result: { state: "success"; latitude: number; longitude: number } | { state: "timeout" | "unavailable" }) => {
        if (finished) return;
        finished = true;
        resolve(result);
      };
      const timeout = setTimeout(() => finish({ state: "timeout" }), ForegroundLocationService.FIX_TIMEOUT_MS);

      geolocation.getCurrentPosition(
        (position) => {
          clearTimeout(timeout);
          const { latitude, longitude } = position.coords;
          if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            finish({ state: "unavailable" });
            return;
          }
          finish({ state: "success", latitude, longitude });
        },
        (error) => {
          clearTimeout(timeout);
          finish({ state: error.code === 3 ? "timeout" : "unavailable" });
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: ForegroundLocationService.FIX_TIMEOUT_MS },
      );
    });
  }

  async getCurrentLocation(): Promise<ResolvedLocation | null> {
    try {
      const granted = await this.requestPermission();
      if (!granted) return null;
      const fix = await this.getCoordinates();
      if (fix.state !== "success") return null;
      const place = await reverseGeocodeDetailed(fix.latitude, fix.longitude);
      const details = resolvedAddress(place);
      return {
        latitude: fix.latitude,
        longitude: fix.longitude,
        ...details,
      };
    } catch {
      return null;
    }
  }

  async getCoordinates(): Promise<
    | { state: "success"; latitude: number; longitude: number }
    | { state: "services-disabled" | "timeout" | "unavailable" }
  > {
    try {
      // Expo Location delegates to the browser on web, but its permission
      // state can remain denied even when the browser can request GPS access.
      // Use the browser API directly for the local web preview while keeping
      // the native high-accuracy implementation below for Android/iOS.
      if (Platform.OS === "web") return this.getBrowserCoordinates();

      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) return { state: "services-disabled" };

      let position: Location.LocationObject;
      try {
        // A balanced fix can be several city blocks off, which is too coarse
        // for delivery dispatch and can resolve to another postal area.
        position = await this.withFixTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
      } catch (e) {
        if (e instanceof Error && e.message === "location-fix-timeout") return { state: "timeout" };
        // getCurrentPositionAsync throws when the GPS provider drops
        // mid-fix (airplane mode, toggled-off location, no satellites
        // indoors) even though high-level "services" reported enabled.
        return { state: "services-disabled" };
      }

      const { latitude, longitude } = position.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return { state: "unavailable" };
      // Never silently save a coarse network-only fix as an exact delivery
      // address. The customer can retry or move the pin on the map instead.
      if (Number.isFinite(position.coords.accuracy) && Number(position.coords.accuracy) > 150) return { state: "unavailable" };
      return { state: "success", latitude, longitude };
    } catch {
      return { state: "unavailable" };
    }
  }

  async resolve(): Promise<LocationResolution> {
    try {
      const perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        // Callers decide whether to prompt (requestPermission) — resolve()
        // itself never shows a dialog, so the Welcome/Sign-In status UI can
        // render an explicit "Enable location" affordance instead.
        return perm.canAskAgain === false ? { state: "permanently-denied" } : { state: "permission" };
      }

      const fix = await this.getCoordinates();
      if (fix.state !== "success") return { state: fix.state };

      const place = await reverseGeocodeDetailed(fix.latitude, fix.longitude);
      const details = resolvedAddress(place);

      return {
        state: "success",
        location: {
          latitude: fix.latitude,
          longitude: fix.longitude,
          ...details,
        },
      };
    } catch {
      return { state: "unavailable" };
    }
  }
}

export const locationService: LocationServiceInterface = new ForegroundLocationService();

export type PermissionOutcome = "granted" | "denied" | "permanently-denied";

// Shared permission policy for explicit user actions (button taps such as
// "Use Current Location" or "Choose on Map"): an explicit intent may prompt,
// but a permanent OS-level denial cannot be re-prompted and maps to the
// "check Settings" outcome. Callers get back a reason they can surface, never
// a silent null. The welcome flow deliberately does NOT use this — it never
// re-prompts on its own.
export async function ensureForegroundPermission(service: LocationServiceInterface = locationService): Promise<PermissionOutcome> {
  // The browser owns web geolocation permissions and prompts from
  // getCurrentPosition. Do not block that prompt behind Expo's native-only
  // permission state.
  if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.geolocation) return "granted";
  if (await service.hasPermission()) return "granted";
  if (await service.requestPermission()) return "granted";
  return (await service.canAskAgain()) ? "denied" : "permanently-denied";
}
