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
      <Icon name="search" size={18} color={focused ? colors.primary : "#9A9590"} />
      <TextInput
        pointerEvents={editable ? "auto" : "none"}
        editable={editable}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmitEditing}
        returnKeyType="search"
        blurOnSubmit
        placeholder={placeholder}
        placeholderTextColor="#9A9590"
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
    height: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "#EDE8E4",
    backgroundColor: colors.white,
    paddingHorizontal: spacing.lg,
    ...Platform.select({
      ios: {
        shadowColor: "#1A120B",
        shadowOpacity: 0.08,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
      },
      android: { elevation: 3 },
      default: {},
    }),
  },
  wrapFocused: {
    borderColor: colors.primary,
  },
  input: {
    flex: 1,
    height: "100%",
    ...typography.body,
    fontSize: 14,
    fontWeight: "500",
    paddingHorizontal: 0,
    paddingVertical: 0,
    margin: 0,
    backgroundColor: "transparent",
    ...(Platform.OS === "android" ? { textAlignVertical: "center" as const } : null),
    ...(Platform.OS === "web"
      ? ({ outlineStyle: "none", outlineWidth: 0 } as Record<string, string | number>)
      : null),
  },
});
