import { Pressable, StyleSheet, Text, View } from "react-native";
import { Restaurant } from "@/types";
import { colors, radius, spacing, typography } from "@/theme";
import { RemoteImage } from "@/components/RemoteImage";
import { Icon } from "@/components/Icon";

type Props = {
  restaurant: Restaurant;
  onPress?: () => void;
  wide?: boolean;
  favorite?: boolean;
  onToggleFav?: () => void;
};

export function RestaurantCard({ restaurant, onPress, wide, favorite, onToggleFav }: Props) {
  const eta = `${restaurant.deliveryTimeMin}–${restaurant.deliveryTimeMax} min`;
  const distance = Number.isFinite(restaurant.distanceKm) ? `${restaurant.distanceKm.toFixed(1)} km · ` : "";

  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.card, wide && styles.cardWide, pressed && styles.pressed]}>
      <View style={styles.photoWrap}>
        <RemoteImage uri={restaurant.imageUrl} fallbackLabel={restaurant.name} style={wide ? styles.photoWide : styles.photo} />

        {onToggleFav ? (
          <Pressable style={styles.heartBtn} onPress={onToggleFav} hitSlop={8} accessibilityLabel={favorite ? "Remove from favorites" : "Add to favorites"}>
            <Icon name={favorite ? "heartFilled" : "heart"} size={18} color={favorite ? colors.error : colors.white} />
          </Pressable>
        ) : null}

        {/* ETA badge sits on the image so scanning a list answers "how soon?" first */}
        <View style={styles.etaBadge}>
          <Text style={styles.etaText}>{eta}</Text>
        </View>

        {restaurant.vegOnly ? (
          <View style={styles.vegBadge}>
            <Text style={styles.vegText}>PURE VEG</Text>
          </View>
        ) : null}

        {!restaurant.isOpen ? (
          <View style={styles.closedOverlay}>
            <Text style={styles.closedText}>CLOSED NOW</Text>
            <Text style={styles.closedSub}>Opens tomorrow</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={styles.name} numberOfLines={1}>
            {restaurant.name}
          </Text>
          <View style={styles.ratingPill}>
            <Text style={styles.ratingText}>★ {restaurant.rating.toFixed(1)}</Text>
          </View>
        </View>

        <Text style={styles.cuisines} numberOfLines={1}>
          {restaurant.cuisines.join(" • ")}
        </Text>

        <Text style={styles.meta} numberOfLines={1}>
          {distance}{restaurant.area.split(",")[0]}
          {restaurant.priceForOne ? ` · ₹${restaurant.priceForOne} for one` : ""}
        </Text>

        {restaurant.offers[0] ? (
          <View style={styles.offerStrip}>
            <Text style={styles.offerIcon}>%</Text>
            <Text style={styles.offerText} numberOfLines={1}>
              {restaurant.offers[0].title}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 268,
    backgroundColor: colors.white,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E9E4DF",
    shadowColor: "#1A120B",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  cardWide: { width: "100%" },
  pressed: { opacity: 0.94, transform: [{ scale: 0.985 }] },
  photoWrap: { position: "relative" },
  photo: { height: 164, width: "100%" },
  photoWide: { height: 188, width: "100%" },
  etaBadge: {
    position: "absolute",
    left: spacing.sm,
    bottom: spacing.sm,
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  heartBtn: {
    position: "absolute",
    top: spacing.sm,
    right: spacing.sm,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  etaText: { ...typography.captionStrong, color: colors.text, fontSize: 11, fontWeight: "800" },
  vegBadge: {
    position: "absolute",
    left: spacing.sm,
    top: spacing.sm,
    backgroundColor: colors.successMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  vegText: { color: colors.success, fontSize: 9, fontWeight: "800", letterSpacing: 0.4 },
  closedOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "#000000A6", alignItems: "center", justifyContent: "center" },
  closedText: { color: colors.white, fontWeight: "800", fontSize: 13, letterSpacing: 1 },
  closedSub: { color: "#DDDDDD", fontSize: 11, marginTop: 2 },
  body: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, gap: 5 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  name: { ...typography.h3, flex: 1, fontSize: 16, fontWeight: "800" },
  ratingPill: { flexDirection: "row", backgroundColor: colors.success, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 7 },
  ratingText: { color: colors.white, fontSize: 11, fontWeight: "800" },
  cuisines: { ...typography.caption, color: "#6B645E", fontSize: 12 },
  meta: { ...typography.caption, color: colors.muted, fontSize: 11.5 },
  offerStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
    paddingTop: 8,
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.sm,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  offerIcon: { color: colors.primary, fontWeight: "900", fontSize: 12 },
  offerText: { ...typography.captionStrong, color: colors.primary, flex: 1, fontSize: 11.5 },
});
