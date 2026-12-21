import { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useCatalogStore } from "@/store/useCatalogStore";
import { Coupon } from "@/types";
import { colors, radius, spacing, typography } from "@/theme";
import { RemoteImage } from "@/components/RemoteImage";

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

  // Only show active coupons that the backend has marked for the home page.
  // Falling back to demo offers here makes the app advertise coupons that
  // don't exist in production.
  const rows = useMemo(() => {
    const home = coupons.filter((c) => c.showOnHome);
    return vegOnly ? home.filter((c) => !c.foodType || c.foodType === "veg") : home;
  }, [coupons, vegOnly]);

  if (!rows.length) return null;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.wrap}>
      {rows.map((c) => (
        <View key={c.code} style={styles.card}>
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
            <View style={styles.codeChip}>
              <Text style={styles.code}>{c.code}</Text>
            </View>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12, paddingHorizontal: spacing.lg },
  card: {
    width: 248,
    height: 140,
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
  content: { padding: 14, gap: 2 },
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
});
