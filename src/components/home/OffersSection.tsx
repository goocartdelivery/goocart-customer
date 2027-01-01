import { useEffect, useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useCatalogStore } from "@/store/useCatalogStore";
import { Coupon } from "@/types";
import { colors, radius, spacing, typography } from "@/theme";
import { RemoteImage } from "@/components/RemoteImage";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";
import { serviceConfig } from "@/constants/serviceHome";
import { SectionHeader } from "@/components/SectionHeader";
import { useLocationStore } from "@/store/useLocationStore";

function matchesService(coupon: Coupon, service: string): boolean {
  const scope = coupon.service?.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (!scope || ["ALL", "ANY", "PLATFORM"].includes(scope)) {
    return coupon.type !== "FIXED_FARE" || service === "BIKE_TAXI" || service === "PARCEL";
  }
  return scope === service;
}

function couponCopy(c: Coupon): string {
  switch (c.type) {
    case "PERCENT":
      return `${c.value}% OFF`;
    case "FLAT":
      return `₹${c.value} OFF`;
    case "FREE_DELIVERY":
      return "FREE DELIVERY";
    case "FREE_ITEM":
      return "FREE ITEM";
    case "FIXED_FARE":
      return `FIXED ₹${c.value} FARE`;
    default:
      return "SPECIAL OFFER";
  }
}

function couponRule(c: Coupon): string {
  if (c.maxDiscount) return `Up to ₹${c.maxDiscount} • Min order ₹${c.minOrder}`;
  if (c.minOrder) return `Min order ₹${c.minOrder}`;
  return "No minimum order";
}

type Props = {
  // When true, only coupons tagged as vegetarian are shown. Coupons without
  // dietary scoping are treated as platform-wide and remain visible.
  vegOnly?: boolean;
};

export function OffersSection({ vegOnly = false }: Props) {
  const coupons = useCatalogStore((s) => s.coupons);
  const loadCoupons = useCatalogStore((s) => s.load);
  const service = useActiveServiceStore((s) => s.active);
  const theme = serviceConfig(service).theme;
  const location = useLocationStore((s) => s.selected);
  const hasLocation = Boolean(location);

  // The homepage also owns an offers shelf. Load the same branch-scoped
  // coupons used by the Offers tab so a customer does not have to open that
  // tab first before discounts appear.
  useEffect(() => {
    if (!hasLocation) return;
    void loadCoupons(service);
  }, [loadCoupons, service, hasLocation, location?.latitude, location?.longitude, location?.pincode]);

  // Only show active coupons that the backend has marked for the home page.
  // Falling back to demo offers here makes the app advertise coupons that
  // don't exist in production.
  const rows = useMemo(() => {
    const scoped = coupons.filter((c) => matchesService(c, service));
    const promoted = scoped.filter((c) => c.showOnHome);
    // Admin can leave the home flag off while still publishing valid coupons.
    // In that case keep the shelf useful by showing the live scoped offers;
    // the Offers tab continues to show the complete list.
    const rows = promoted.length ? promoted : scoped;
    return vegOnly ? rows.filter((c) => !c.foodType || c.foodType === "veg") : rows;
  }, [coupons, service, vegOnly]);

  if (!rows.length) return null;

  return (
    <View style={styles.section}>
      <SectionHeader title="Offers for you" subtitle="Live discounts & coupons" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.wrap}>
        {rows.map((c) => (
          <Pressable
            key={c.code}
            style={[styles.card, { backgroundColor: theme.gradientDeep }]}
            onPress={() => router.push("/(tabs)/offers")}
            accessibilityRole="button"
            accessibilityLabel={`${c.title}, ${couponCopy(c)}. View offer`}
          >
            {c.imageUrl ? (
              <>
                <RemoteImage uri={c.imageUrl} fallbackLabel={c.code} style={StyleSheet.absoluteFillObject} />
                <View style={styles.scrim} />
              </>
            ) : null}
            <View style={styles.content}>
              <Text style={styles.value}>{couponCopy(c)}</Text>
              <Text style={styles.title} numberOfLines={1}>
                {c.title}
              </Text>
              <Text style={styles.rule} numberOfLines={1}>
                {couponRule(c)}
              </Text>
              <View style={styles.bottomRow}>
                <View style={[styles.codeChip, { backgroundColor: theme.primary }]}>
                  <Text style={styles.code}>{c.code}</Text>
                </View>
                <Text style={styles.action}>View offer ›</Text>
              </View>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm, marginTop: spacing.sm },
  wrap: { gap: 12, paddingHorizontal: spacing.lg },
  card: {
    width: 272,
    height: 156,
    backgroundColor: colors.dark,
    borderRadius: 18,
    overflow: "hidden",
    justifyContent: "flex-end",
    shadowColor: "#1A120B",
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.4)" },
  content: { padding: 14, gap: 2, flex: 1, justifyContent: "flex-end" },
  value: { ...typography.h1, color: colors.white, fontSize: 24, fontWeight: "800", lineHeight: 29, letterSpacing: -0.45 },
  title: { ...typography.bodyStrong, color: "#F4F4F5", fontSize: 13, lineHeight: 18 },
  rule: { ...typography.caption, color: "#D4D4D8", fontSize: 11, lineHeight: 15 },
  codeChip: {
    alignSelf: "flex-start",
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  code: { ...typography.captionStrong, color: colors.white, fontSize: 11, letterSpacing: 1.15 },
  bottomRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: spacing.xs },
  action: { ...typography.captionStrong, color: colors.white, fontSize: 11 },
});
