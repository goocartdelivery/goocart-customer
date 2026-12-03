import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing } from "@/theme";

export function QuantityStepper({ value, onIncrement, onDecrement, small }: { value: number; onIncrement: () => void; onDecrement: () => void; small?: boolean }) {
  return (
    <View style={[styles.wrap, small && styles.wrapSmall]}>
      <Pressable
        onPress={onDecrement}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Decrease quantity"
        style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
      >
        <Text style={styles.btnText}>−</Text>
      </Pressable>
      <Text style={styles.value} accessibilityLabel={`Quantity ${value}`}>
        {value}
      </Text>
      <Pressable
        onPress={onIncrement}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Increase quantity"
        style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
      >
        <Text style={styles.btnText}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: 96,
    height: 36,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.primary,
    paddingHorizontal: spacing.sm,
  },
  wrapSmall: { width: 84, height: 32 },
  btn: {
    minWidth: 28,
    minHeight: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.55 },
  btnText: { color: colors.primary, fontSize: 20, fontWeight: "800", lineHeight: 22 },
  value: { color: colors.primary, fontWeight: "800", fontSize: 14, minWidth: 18, textAlign: "center" },
});
