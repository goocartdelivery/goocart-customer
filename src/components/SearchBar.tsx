import { useState } from "react";
import { Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { colors, radius, spacing, typography } from "@/theme";
import { Icon } from "@/components/Icon";

type Props = {
  placeholder: string;
  value?: string;
  onChangeText?: (text: string) => void;
  onSubmitEditing?: () => void;
  editable?: boolean;
  onPress?: () => void;
};

export function SearchBar({ placeholder, value, onChangeText, onSubmitEditing, editable = true, onPress }: Props) {
  const [focused, setFocused] = useState(false);

  const content = (
    <View style={[styles.wrap, focused && styles.wrapFocused]}>
      <Icon name="search" size={19} color={focused ? colors.primary : colors.muted} />
      <TextInput
        pointerEvents={editable ? "auto" : "none"}
        editable={editable}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmitEditing}
        returnKeyType="search"
        blurOnSubmit
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={styles.input}
        underlineColorAndroid="transparent"
        selectionColor={colors.primary}
        cursorColor={colors.primary}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
    </View>
  );
  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button">
        {content}
      </Pressable>
    );
  }
  return content;
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    height: 52,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
  },
  wrapFocused: {
    borderColor: colors.primary,
  },
  input: {
    flex: 1,
    // Match the bar height so the focus/tap target fills the pill (Android
    // TextInput otherwise shrinks to text metrics and looks inset).
    height: "100%",
    ...typography.body,
    paddingHorizontal: 0,
    paddingVertical: 0,
    margin: 0,
    // Kill the default EditText focus rectangle so only the outer pill highlights.
    backgroundColor: "transparent",
    ...(Platform.OS === "android" ? { textAlignVertical: "center" as const } : null),
    ...(Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as Record<string, string | number>)
      : null),
  },
});
