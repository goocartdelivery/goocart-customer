import { useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScrollView, StyleSheet, Text } from "react-native";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ProductReviewsSection } from "@/components/ProductReviewsSection";
import { colors, spacing, typography } from "@/theme";

export default function ProductReviewsScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const productId = String(id ?? "").trim();
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader title="Ratings & reviews" subtitle={name ? String(name) : "Product feedback"} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {productId ? <ProductReviewsSection productId={productId} /> : <Text style={typography.body}>Product reviews are unavailable.</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, scroll: { padding: spacing.lg, paddingBottom: spacing.xxl } });
