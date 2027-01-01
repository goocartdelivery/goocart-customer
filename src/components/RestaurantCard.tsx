import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Restaurant } from "@/types";
import { colors, radius, spacing, typography } from "@/theme";
import { RemoteImage } from "@/components/RemoteImage";
import { Icon } from "@/components/Icon";
import { restaurantService } from "@/services/RestaurantService";
import { useLocationStore } from "@/store/useLocationStore";
import { restaurantDistanceKm } from "@/utils/restaurantDistance";

type Props = {
  restaurant: Restaurant;
  onPress?: () => void;
  wide?: boolean;
  favorite?: boolean;
  onToggleFav?: () => void;
};

export function RestaurantCard({ restaurant, onPress, wide, favorite, onToggleFav }: Props) {
  const customerLocation = useLocationStore((state) => state.selected);
  const [imageUrl, setImageUrl] = useState<string | null>(restaurant.imageUrl);
  const imageRecoveryAttempted = useRef(false);

  const recoverVendorImage = () => {
    if (imageRecoveryAttempted.current) return;
    imageRecoveryAttempted.current = true;
    void restaurantService.getRestaurantWithMenu(restaurant.id)
      .then((detail) => {
        const detailImage = detail?.restaurant.imageUrl;
        if (detailImage) setImageUrl(detailImage);
      })
      .catch(() => undefined);
  };

  useEffect(() => {
    setImageUrl(restaurant.imageUrl);
    imageRecoveryAttempted.current = false;
    if (!restaurant.imageUrl) recoverVendorImage();
    // Recovery is guarded by the ref and only follows the list record.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant.id, restaurant.imageUrl]);

  const eta = `${restaurant.deliveryTimeMin}–${restaurant.deliveryTimeMax} min`;
  const distanceKm = restaurantDistanceKm(restaurant, customerLocation);
  const distance = distanceKm != null ? `${distanceKm.toFixed(1)} km · ` : "";

  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.card, wide && styles.cardWide, pressed && styles.pressed]}>
      <View style={styles.photoWrap}>
        <RemoteImage uri={imageUrl} fallbackLabel={restaurant.name} style={wide ? styles.photoWide : styles.photo} onError={recoverVendorImage} />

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
          <View style={[styles.ratingPill, !(restaurant.rating > 0) && styles.newPill]}>
            <Text style={[styles.ratingText, !(restaurant.rating > 0) && styles.newText]}>
              {restaurant.rating > 0 ? `★ ${restaurant.rating.toFixed(1)}` : "New"}
            </Text>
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
  photo: { height: 164, width: "100%", aspectRatio: 1.55 },
  photoWide: { height: 188, width: "100%", aspectRatio: 1.85 },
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
  body: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, gap: 5, minHeight: 126 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.sm, minHeight: 24 },
  name: { ...typography.h3, flex: 1, minWidth: 0, fontSize: 16, fontWeight: "800", lineHeight: 20 },
  ratingPill: { flexDirection: "row", backgroundColor: colors.success, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 7 },
  ratingText: { color: colors.white, fontSize: 11, fontWeight: "800" },
  newPill: { backgroundColor: colors.successMuted },
  newText: { color: colors.success },
  cuisines: { ...typography.caption, color: "#6B645E", fontSize: 12 },
  meta: { ...typography.caption, color: colors.muted, fontSize: 11.5 },
  offerStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: "auto",
    paddingTop: 8,
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.sm,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  offerIcon: { color: colors.primary, fontWeight: "900", fontSize: 12 },
  offerText: { ...typography.captionStrong, color: colors.primary, flex: 1, fontSize: 11.5 },
});
