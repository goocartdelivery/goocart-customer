export const colors = {
  primary: "#FF6B35",
  primaryMuted: "#FFE8DD",
  secondary: "#FF8A4C",
  dark: "#1A120B",
  text: "#1F1A17",
  muted: "#7A736C",
  border: "#EDE8E4",
  surface: "#FFFFFF",
  // Soft warm wash — closer to Blinkit/Zepto home canvas than flat grey.
  background: "#F6F3F0",
  success: "#0F8A3C",
  successMuted: "#E6F7EC",
  warning: "#F59E0B",
  warningMuted: "#FEF3C7",
  error: "#DC2626",
  errorMuted: "#FEE2E2",
  white: "#FFFFFF",
  black: "#000000",
} as const;

export type ColorToken = keyof typeof colors;
