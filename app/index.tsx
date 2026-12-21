import { useEffect, useMemo, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { Brand } from "@/components/Brand";
import { LocationStatusBar } from "@/components/LocationStatusBar";
import { colors, spacing, typography } from "@/theme";
import { useAuthStore } from "@/store/useAuthStore";
import { useLocationStore } from "@/store/useLocationStore";

const MIN_SPLASH_MS = 1100;

export default function Splash() {
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);
  const opacity = useMemo(() => new Animated.Value(0), []);

  const authHydrated = useAuthStore((s) => s.hasHydrated);
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const locationHydrated = useLocationStore((s) => s.hasHydrated);
  const hasCachedLocation = useLocationStore((s) => s.hasCachedLocation);
  const selected = useLocationStore((s) => s.selected);

  const isSignedIn = Boolean(user && token);
  const hasLocation =
    hasCachedLocation &&
    selected != null &&
    selected.latitude != null &&
    selected.longitude != null &&
    Number.isFinite(selected.latitude) &&
    Number.isFinite(selected.longitude);

  useEffect(() => {
    // Hydration itself is kicked off once from the root layout so it covers
    // every entry route, not just this splash screen.
    Animated.timing(opacity, { toValue: 1, duration: 500, useNativeDriver: true }).start();
    const timer = setTimeout(() => setMinTimeElapsed(true), MIN_SPLASH_MS);
    return () => clearTimeout(timer);
  }, [opacity]);

  // Soft background detect only for signed-in users missing a place.
  // Guests / pre-login never get location prompts here.
  useEffect(() => {
    if (!authHydrated || !locationHydrated || !isSignedIn || hasLocation) return;
    const state = useLocationStore.getState();
    if (state.status !== "idle" || state.selected) return;
    void (async () => {
      const ok = await state.detectCurrentLocation();
      if (!ok) return;
      const sel = useLocationStore.getState().selected;
      if (
        !sel ||
        sel.latitude == null ||
        sel.longitude == null ||
        !Number.isFinite(sel.latitude) ||
        !Number.isFinite(sel.longitude)
      ) {
        return;
      }
      await useLocationStore.getState().chooseLocation({
        label: sel.label || "Other",
        address: sel.address,
        city: sel.city,
        region: sel.region,
        latitude: sel.latitude,
        longitude: sel.longitude,
        street: sel.street,
        pincode: sel.pincode,
        suburb: sel.suburb,
        village: sel.village,
        town: sel.town,
        district: sel.district,
        county: sel.county,
        country: sel.country,
      });
    })();
  }, [authHydrated, locationHydrated, isSignedIn, hasLocation]);

  const ready = authHydrated && locationHydrated && minTimeElapsed;

  if (ready) {
    // Login first — location sheet only appears after a signed-in session.
    if (!isSignedIn) {
      return <Redirect href="/login" />;
    }
    return <Redirect href="/(tabs)/home" />;
  }

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.center, { opacity }]}>
        <Brand size={48} />
        <Text style={styles.tagline}>Everything around you.{"\n"}One Go.</Text>

        <View style={styles.statusWrap}>
          <LocationStatusBar />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, alignItems: "center", justifyContent: "center" },
  center: { alignItems: "center", gap: spacing.lg },
  tagline: { ...typography.body, color: colors.muted, textAlign: "center", marginTop: spacing.sm },
  statusWrap: { width: "100%", maxWidth: 300 },
});
