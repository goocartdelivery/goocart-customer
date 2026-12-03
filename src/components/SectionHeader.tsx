import { StyleSheet, Text, View } from "react-native";
import { colors, spacing, typography } from "@/theme";

export function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 2, marginBottom: spacing.sm, paddingHorizontal: spacing.lg },
  title: { ...typography.h2, fontSize: 18, fontWeight: "800", letterSpacing: -0.2 },
  subtitle: { ...typography.caption, color: colors.muted, fontSize: 12.5, fontWeight: "500" },
});
