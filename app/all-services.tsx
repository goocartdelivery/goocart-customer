import { useEffect } from "react";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { GooCartLoader } from "@/components/GooCartLoader";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { useBackendServicesStore } from "@/store/useBackendServicesStore";
import { serviceConfig } from "@/constants/serviceHome";
import { mediaUrl } from "@/services/mediaUrl";
import { colors, radius, spacing, typography } from "@/theme";

export default function AllServicesScreen() {
  const services = useBackendServicesStore((s) => s.services);
  const state = useBackendServicesStore((s) => s.state);
  const loadServices = useBackendServicesStore((s) => s.loadServices);
  const setActive = useActiveServiceStore((s) => s.setActive);

  useEffect(() => { void loadServices(); }, [loadServices]);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back} accessibilityLabel="Go back">
          <Icon name="back" size={21} color={colors.text} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>All services</Text>
          <Text style={styles.subtitle}>Everything Goocart delivers, in one place</Text>
        </View>
      </View>
      {state === "loading" && services.length === 0 ? (
        <View style={styles.loader}><GooCartLoader label="Loading services…" /></View>
      ) : (
        <ScrollView contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
          {services.map((service) => {
            const config = serviceConfig(service.type);
            const job = config.kind === "job";
            return (
              <Pressable
                key={service.type}
                style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                onPress={() => {
                  setActive(service.type);
                  if (job) router.push({ pathname: "/service/[type]", params: { type: service.type } });
                  else router.push("/(tabs)/home");
                }}
                accessibilityRole="button"
                accessibilityLabel={`Open ${service.label}`}
              >
                <View style={[styles.media, { backgroundColor: config.theme.primaryMuted }]}>
                  {service.imageUrl ? (
                    <Image source={{ uri: mediaUrl(service.imageUrl) }} style={styles.image} contentFit="cover" />
                  ) : (
                    <Icon name={service.icon} size={38} color={service.color} />
                  )}
                </View>
                <View style={styles.cardCopy}>
                  <Text style={styles.cardTitle}>{service.label}</Text>
                  <Text style={styles.cardNote}>{job ? "Book now" : "Shop nearby"}</Text>
                </View>
                <Text style={[styles.arrow, { color: config.theme.primary }]}>›</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  back: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.background, alignItems: "center", justifyContent: "center" },
  headerCopy: { flex: 1, gap: 2 },
  title: { ...typography.h2, fontSize: 22 },
  subtitle: { ...typography.caption, color: colors.muted },
  grid: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxxl },
  card: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, minHeight: 92 },
  cardPressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  media: { width: 66, height: 66, borderRadius: radius.md, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  image: { width: "100%", height: "100%" },
  cardCopy: { flex: 1, gap: 4 },
  cardTitle: { ...typography.bodyStrong, fontSize: 16 },
  cardNote: { ...typography.caption, color: colors.muted },
  arrow: { fontSize: 30, lineHeight: 32, fontWeight: "500" },
  loader: { flex: 1, alignItems: "center", justifyContent: "center" },
});
