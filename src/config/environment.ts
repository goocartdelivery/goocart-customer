import Constants from "expo-constants";
import { Platform } from "react-native";

// Where the app finds the Goocart backend.
//
// Resolution order:
//   1. EXPO_PUBLIC_API_URL — baked in at build time. REQUIRED for a real APK,
//      because a standalone build has no Metro server to infer a host from.
//   2. In Expo Go / dev, derive the host from the Metro bundler URL the device
//      already connected to (your machine's LAN IP). "localhost" would resolve
//      to the phone itself, so it is never a useful default on a device.
//
// If neither works we surface `apiConfigError` and let the UI show a clear
// message. Throwing here would crash the app before it can render anything.

const PRODUCTION_API_URL = "https://api.yetrixtechnologies.com";
const DEV_BACKEND_PORT = 3001;

function resolveProductionUrl(explicit?: string): { url: string; error: string | null } {
  const candidate = (explicit || PRODUCTION_API_URL).replace(/\/$/, "");

  try {
    const parsed = new URL(candidate);
    // Prefer HTTPS in production. Allow explicit http:// (e.g. temporary EC2 IP)
    // when EXPO_PUBLIC_API_URL is set at build time — Android also needs
    // usesCleartextTraffic for that case.
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("unsupported protocol");
    }
    if (!explicit && parsed.protocol !== "https:") {
      throw new Error("default production URL must be HTTPS");
    }
  } catch {
    return {
      url: "",
      error:
        "Set EXPO_PUBLIC_API_URL to a valid http(s) backend URL and rebuild.",
    };
  }

  return { url: candidate, error: null };
}

function inferDevHost(): string | null {
  const constants = Constants as unknown as {
    expoConfig?: { hostUri?: string };
    manifest?: { debuggerHost?: string };
    manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } };
  };
  const hostUri =
    constants.expoConfig?.hostUri ??
    constants.manifest?.debuggerHost ??
    constants.manifest2?.extra?.expoGo?.debuggerHost ??
    null;
  if (typeof hostUri !== "string") return null;
  const host = hostUri.split(":")[0];
  if (!host) return null;
  return host;
}

function resolve(): { url: string; error: string | null } {
  let explicit = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!__DEV__) return resolveProductionUrl(explicit);

  if (explicit) {
    let url = explicit.replace(/\/$/, "");
    // On a phone/emulator, "localhost" is the device — not your Mac. Prefer the
    // Metro host (LAN IP) so API calls reach the machine running the backend.
    if (Platform.OS !== "web" && /:\/\/(localhost|127\.0\.0\.1)(?::|\/|$)/.test(url)) {
      const host = inferDevHost();
      if (host && host !== "localhost" && host !== "127.0.0.1") {
        url = url.replace(/:\/\/(localhost|127\.0\.0\.1)/, `://${host}`);
      } else if (Platform.OS === "android") {
        // Android emulator loopback to the host machine.
        url = url.replace(/:\/\/(localhost|127\.0\.0\.1)/, "://10.0.2.2");
      }
    }
    if (Platform.OS === "web" && url.includes("10.0.2.2")) {
      const hostname = typeof window !== "undefined" && window.location?.hostname ? window.location.hostname : "localhost";
      url = url.replace("10.0.2.2", hostname);
    }
    return { url, error: null };
  }

  if (Platform.OS === "web") {
    const hostname = typeof window !== "undefined" && window.location?.hostname ? window.location.hostname : "localhost";
    return { url: `http://${hostname}:${DEV_BACKEND_PORT}`, error: null };
  }

  const host = inferDevHost();
  if (host) return { url: `http://${host}:${DEV_BACKEND_PORT}`, error: null };

  return {
    url: "",
    error:
      "Development backend not found. Set EXPO_PUBLIC_API_URL in customer/.env and restart Expo.",
  };
}

const resolved = resolve();

export const API_URL = resolved.url;
export const apiConfigError = resolved.error;
export const API_TIMEOUT_MS = 12000;

// Whether React Native Maps can actually render on this device/build.
// Android maps and PROVIDER_GOOGLE always need a real, restricted Google Maps
// SDK key baked into the manifest at build time (see app.config.js) — with a
// missing or placeholder key the native map renders blank. iOS uses the
// default Apple Maps provider and needs no key, and Expo Go ships its own
// key, so both always work. Screens gate on this before rendering a map so a
// build that can't draw one shows an actionable message instead of a dead
// gray rectangle.
export function mapsSupportedInThisBuild(): boolean {
  if (Platform.OS !== "android") return true;
  if (Constants.executionEnvironment === Constants.ExecutionEnvironment.StoreClient) return true;
  const googleMaps = (
    Constants.expoConfig?.android as
      | { config?: { googleMaps?: { apiKey?: string } } }
      | undefined
  )?.config?.googleMaps;
  const key = googleMaps?.apiKey;
  return Boolean(key && !/^REPLACE_WITH|^(YOUR_|TODO|PLACEHOLDER)/i.test(key));
}
