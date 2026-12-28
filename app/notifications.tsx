import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ScreenHeader";
import { colors, radius, spacing, typography } from "@/theme";
import { useAuthStore } from "@/store/useAuthStore";
import { registerForPushNotifications } from "@/services/PushService";
import { archiveNotification, getNotificationPreferences, listNotifications, markAllNotificationsRead, markNotificationRead, setNotificationPreferences, type CustomerNotification } from "@/services/NotificationService";

export default function NotificationsScreen() {
  const user = useAuthStore((state) => state.user);
  const [rows, setRows] = useState<CustomerNotification[]>([]);
  const [promotionsEnabled, setPromotionsEnabled] = useState(true);
  const [permission, setPermission] = useState<Notifications.PermissionStatus | "unknown">("unknown");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async (refresh = false) => {
    if (!user) return;
    if (refresh) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const [notifications, preferences, permissions] = await Promise.all([listNotifications(), getNotificationPreferences(), Notifications.getPermissionsAsync()]);
      setRows(notifications.notifications ?? []);
      setPromotionsEnabled(preferences.promotionsEnabled !== false);
      setPermission(permissions.status);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load notifications."); }
    finally { setLoading(false); setRefreshing(false); }
  }, [user]);
  useEffect(() => { void load(); }, [load]);
  const togglePromotions = async (value: boolean) => {
    setPromotionsEnabled(value);
    try { await setNotificationPreferences(value); if (value) await registerForPushNotifications(); }
    catch (e) { setPromotionsEnabled(!value); Alert.alert("Could not update notifications", e instanceof Error ? e.message : "Please try again."); }
  };
  const requestPermission = async () => {
    const result = await Notifications.requestPermissionsAsync();
    setPermission(result.status);
    if (result.status === "granted") await registerForPushNotifications();
  };
  if (!user) return <SafeAreaView style={styles.safe}><ScreenHeader title="Notifications" /><View style={styles.empty}><Text style={styles.title}>Sign in to view notifications</Text><Pressable onPress={() => router.push({ pathname: "/login", params: { returnTo: "/notifications" } })} style={styles.primary}><Text style={styles.primaryText}>Sign in</Text></Pressable></View></SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={["top"]}><ScreenHeader title="Notifications" subtitle="Orders, offers and account updates" /><ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.primary} />}>
    <View style={styles.settings}><View style={{ flex: 1 }}><Text style={styles.bodyStrong}>Promotional notifications</Text><Text style={styles.caption}>Receive offers and campaign updates from GooCart.</Text></View><Switch value={promotionsEnabled} onValueChange={(value) => void togglePromotions(value)} trackColor={{ false: colors.border, true: colors.primaryMuted }} thumbColor={promotionsEnabled ? colors.primary : colors.muted} /></View>
    {permission !== "granted" ? <View style={styles.notice}><Text style={styles.bodyStrong}>Allow device notifications</Text><Text style={styles.caption}>Enable notifications to receive order updates and campaigns.</Text><Pressable onPress={() => void requestPermission()}><Text style={styles.link}>Enable notifications</Text></Pressable></View> : null}
    <View style={styles.headerRow}><Text style={styles.sectionTitle}>Inbox</Text>{rows.some((row) => !row.read) ? <Pressable onPress={() => void markAllNotificationsRead().then(() => setRows((current) => current.map((row) => ({ ...row, read: true }))))}><Text style={styles.link}>Mark all read</Text></Pressable> : null}</View>
    {loading ? <View style={styles.loading}><ActivityIndicator color={colors.primary} /></View> : null}
    {error ? <View style={styles.notice}><Text style={styles.error}>{error}</Text><Pressable onPress={() => void load()}><Text style={styles.link}>Try again</Text></Pressable></View> : null}
    {!loading && !error && rows.length === 0 ? <View style={styles.emptyCard}><Text style={styles.title}>You’re all caught up</Text><Text style={styles.caption}>New order and offer updates will appear here.</Text></View> : null}
    {rows.map((row) => <Pressable key={row.id} onPress={() => { if (!row.read) void markNotificationRead(row.id).then(() => setRows((current) => current.map((item) => item.id === row.id ? { ...item, read: true } : item))); }} style={[styles.item, !row.read && styles.unread]}><View style={styles.dot}>{!row.read ? <View style={styles.dotInner} /> : null}</View><View style={{ flex: 1, gap: 3 }}><Text style={styles.bodyStrong}>{row.title}</Text><Text style={styles.body}>{row.body}</Text><Text style={styles.caption}>{row.at ? new Date(row.at).toLocaleString("en-IN") : ""}</Text></View><Pressable hitSlop={8} onPress={() => void archiveNotification(row.id).then(() => setRows((current) => current.filter((item) => item.id !== row.id)))}><Text style={styles.archive}>×</Text></Pressable></Pressable>)}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }, settings: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg }, notice: { padding: spacing.lg, gap: spacing.xs, backgroundColor: colors.warningMuted, borderRadius: radius.lg }, headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.sm }, sectionTitle: { ...typography.h2, color: colors.text }, item: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, padding: spacing.lg, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border }, unread: { borderColor: colors.primaryMuted, backgroundColor: "#FFF9F5" }, dot: { width: 12, height: 12, borderRadius: 6, marginTop: 4, backgroundColor: colors.border, alignItems: "center", justifyContent: "center" }, dotInner: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary }, bodyStrong: { ...typography.bodyStrong, color: colors.text }, body: { ...typography.body, color: colors.muted }, caption: { ...typography.caption, color: colors.muted }, link: { ...typography.captionStrong, color: colors.primary }, archive: { color: colors.muted, fontSize: 24, lineHeight: 20 }, error: { ...typography.body, color: colors.error }, loading: { minHeight: 120, alignItems: "center", justifyContent: "center" }, empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, padding: spacing.xl }, emptyCard: { padding: spacing.xl, alignItems: "center", backgroundColor: colors.surface, borderRadius: radius.lg, gap: spacing.xs }, title: { ...typography.h2, color: colors.text, textAlign: "center" }, primary: { backgroundColor: colors.primary, borderRadius: radius.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.md }, primaryText: { ...typography.button, color: colors.white } });
