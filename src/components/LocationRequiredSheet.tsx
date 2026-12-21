import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, usePathname } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { colors, radius, spacing, typography } from "@/theme";
import { ensureForegroundPermission, locationService } from "@/services/LocationService";
import { useAuthStore } from "@/store/useAuthStore";
import { useLocationStore } from "@/store/useLocationStore";

const LOCATION_SETUP_ROUTES = ["/location", "/choose-location"];
/** Auth / splash — never interrupt these with the location gate. */
const AUTH_ROUTES = ["/", "/login", "/otp-verify", "/complete-profile"];

function pathMatches(pathname: string | null | undefined, routes: string[]): boolean {
  if (!pathname) return false;
  return routes.some((route) => {
    if (route === "/") return pathname === "/";
    return pathname === route || pathname.endsWith(route);
  });
}

/**
 * Non-dismissible gate whenever the app has no delivery location — for both
 * signed-in users and guests. Hidden on splash / login / OTP so it never
 * appears before the user chooses login or continue-as-guest.
 */
export function LocationRequiredSheet() {
  const pathname = usePathname();
  const authHydrated = useAuthStore((s) => s.hasHydrated);
  const hasHydrated = useLocationStore((s) => s.hasHydrated);
  const hasCachedLocation = useLocationStore((s) => s.hasCachedLocation);
  const selected = useLocationStore((s) => s.selected);
  const status = useLocationStore((s) => s.status);
  const chooseLocation = useLocationStore((s) => s.chooseLocation);

  const hasLocation =
    hasCachedLocation &&
    selected != null &&
    selected.latitude != null &&
    selected.longitude != null &&
    Number.isFinite(selected.latitude) &&
    Number.isFinite(selected.longitude);

  const onSetupScreen = pathMatches(pathname, LOCATION_SETUP_ROUTES);
  const onAuthScreen = pathMatches(pathname, AUTH_ROUTES);
  // After login or continue-as-guest, block the app until a place is set.
  const visible =
    authHydrated &&
    hasHydrated &&
    !hasLocation &&
    !onSetupScreen &&
    !onAuthScreen &&
    status !== "fetching";

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const translateY = useRef(new Animated.Value(480)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      setBusy(false);
      setError("");
      return;
    }
    translateY.setValue(480);
    backdropOpacity.setValue(0);
    Animated.parallel([
      Animated.timing(backdropOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, damping: 18, stiffness: 160, useNativeDriver: true }),
    ]).start();
  }, [visible, translateY, backdropOpacity]);

  const onAutoSelect = async () => {
    setError("");
    setBusy(true);
    try {
      const permission = await ensureForegroundPermission();
      if (permission !== "granted") {
        setError(
          permission === "permanently-denied"
            ? "Location access is blocked. Enable it in Settings, or pick a place on the map."
            : "Location permission is required for auto-select. Or choose on the map / search.",
        );
        return;
      }

      const resolution = await locationService.resolve();
      if (resolution.state !== "success") {
        if (resolution.state === "services-disabled") {
          setError("Turn on device location, then try again — or pick a place on the map.");
        } else {
          setError("Couldn't detect your location. Try the map or search instead.");
        }
        return;
      }

      const result = await chooseLocation({
        label: resolution.location.label || "Other",
        address: resolution.location.address,
        city: resolution.location.city,
        region: resolution.location.region,
        latitude: resolution.location.latitude,
        longitude: resolution.location.longitude,
        street: resolution.location.street,
        pincode: resolution.location.pincode,
        suburb: resolution.location.suburb,
        village: resolution.location.village,
        town: resolution.location.town,
        district: resolution.location.district,
        county: resolution.location.county,
        country: resolution.location.country,
      });

      if (!result.ok) {
        setError("You already have the maximum saved places. Remove one, then try again.");
      }
    } catch {
      setError("Something went wrong detecting location. Try the map or search.");
    } finally {
      setBusy(false);
    }
  };

  const openMap = () => {
    setError("");
    router.push("/choose-location");
  };

  const openSearch = () => {
    setError("");
    router.push({ pathname: "/choose-location", params: { focus: "search" } });
  };

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => undefined}>
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} pointerEvents="none" />
        <Animated.View style={[styles.sheetWrap, { transform: [{ translateY }] }]}>
          <SafeAreaView edges={["bottom"]} style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <View style={styles.iconWrap}>
                <Icon name="location" size={28} color={colors.primary} />
              </View>
              <Text style={styles.title}>Set your location</Text>
              <Text style={styles.copy}>
                We need a delivery location before you can browse. Auto-detect, pick on the map, or search.
              </Text>
            </View>

            <View style={styles.options}>
              <OptionRow
                icon="bolt"
                title="Auto select"
                subtitle="Use your current GPS location"
                onPress={() => void onAutoSelect()}
                disabled={busy}
                trailing={busy ? <ActivityIndicator size="small" color={colors.primary} /> : undefined}
              />
              <OptionRow
                icon="location"
                title="Set on map"
                subtitle="Pan the map and drop a pin"
                onPress={openMap}
                disabled={busy}
              />
              <OptionRow
                icon="search"
                title="Search location"
                subtitle="Find an area, landmark, or address"
                onPress={openSearch}
                disabled={busy}
              />
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
                {/settings|blocked|Turn on/i.test(error) ? (
                  <Pressable onPress={() => void Linking.openSettings()} hitSlop={8}>
                    <Text style={styles.settingsLink}>Open Settings</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </SafeAreaView>
        </Animated.View>
      </View>
    </Modal>
  );
}

function OptionRow({
  icon,
  title,
  subtitle,
  onPress,
  disabled,
  trailing,
}: {
  icon: "bolt" | "location" | "search";
  title: string;
  subtitle: string;
  onPress: () => void;
  disabled?: boolean;
  trailing?: ReactNode;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.optionRow, pressed && !disabled && styles.pressed, disabled && styles.optionDisabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={styles.optionIcon}>
        <Icon name={icon} size={18} color={colors.primary} />
      </View>
      <View style={styles.optionText}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionSubtitle} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
      {trailing ?? <Icon name="forward" size={16} color={colors.muted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "#00000066" },
  sheetWrap: { width: "100%" },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingBottom: spacing.md,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: "center",
    marginTop: spacing.sm,
  },
  header: {
    alignItems: "center",
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    gap: spacing.sm,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primaryMuted,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  title: { ...typography.h2, textAlign: "center" },
  copy: { ...typography.body, color: colors.muted, textAlign: "center", lineHeight: 22 },
  options: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    gap: spacing.sm,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  optionDisabled: { opacity: 0.7 },
  optionIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primaryMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  optionText: { flex: 1, minWidth: 0, gap: 2 },
  optionTitle: { ...typography.bodyStrong },
  optionSubtitle: { ...typography.caption, color: colors.muted, lineHeight: 16 },
  pressed: { opacity: 0.72 },
  errorBox: {
    marginHorizontal: spacing.xl,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.errorMuted,
    gap: spacing.sm,
  },
  errorText: { ...typography.caption, color: colors.error, textAlign: "center", lineHeight: 18 },
  settingsLink: { ...typography.captionStrong, color: colors.primary, textAlign: "center" },
});
