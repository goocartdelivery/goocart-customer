import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Brand } from "@/components/Brand";
import { Icon } from "@/components/Icon";
import { PrimaryButton } from "@/components/PrimaryButton";
import { colors, radius, spacing, typography } from "@/theme";
import { ensureForegroundPermission, locationService } from "@/services/LocationService";
import { MAX_SAVED_LOCATIONS, useLocationStore } from "@/store/useLocationStore";
import { useAuthStore } from "@/store/useAuthStore";
import { getReadableLocationName } from "@/utils/locationAddress";

export default function LocationScreen() {
  const [error, setError] = useState("");
  const [gpsLoading, setGpsLoading] = useState(false);
  const selected = useLocationStore((s) => s.selected);
  const selectedId = useLocationStore((s) => s.selectedId);
  const saved = useLocationStore((s) => s.saved);
  const selectSavedLocation = useLocationStore((s) => s.selectSavedLocation);
  const removeSavedLocation = useLocationStore((s) => s.removeSavedLocation);
  const user = useAuthStore((s) => s.user);

  const goBack = () => {
    // Without a saved location the root LocationRequiredSheet will reappear
    // and block browsing — never skip into the app empty-handed.
    if (router.canGoBack()) router.back();
    else router.replace(selected ? (user ? "/(tabs)/home" : "/") : "/");
  };

  const proceed = () => router.replace("/(tabs)/home");

  /** One-shot GPS, then open the map so the user can name the place before saving. */
  const onUseCurrentLocation = async () => {
    setError("");
    setGpsLoading(true);
    try {
      const permission = await ensureForegroundPermission();
      if (permission !== "granted") {
        setError(
          permission === "permanently-denied"
            ? "Location access is blocked. Enable it in Settings, or choose on the map."
            : "Location permission is required. Or choose a place on the map.",
        );
        return;
      }
      const fix = await locationService.getCoordinates();
      if (fix.state !== "success") {
        setError("Couldn't get a GPS fix. Try again, or choose on the map.");
        return;
      }
      router.push({
        pathname: "/choose-location",
        params: { lat: String(fix.latitude), lng: String(fix.longitude) },
      });
    } finally {
      setGpsLoading(false);
    }
  };

  const openMapPicker = () => {
    if (saved.length >= MAX_SAVED_LOCATIONS) {
      // Still allow editing the active place on the map (same label updates it).
      const params =
        selected?.latitude != null && selected?.longitude != null
          ? { lat: String(selected.latitude), lng: String(selected.longitude) }
          : undefined;
      router.push(params ? { pathname: "/choose-location", params } : "/choose-location");
      return;
    }
    router.push("/choose-location");
  };

  const atLimit = saved.length >= MAX_SAVED_LOCATIONS;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={goBack} style={styles.backBtn}>
          <Icon name="back" size={20} color={colors.text} />
        </Pressable>
        <Brand size={26} />
        <View style={styles.backBtnSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <Text style={styles.title}>What&apos;s your location?</Text>
          <Text style={styles.copy}>Save up to {MAX_SAVED_LOCATIONS} places. Tap one to deliver there.</Text>
        </View>

        {gpsLoading ? (
          <View style={styles.fetchingCard}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.fetchingText}>Getting live location…</Text>
          </View>
        ) : null}

        <View style={styles.listHeader}>
          <Text style={styles.sectionLabel}>Saved places</Text>
          <Text style={styles.countLabel}>
            {saved.length}/{MAX_SAVED_LOCATIONS}
          </Text>
        </View>

        {saved.length === 0 && !gpsLoading ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Icon name="location" size={22} color={colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>No saved places yet</Text>
            <Text style={styles.emptyCopy}>Add Home, Work, or any custom pin — up to {MAX_SAVED_LOCATIONS}.</Text>
          </View>
        ) : null}

        <View style={styles.list}>
          {saved.map((loc) => {
            const active = loc.id === selectedId || (!selectedId && selected?.address === loc.address);
            return (
              <Pressable
                key={loc.id}
                style={({ pressed }) => [styles.placeCard, active && styles.placeCardActive, pressed && styles.pressed]}
                onPress={() => void selectSavedLocation(loc.id)}
              >
                <View style={styles.placeTop}>
                  <View style={[styles.labelBadge, active && styles.labelBadgeActive]}>
                    <Icon name="location" size={14} color={colors.primary} />
                    <Text style={styles.labelBadgeText} numberOfLines={1}>
                      {getReadableLocationName(loc.label, loc.address, loc.city)}
                    </Text>
                  </View>
                  <View style={styles.placeActions}>
                    {active ? <Text style={styles.activeTag}>Active</Text> : null}
                    <Pressable
                      hitSlop={10}
                      accessibilityLabel={`Remove ${loc.label}`}
                      onPress={() => void removeSavedLocation(loc.id)}
                      style={styles.removeBtn}
                    >
                      <Text style={styles.removeText}>Remove</Text>
                    </Pressable>
                  </View>
                </View>
                <Text style={styles.placeAddress} numberOfLines={3}>
                  {loc.address}
                </Text>
                {loc.city || loc.region || loc.pincode ? (
                  <Text style={styles.placeMeta} numberOfLines={1}>
                    {[loc.city, loc.region, loc.pincode ? `PIN ${loc.pincode}` : ""].filter(Boolean).join(" · ")}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.actions}>
          <Text style={styles.sectionLabel}>Add a place</Text>

          <Pressable
            style={({ pressed }) => [styles.actionRow, atLimit && styles.actionRowDisabled, pressed && !atLimit && styles.pressed]}
            onPress={openMapPicker}
          >
            <View style={styles.actionIcon}>
              <Icon name="location" size={18} color={colors.primary} />
            </View>
            <View style={styles.actionText}>
              <Text style={styles.actionTitle}>{atLimit ? "Edit on map" : "Choose on map"}</Text>
              <Text style={styles.actionSubtitle} numberOfLines={2}>
                {atLimit
                  ? "Limit reached — remove a place, or update one with the same name"
                  : "Search or pan the map, then name it Home / Work / Other"}
              </Text>
            </View>
            <Icon name="forward" size={16} color={colors.muted} />
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
            onPress={() => void onUseCurrentLocation()}
            disabled={gpsLoading}
          >
            <View style={styles.actionIcon}>
              <Icon name="location" size={18} color={colors.primary} />
            </View>
            <View style={styles.actionText}>
              <Text style={styles.actionTitle}>Use live GPS</Text>
              <Text style={styles.actionSubtitle} numberOfLines={2}>
                Detect where you are, then name it Home / Work / Other
              </Text>
            </View>
            {gpsLoading ? <ActivityIndicator size="small" color={colors.primary} /> : <Icon name="forward" size={16} color={colors.muted} />}
          </Pressable>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton
          label={selected ? "Continue" : "Add a location first"}
          onPress={() => {
            if (selected) proceed();
            else openMapPicker();
          }}
          loading={gpsLoading}
          disabled={gpsLoading}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  backBtnSpacer: { width: 40 },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  hero: { gap: spacing.sm, marginBottom: spacing.xs },
  title: { ...typography.h1, fontSize: 28, lineHeight: 34 },
  copy: { ...typography.body, color: colors.muted, lineHeight: 22 },

  listHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionLabel: {
    ...typography.captionStrong,
    color: colors.muted,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  countLabel: { ...typography.captionStrong, color: colors.primary },

  fetchingCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  fetchingText: { ...typography.bodyStrong, color: colors.text },

  list: { gap: spacing.sm },
  placeCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  placeCardActive: { borderColor: colors.primary, backgroundColor: "#FFF8F5" },
  placeTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  labelBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primaryMuted,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    maxWidth: "60%",
  },
  labelBadgeActive: { backgroundColor: colors.primaryMuted },
  labelBadgeText: { ...typography.captionStrong, color: colors.primary, flexShrink: 1 },
  placeActions: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  activeTag: { ...typography.captionStrong, color: colors.primary },
  removeBtn: { paddingVertical: 4, paddingHorizontal: 2 },
  removeText: { ...typography.captionStrong, color: colors.muted },
  placeAddress: { ...typography.body, color: colors.text, lineHeight: 22 },
  placeMeta: { ...typography.caption, color: colors.muted },

  emptyCard: {
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryMuted,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  emptyTitle: { ...typography.bodyStrong },
  emptyCopy: { ...typography.caption, color: colors.muted, textAlign: "center" },

  actions: { gap: spacing.sm, marginTop: spacing.md },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  actionRowDisabled: { opacity: 0.92 },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primaryMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: { flex: 1, minWidth: 0, gap: 2 },
  actionTitle: { ...typography.bodyStrong },
  actionSubtitle: { ...typography.caption, color: colors.muted, lineHeight: 16 },

  pressed: { opacity: 0.72 },
  error: { ...typography.caption, color: colors.error, textAlign: "center" },
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
