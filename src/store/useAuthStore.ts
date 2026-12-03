import { create } from "zustand";
import { apiPost, apiPostWithToken, markAuthReady, setAuthToken, ApiError } from "@/services/apiClient";
import { useAddressStore } from "@/store/useAddressStore";
import { useCartStore } from "@/store/useCartStore";
import { useStoreCartStore } from "@/store/useStoreCartStore";
import { useFavoritesStore } from "@/store/useFavoritesStore";
import { useRatingStore } from "@/store/useRatingStore";
import { useOrderStore } from "@/store/useOrderStore";
import { setActiveUserId } from "@/services/userKey";
import { registerForPushNotifications, unregisterPushToken } from "@/services/PushService";
import { disconnectSocket } from "@/services/socket";
import { clearLegacyUser, clearToken, migrateLegacyToken, readLegacyUser, readToken, writeLegacyUser, writeToken } from "@/services/SessionStorage";
import { firebaseSignOut } from "@/services/firebaseAuth";
import {
  clearPendingMsg91Otp,
  confirmMsg91Otp,
  getPendingMsg91AccessToken,
  getPendingMsg91Phone,
  normalizeMsg91Phone,
  retryMsg91Otp,
  sendMsg91Otp,
  setPendingMsg91AccessToken,
} from "@/services/msg91Auth";
import { CustomerUser } from "@/types";

type OtpRequestResult = {
  delivered: boolean;
  message: string;
  invisibleVerified?: boolean;
};

type AuthState = {
  user: CustomerUser | null;
  token: string | null;
  hasHydrated: boolean;
  hydrate: () => Promise<void>;
  signUp: (input: { email: string; phone: string; username: string; password: string; name: string }) => Promise<void>;
  signIn: (identifier: string, password: string) => Promise<void>;
  requestOtp: (identifier: string, purpose: "LOGIN" | "SIGNUP") => Promise<OtpRequestResult>;
  verifyOtp: (identifier: string, purpose: "LOGIN" | "SIGNUP", code: string, name?: string) => Promise<void>;
  registerFirebaseUser: (name: string) => Promise<void>;
  registerMsg91User: (name: string) => Promise<void>;
  logout: () => Promise<void>;
};

