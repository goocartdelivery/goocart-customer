import { useEffect, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Icon } from "@/components/Icon";
import { serviceStatusBadge } from "@/orders/StatusBadge";
import { useServiceHomeStore, useServiceTrips } from "@/store/useServiceHomeStore";
import { useAuthStore } from "@/store/useAuthStore";
import { colors, radius, spacing, typography } from "@/theme";
import { ServiceType } from "@/types";

export function RecentTripsSection({ service }: { service: ServiceType }) {
  const user = useAuthStore((s) => s.user);
  const trips = useServiceTrips(service);
  const state = useServiceHomeStore((s) => s.tripsState[service] ?? "idle");
  const loadTrips = useServiceHomeStore((s) => s.loadTrips);

  useEffect(() => {
    if (user) void loadTrips(service);
  }, [user, service, loadTrips]);

  const rows = useMemo(() => trips.slice(0, 3), [trips]);

  if (!user || state === "idle" || state === "error" || rows.length === 0) return null;

  return (
    <View style={styles.wrap}>
      {rows.map((t) => {
        const pickup = typeof t.details.pickup === "string" ? t.details.pickup : "Pickup location";
        const drop = typeof t.details.drop === "string" ? t.details.drop : "Drop location";
        const isParcel = service === "PARCEL";
        return (
          <Pressable
            key={t.id}
            onPress={() => router.push({ pathname: "/service-orders/[id]", params: { id: t.id } })}
            style={styles.row}
            accessibilityRole="button"
          >
            <View style={styles.rowTop}>
              <View style={[styles.iconTile, { backgroundColor: isParcel ? "#E4F1FB" : "#FEF9C3" }]}>
                <Icon name={isParcel ? "parcel" : "bike"} size={20} color={isParcel ? "#1E64A8" : "#A16207"} />
              </View>
              <View style={styles.info}>
                <Text style={styles.reference} numberOfLines={1}>{t.reference}</Text>
                <Text style={styles.date}>{new Date(t.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</Text>
              </View>
              <Text style={styles.total}>₹{t.total}</Text>
            </View>
            <View style={styles.routeRow}>
              <View style={styles.routeDots}><View style={[styles.dot, { backgroundColor: isParcel ? "#2B82D9" : "#CA8A04" }]} /><View style={styles.routeLine} /><View style={[styles.dot, styles.dropDot]} /></View>
              <View style={styles.routeStops}><Text style={styles.stop} numberOfLines={1}>{pickup}</Text><Text style={styles.stop} numberOfLines={1}>{drop}</Text></View>
            </View>
            <View style={styles.rowBottom}>{serviceStatusBadge(t.status)}<View style={styles.viewLink}><Text style={styles.viewText}>Track details</Text><Icon name="forward" size={12} color={colors.muted} /></View></View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md, paddingHorizontal: spacing.lg, width: "100%", maxWidth: 780, alignSelf: "center" },
  row: {
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  rowTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  iconTile: { width: 42, height: 42, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  dot: { width: 9, height: 9, borderRadius: 5 },
  dropDot: { backgroundColor: colors.text, borderRadius: 2 },
  info: { flex: 1, gap: 2 },
  reference: { ...typography.bodyStrong, fontSize: 13 },
  date: { ...typography.caption, color: colors.muted, fontSize: 11 },
  total: { ...typography.bodyStrong, fontSize: 14, color: colors.text },
  routeRow: { flexDirection: "row", gap: spacing.md, paddingLeft: spacing.sm, height: 42 },
  routeDots: { alignItems: "center", justifyContent: "space-between", paddingVertical: 3 },
  routeLine: { width: 1, flex: 1, backgroundColor: colors.border, marginVertical: 2 },
  routeStops: { flex: 1, justifyContent: "space-between", minWidth: 0 },
  stop: { ...typography.caption, fontSize: 11, color: colors.muted },
  rowBottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md },
  viewLink: { flexDirection: "row", alignItems: "center", gap: 2 },
  viewText: { ...typography.captionStrong, color: colors.muted, fontSize: 11 },
});
