import { StyleSheet, Text, View } from "react-native";
import { Icon, IconName } from "@/components/Icon";
import { serviceConfig } from "@/constants/serviceHome";
import { ServiceType } from "@/types";
import { colors, radius, spacing, typography } from "@/theme";

type Benefit = { icon: IconName; title: string; detail: string };

const DEFAULT_BENEFITS: Benefit[] = [
  { icon: "time", title: "Quick delivery", detail: "Near you" },
  { icon: "location", title: "Live tracking", detail: "Order updates" },
  { icon: "offer", title: "Great offers", detail: "Every day" },
  { icon: "checkCircle", title: "Easy ordering", detail: "Secure checkout" },
];

const BENEFITS: Partial<Record<ServiceType, Benefit[]>> = {
  FOOD: [
    { icon: "time", title: "Fast delivery", detail: "From nearby" },
    { icon: "location", title: "Live tracking", detail: "Follow orders" },
    { icon: "offer", title: "Food offers", detail: "Updated daily" },
    { icon: "checkCircle", title: "Easy ordering", detail: "Secure checkout" },
  ],
  GROCERY: [
    { icon: "time", title: "Quick delivery", detail: "Daily needs" },
    { icon: "location", title: "Live tracking", detail: "Order updates" },
    { icon: "offer", title: "Best deals", detail: "Fresh offers" },
    { icon: "checkCircle", title: "Quality picks", detail: "Local stores" },
  ],
  VEGETABLES: [
    { icon: "time", title: "Fresh delivery", detail: "Picked today" },
    { icon: "location", title: "Live tracking", detail: "Order updates" },
    { icon: "offer", title: "Daily prices", detail: "Fresh offers" },
    { icon: "checkCircle", title: "Quality checked", detail: "Fresh produce" },
  ],
  MART: [
    { icon: "time", title: "Quick delivery", detail: "Everyday needs" },
    { icon: "location", title: "Live tracking", detail: "Order updates" },
    { icon: "offer", title: "Smart savings", detail: "Daily deals" },
    { icon: "checkCircle", title: "Easy returns", detail: "Shop with ease" },
  ],
  MEDICINE: [
    { icon: "time", title: "Fast delivery", detail: "Health essentials" },
    { icon: "location", title: "Live tracking", detail: "Order updates" },
    { icon: "offer", title: "Better prices", detail: "Daily savings" },
    { icon: "checkCircle", title: "Genuine products", detail: "Trusted stores" },
  ],
};

export function ServiceBenefits({ service }: { service: ServiceType }) {
  const benefits = BENEFITS[service] ?? DEFAULT_BENEFITS;
  const theme = serviceConfig(service).theme;
  return (
    <View style={styles.row} accessibilityLabel={`${service.toLowerCase()} shopping benefits`}>
      {benefits.map((benefit) => (
        <View key={benefit.title} style={styles.card}>
          <View style={[styles.icon, { backgroundColor: theme.primaryMuted }]}><Icon name={benefit.icon} size={15} color={theme.primary} /></View>
          <Text style={styles.title} numberOfLines={2}>{benefit.title}</Text>
          <Text style={styles.detail} numberOfLines={1}>{benefit.detail}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", paddingHorizontal: spacing.lg, gap: spacing.xs },
  card: { flex: 1, minWidth: 0, minHeight: 76, alignItems: "center", justifyContent: "center", gap: 3, paddingVertical: spacing.sm, paddingHorizontal: 3, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  icon: { width: 29, height: 29, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  title: { ...typography.captionStrong, color: colors.text, fontSize: 10, lineHeight: 12, textAlign: "center" },
  detail: { ...typography.caption, color: colors.muted, fontSize: 9, textAlign: "center" },
});
