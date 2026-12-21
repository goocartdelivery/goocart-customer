import { Alert, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import { router, type Href } from "expo-router";
import { apiPost } from "@/services/apiClient";

const LAST_TOKEN_KEY = "goocart.customer.push.token.v1";
const APP_TYPE = "customer";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** Registers the signed-in customer's device token with the backend so it
 * can send order and offer alerts through Expo push notifications. */
export async function registerForPushNotifications(): Promise<void> {
  try {
    if (!Device.isDevice) return; // simulators/emulators cannot receive push

    const projectId = (Constants.expoConfig?.extra as any)?.eas?.projectId;
    if (!projectId) {
      console.log("[push] Skipping registration — no EAS projectId configured. Run `eas init` to enable push notifications.");
      return;
    }

    const { status: existing } = await Notifications.getPermissionsAsync();
    let status = existing;
    if (status !== "granted") {
      const result = await Notifications.requestPermissionsAsync();
      status = result.status;
    }
    if (status !== "granted") return;

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", { name: "default", importance: Notifications.AndroidImportance.DEFAULT });
      await Notifications.setNotificationChannelAsync("promotions", {
        name: "Promotions",
        description: "Discounts, new offers, and campaign updates from GooCart.",
        importance: Notifications.AndroidImportance.DEFAULT,
        sound: "default",
        vibrationPattern: [0, 250, 200, 250],
        lightColor: "#FF6B35",
      });
    }

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await apiPost("/api/v1/notifications/register-device", { token, platform: Platform.OS, appType: APP_TYPE });
    await AsyncStorage.setItem(LAST_TOKEN_KEY, token);
  } catch (e) {
    console.log("[push] Registration failed (non-fatal):", e instanceof Error ? e.message : e);
  }
}

/** Called on logout so a signed-out device stops receiving this account's pushes. */
export async function unregisterPushToken(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(LAST_TOKEN_KEY);
    if (token) await apiPost("/api/v1/notifications/unregister-device", { token });
    await AsyncStorage.removeItem(LAST_TOKEN_KEY);
  } catch (e) {
    console.log("[push] Unregister failed (non-fatal):", e instanceof Error ? e.message : e);
  }
}

type NotificationData = {
  type?: string;
  orderId?: string;
  status?: string;
  bannerId?: string;
  campaignId?: string;
  offerTitle?: string;
  offerDescription?: string;
  offerCode?: string;
  deepLink?: string;
  notificationTitle?: string;
  notificationBody?: string;
};

function openCampaignLink(value: string, onOpenFailure: () => void): boolean {
  const candidate = value.trim();
  if (!candidate) return false;

  // Expo Router paths stay inside the app. Reject protocol-relative URLs so
  // a campaign cannot turn a path into an unexpected external navigation.
  if (candidate.startsWith("/") && !candidate.startsWith("//")) {
    router.push(candidate as Href);
    return true;
  }

  try {
    const url = new URL(candidate);
    if (url.protocol === "goocartcustomer:") {
      const route = [url.hostname, url.pathname.replace(/^\/+/, "")].filter(Boolean).join("/");
      if (!route) return false;
      router.push(`/${route}${url.search}` as Href);
      return true;
    }
    if (url.protocol === "https:" || url.protocol === "http:") {
      if (["goocartindia.com", "www.goocartindia.com", "api.goocartindia.com"].includes(url.hostname.toLowerCase())) {
        router.push(`${url.pathname}${url.search}${url.hash}` as Href);
        return true;
      }
      void Linking.openURL(url.toString()).catch(onOpenFailure);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function showCampaignDetails(data: NotificationData): void {
  const title = data.offerTitle || data.notificationTitle || "A new GooCart offer is available";
  const lines = [
    data.offerDescription,
    data.notificationBody,
    data.offerCode ? `Offer code: ${data.offerCode}` : "",
  ].map((line) => line?.trim()).filter((line): line is string => Boolean(line));
  Alert.alert(title, lines.join("\n\n") || "Open GooCart to view this offer.");
}

function routeForNotification(data: NotificationData): void {
  if (data.type === "PROMOTIONAL_CAMPAIGN") {
    if (data.deepLink && openCampaignLink(data.deepLink, () => showCampaignDetails(data))) return;
    showCampaignDetails(data);
    return;
  }
  if (data.type === "OFFER_AVAILABLE" || data.type === "PROMOTION") {
    if (data.bannerId) {
      router.push({ pathname: "/banner/[id]", params: { id: data.bannerId } });
    } else {
      router.push("/(tabs)/home");
    }
    return;
  }
  if (!data.orderId) return;
  if (data.type === "ORDER_LOCATION_UPDATE") {
    router.push({ pathname: "/orders/[id]/tracking", params: { id: data.orderId } });
    return;
  }
  if (data.type === "SERVICE_LOCATION_UPDATE") {
    router.push({ pathname: "/service-orders/[id]", params: { id: data.orderId } });
    return;
  }
  if (data.type === "ORDER_STATUS" && data.status === "DELIVERED") {
    router.push({ pathname: "/rating/[orderId]", params: { orderId: data.orderId } });
    return;
  }
  router.push("/(tabs)/activity");
}

/**
 * Wires up tap handling for background/killed-app notifications (the
 * foreground display itself is handled by setNotificationHandler above).
 * Call once from the root layout. Safe to call multiple times — Expo
 * de-dupes identical subscriptions per listener instance created here.
 */
export function initNotificationDeepLinking(): () => void {
  // expo-notifications' response APIs are native-only; calling them on web
  // throws synchronously and crashes the whole app root.
  if (Platform.OS === "web") return () => {};

  const handleResponse = (response: Notifications.NotificationResponse) => {
    const content = response.notification.request.content;
    routeForNotification({
      ...((content.data ?? {}) as NotificationData),
      notificationTitle: content.title ?? undefined,
      notificationBody: content.body ?? undefined,
    });
  };

  // App was launched by tapping a notification while fully closed.
  void Notifications.getLastNotificationResponseAsync().then((response) => {
    if (response) handleResponse(response);
  });

  // App was backgrounded (not killed) when the notification was tapped.
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    handleResponse(response);
  });

  return () => subscription.remove();
}
