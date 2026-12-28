import { apiGet, apiPatch, apiPost } from "@/services/apiClient";

export type CustomerNotification = { id: string; title: string; body: string; data?: Record<string, unknown> | null; channel?: string; read: boolean; at: string };

export async function listNotifications(limit = 50) { return apiGet<{ notifications: CustomerNotification[] }>("/api/v1/notifications", { limit }); }
export async function markNotificationRead(id: string) { return apiPost<null>(`/api/v1/notifications/${encodeURIComponent(id)}/read`, {}); }
export async function markAllNotificationsRead() { return apiPost<null>("/api/v1/notifications/read-all", {}); }
export async function archiveNotification(id: string) { return apiPost<null>(`/api/v1/notifications/${encodeURIComponent(id)}/archive`, {}); }
export async function getNotificationPreferences() { return apiGet<{ promotionsEnabled: boolean }>("/api/v1/notifications/preferences"); }
export async function setNotificationPreferences(promotionsEnabled: boolean) { return apiPatch<{ promotionsEnabled: boolean }>("/api/v1/notifications/preferences", { promotionsEnabled }); }
