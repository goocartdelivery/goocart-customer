import { StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { LeafletMapPicker } from "@/components/LeafletMapPicker";
import { ScreenHeader } from "@/components/ScreenHeader";
import { colors } from "@/theme";
import { useMapPickStore } from "@/store/useMapPickStore";
import { useActiveServiceStore } from "@/store/useActiveServiceStore";

// Pin-on-the-map picker for the delivery address form. The structured result
// (coordinates + geocoded text fields) travels back through useMapPickStore
// because expo-router can't pass objects through router.back().
export default function AddressPickerScreen() {
  const { lat, lng } = useLocalSearchParams<{ lat?: string; lng?: string }>();
  const numericLat = Number(lat);
  const numericLng = Number(lng);
  const initialLocation =
    Number.isFinite(numericLat) && Number.isFinite(numericLng) && lat && lng
      ? { latitude: numericLat, longitude: numericLng }
      : null;
  const activeService = useActiveServiceStore((s) => s.active);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title="Choose on Map" subtitle="Search or move the map pin to your delivery point" />
      <LeafletMapPicker
        initialLocation={initialLocation}
        service={activeService}
        confirmLabel="Confirm delivery location"
        showNamePresets={false}
        onConfirm={(picked) => {
          useMapPickStore.getState().setResult(picked);
          router.back();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
});
