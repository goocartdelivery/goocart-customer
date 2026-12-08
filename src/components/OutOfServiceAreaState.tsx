import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { EmptyState } from "@/components/EmptyState";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SERVICE_AREA_RADIUS_KM } from "@/constants/serviceArea";
import { spacing } from "@/theme";

/** Shown when the delivery pin is outside the Jangareddygudem service circle. */
export function OutOfServiceAreaState() {
  return (
    <View style={styles.wrap}>
      <EmptyState
        icon="storefront"
        title="No service available"
        copy={`No store available at this moment. We only serve within ${SERVICE_AREA_RADIUS_KM} km of Jangareddygudem Bus Stand — change your location to continue.`}
      />
      <PrimaryButton label="Change location" onPress={() => router.push("/location")} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
    gap: spacing.lg,
    alignItems: "stretch",
  },
});
