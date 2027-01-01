import { Alert, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { LeafletMapPicker } from "@/components/LeafletMapPicker";
import { ScreenHeader } from "@/components/ScreenHeader";
import { colors } from "@/theme";
import { MAX_SAVED_LOCATIONS, useLocationStore } from "@/store/useLocationStore";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";

// OpenStreetMap + Leaflet pin picker. Confirmed picks are stored in the
// multi-location list (max 4). Same label updates an existing entry.
export default function ChooseLocationScreen() {
  const { lat, lng, focus } = useLocalSearchParams<{ lat?: string; lng?: string; focus?: string }>();
  const chooseLocation = useLocationStore((s) => s.chooseLocation);
  const activeService = useActiveServiceStore((s) => s.active);

  const numericLat = Number(lat);
  const numericLng = Number(lng);
  const initialLocation =
    Number.isFinite(numericLat) && Number.isFinite(numericLng) && lat && lng
      ? { latitude: numericLat, longitude: numericLng }
      : null;
  const autoFocusSearch = focus === "search";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader
        title={autoFocusSearch ? "Search location" : "Choose on map"}
        subtitle={`Save up to ${MAX_SAVED_LOCATIONS} places · same name updates an existing one`}
      />
      <LeafletMapPicker
        initialLocation={initialLocation}
        service={activeService}
        confirmLabel="Save location"
        autoFocusSearch={autoFocusSearch}
        onConfirm={(picked) => {
          void chooseLocation({
            label: picked.label || "Selected location",
            address: picked.address,
            city: picked.city || picked.town || picked.village || picked.suburb || picked.district || picked.label,
            region: picked.region || picked.state,
            latitude: picked.latitude,
            longitude: picked.longitude,
            street: picked.street,
            suburb: picked.suburb,
            state: picked.state,
            pincode: picked.pincode,
            country: picked.country,
            village: picked.village,
            town: picked.town,
            district: picked.district,
            county: picked.county,
          }).then((result) => {
            if (!result.ok) {
              Alert.alert(
                "Limit reached",
                `You can save up to ${MAX_SAVED_LOCATIONS} locations. Remove one, or save again using the same name (Home / Work / Other) to update it.`,
              );
              return;
            }
            if (router.canGoBack()) router.back();
            else router.replace("/(tabs)/home");
          });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
});
