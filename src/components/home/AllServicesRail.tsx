import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { useBackendServicesStore } from "@/store/useBackendServicesStore";
import { serviceConfig } from "@/constants/serviceHome";
import { mediaUrl } from "@/services/mediaUrl";
import { colors, radius, spacing, typography } from "@/theme";

const EMOJIS: Record<string, string> = {
  FOOD: "🍔",
  GROCERY: "🛒",
  VEGETABLES: "🥬",
  MART: "🛍️",
  MEDICINE: "💊",
  MEAT: "🥩",
  BIKE_TAXI: "🛵",
  PARCEL: "📦",
};

/** A compact, backend-driven service rail placed directly below promotions. */
export function AllServicesRail() {
  const services = useBackendServicesStore((s) => s.services);
  const setActive = useActiveServiceStore((s) => s.setActive);
  const visible = services;

  if (!visible.length) return null;

  return (
    <View style={styles.section}>
      <View style={styles.headingRow}>
        <Text style={styles.heading}>All services</Text>
        <Pressable onPress={() => router.push("/all-services" as never)} accessibilityRole="button">
          <Text style={styles.viewAll}>View all</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {visible.map((service) => {
          const config = serviceConfig(service.type);
          const job = config.kind === "job";
          return (
            <Pressable
              key={service.type}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              onPress={() => {
                setActive(service.type);
                if (job) router.push({ pathname: "/service/[type]", params: { type: service.type } });
                else router.push("/(tabs)/home");
              }}
              accessibilityRole="button"
              accessibilityLabel={`Open ${service.label}`}
            >
              <View style={[styles.iconWrap, { backgroundColor: config.theme.primaryMuted }]}>
                {service.imageUrl ? (
                  <Image source={{ uri: mediaUrl(service.imageUrl) }} style={styles.icon} contentFit="cover" />
                ) : (
                  <Text style={styles.emoji}>{EMOJIS[service.type] ?? "✨"}</Text>
                )}
              </View>
              <Text style={styles.label} numberOfLines={1}>{service.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.xs, marginTop: spacing.xs },
  headingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg },
  heading: { ...typography.h3, fontSize: 17 },
  viewAll: { color: colors.primary, fontSize: 13, fontWeight: "800" },
  row: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
  card: { width: 82, alignItems: "center", gap: 6 },
  pressed: { opacity: 0.72 },
  iconWrap: { width: 64, height: 64, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  icon: { width: "100%", height: "100%" },
  emoji: { fontSize: 30 },
  label: { ...typography.captionStrong, fontSize: 11, textAlign: "center" },
});
