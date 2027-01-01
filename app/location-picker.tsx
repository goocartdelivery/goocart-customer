import { StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { LeafletMapPicker } from "@/components/LeafletMapPicker";
import { ScreenHeader } from "@/components/ScreenHeader";
import { SERVICE_AREA_RADIUS_KM } from "@/constants/serviceArea";
import { colors } from "@/theme";
import { useRideBookingStore } from "@/store/useRideBookingStore";

// Parcel pickup/drop pin picker. Uses OpenStreetMap + Leaflet so the map
// renders on web and on Android without a Google Maps API key (react-native-maps
// is a blank stub on web and needs a key on Android).
export default function LocationPickerScreen() {
  const { field } = useLocalSearchParams<{ field: "pickup" | "drop" }>();
  const setPickup = useRideBookingStore((s) => s.setPickup);
  const setDrop = useRideBookingStore((s) => s.setDrop);
  const existing = useRideBookingStore((s) => (field === "drop" ? s.drop : s.pickup));

  const title = field === "drop" ? "Set drop location" : "Set pickup location";
  const confirmLabel = field === "drop" ? "Confirm drop location" : "Confirm pickup location";
  const initialLocation = existing
    ? { latitude: existing.latitude, longitude: existing.longitude }
    : null;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader
        title={title}
        subtitle={`Within ${SERVICE_AREA_RADIUS_KM} km of Jangareddygudem Bus Stand · pan the map to place the pin`}
      />
      <LeafletMapPicker
        initialLocation={initialLocation}
        service={field === "drop" ? "PARCEL" : "BIKE_TAXI"}
        confirmLabel={confirmLabel}
        showNamePresets={false}
        onConfirm={(picked) => {
          const loc = {
            latitude: picked.latitude,
            longitude: picked.longitude,
            address: picked.address || picked.label,
          };
          if (field === "drop") setDrop(loc);
          else setPickup(loc);
          if (router.canGoBack()) router.back();
          else router.replace("/(tabs)/home");
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
});