type TokenResponse = { token: string; user: { id: string; email: string; username?: string | null; name: string; role: string; status: string; phone?: string | null } };

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  hasHydrated: false,

  hydrate: async () => {
    try {
      await migrateLegacyToken();
      const [token, user] = await Promise.all([readToken(), readLegacyUser<CustomerUser>()]);
      if (!token || !user) {
        set({ user: null, token: null, hasHydrated: true });
        return;
      }
      setAuthToken(token);
      setActiveUserId(user.id);
      set({ user, token, hasHydrated: true });
      void useAddressStore.getState().refresh();
      void hydrateUserData();
      // Cold start while signed in: never adopt leftover guest localStorage pins.
      void clearGuestLocationThenSync();
      void registerForPushNotifications();
    } catch {
      set({ user: null, token: null, hasHydrated: true });
    } finally {
      // Unblocks queued API calls whether or not a session was found.
      markAuthReady();
    }
  },

  signUp: async (input) => {
    const data = await apiPost<TokenResponse>("/api/v1/auth/token", { mode: "signup", ...input });
    await persist(data, set);
  },

  signIn: async (identifier, password) => {
    const data = await apiPost<TokenResponse>("/api/v1/auth/token", { mode: "login", identifier, password });
    await persist(data, set);
  },

  requestOtp: async (identifier) => {
    try {
      const phone = normalizeMsg91Phone(identifier);
      // Same number + existing reqId → MSG91 retry channel; otherwise fresh send.
      if (getPendingMsg91Phone() === phone) {
        try {
          await retryMsg91Otp();
          return { delivered: true, message: "Verification code resent via SMS" };
        } catch {
          // Fall through to a fresh send.
        }
      }
      const result = await sendMsg91Otp(identifier);
      return {
        delivered: result.delivered,
        message: result.message,
        invisibleVerified: Boolean(result.invisibleVerified),
      };
    } catch (e: any) {
      if (e instanceof ApiError) throw new Error(e.message);
      throw e;
    }
  },

  verifyOtp: async (_identifier, _purpose, code, name) => {
    let accessToken: string;
    let phone: string;
    try {
      // Invisible OTP may already have an access-token; confirmMsg91Otp handles that.
      const confirmed = await confirmMsg91Otp(code);
      accessToken = confirmed.accessToken;
      phone = confirmed.phone;
    } catch (e: any) {
      throw e instanceof Error ? e : new Error("That code is incorrect or has expired.");
    }

    let data: TokenResponse & { newUser?: boolean; phone?: string; accessToken?: string };
    try {
      data = await apiPostWithToken<TokenResponse & { newUser?: boolean; phone?: string; accessToken?: string }>(
        "/api/v1/auth/msg91",
        accessToken,
        {
          app: "customer",
          ...(name && name.trim().length >= 2 ? { name: name.trim() } : {}),
        },
      );
    } catch (err: any) {
      if (err instanceof ApiError) {
        throw new Error(err.message || "That code is incorrect or has expired.");
      }
      throw err;
    }

    if (data.newUser) {
      setPendingMsg91AccessToken(data.accessToken || accessToken);
      const err = new Error("NEW_USER") as Error & { phone?: string };
      err.phone = data.phone || phone;
      throw err;
    }

    clearPendingMsg91Otp();
    await persist(data as TokenResponse, set);
  },

  registerMsg91User: async (name) => {
    const accessToken = getPendingMsg91AccessToken();
    if (!accessToken) {
      throw new Error("Phone verification expired. Please request a new code.");
    }
    const data = await apiPostWithToken<TokenResponse>("/api/v1/auth/msg91/register", accessToken, { name });
    clearPendingMsg91Otp();
    await persist(data, set);
  },

  // Back-compat alias — phone signup now completes via MSG91.
  registerFirebaseUser: async (name) => {
    const accessToken = getPendingMsg91AccessToken();
    if (!accessToken) {
      throw new Error("Phone verification expired. Please request a new code.");
    }
    const data = await apiPostWithToken<TokenResponse>("/api/v1/auth/msg91/register", accessToken, { name });
    clearPendingMsg91Otp();
    await persist(data, set);
  },

  logout: async () => {
    try {
      await apiPost("/api/v1/auth/logout");
    } catch {
      // Non-fatal: local sign out proceeds even if network or server fails
    }
    clearPendingMsg91Otp();
    await firebaseSignOut();
    await unregisterPushToken();
    disconnectSocket();
    setAuthToken(null);
    await Promise.all([clearToken(), clearLegacyUser()]);
    // Clear every piece of user-scoped local state BEFORE switching the active
    // user so no trace of User A survives into User B's session (or an
    // unauthenticated one). Addresses are server-backed and cleared separately.
    useCartStore.getState().clear();
    useStoreCartStore.getState().clear();
    useFavoritesStore.getState().clear();
    useRatingStore.getState().clear();
    useOrderStore.getState().clear();
    setActiveUserId(null);
    set({ user: null, token: null });
    // Wipe server-backed address cache + location pins from disk so the next
    // guest/session never inherits the previous account's places.
    await useAddressStore.getState().reset();
    const { useLocationStore } = await import("@/store/useLocationStore");
    await useLocationStore.getState().clearGuestLocation();
  },
}));

async function persist(data: TokenResponse, set: (partial: Partial<AuthState>) => void) {
  const user: CustomerUser = {
    id: data.user.id,
    name: data.user.name,
    email: data.user.email,
    username: data.user.username ?? null,
    role: data.user.role,
    phone: data.user.phone ?? "",
    isDemo: false,
  };
  setAuthToken(data.token);
  setActiveUserId(data.user.id);
  await writeToken(data.token);
  await writeLegacyUser(user);
  set({ user, token: data.token });
  // Drop guest location from disk/memory, then load this account's server pins.
  void useAddressStore.getState().refresh();
  void hydrateUserData();
  void clearGuestLocationThenSync();
  void registerForPushNotifications();
}

/** Dynamic import avoids a cycle: location store reads auth token. */
async function clearGuestLocationThenSync(): Promise<void> {
  try {
    const { useLocationStore } = await import("@/store/useLocationStore");
    await useLocationStore.getState().clearGuestLocation();
    await useLocationStore.getState().syncWithServer();
  } catch {
    // Location sync is best-effort; home can still prompt for a place.
  }
}

async function syncLocationsFromServer(): Promise<void> {
  try {
    const { useLocationStore } = await import("@/store/useLocationStore");
    await useLocationStore.getState().syncWithServer();
  } catch {
    // Location sync is best-effort; home can still use cached pins.
  }
}

// Reloads the per-user local data (food cart, store cart, favorites, ratings)
// for whichever user is now active. Called after login/signup and after a cold
// start, so the UI never shows another account's cached data.
async function hydrateUserData(): Promise<void> {
  await Promise.all([
    useCartStore.getState().hydrate(),
    useStoreCartStore.getState().hydrate(),
    useFavoritesStore.getState().hydrate(),
    useRatingStore.getState().hydrate(),
  ]);
}
