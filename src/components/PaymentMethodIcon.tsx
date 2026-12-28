import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "@/theme";
import type { PaymentMethod } from "@/types";

type Props = { method: PaymentMethod; size?: number };

/** Branded, native-rendered payment marks used before Razorpay opens. */
export function PaymentMethodIcon({ method, size = 34 }: Props) {
  const stylesFor = BRAND_STYLES[method] ?? BRAND_STYLES.UPI;
  const iconSize = Math.max(16, Math.round(size * 0.52));
  return (
    <View accessibilityLabel={`${LABELS[method] ?? "Payment"} icon`} style={[styles.box, { width: size, height: size, borderRadius: Math.round(size * 0.28), backgroundColor: stylesFor.background }]}>
      {stylesFor.kind === "google" ? <Ionicons name="logo-google" size={iconSize} color="#4285F4" /> : null}
      {stylesFor.kind === "phonepe" ? <Text style={[styles.mark, { color: stylesFor.foreground, fontSize: Math.round(size * 0.43) }]}>पे</Text> : null}
      {stylesFor.kind === "paytm" ? <Text style={[styles.mark, { color: stylesFor.foreground, fontSize: Math.round(size * 0.34) }]}>Paytm</Text> : null}
      {stylesFor.kind === "upi" ? <Ionicons name="qr-code-outline" size={iconSize} color={stylesFor.foreground} /> : null}
      {stylesFor.kind === "card" ? <Ionicons name="card-outline" size={iconSize} color={stylesFor.foreground} /> : null}
      {stylesFor.kind === "bank" ? <Ionicons name="business-outline" size={iconSize} color={stylesFor.foreground} /> : null}
      {stylesFor.kind === "wallet" ? <Ionicons name="wallet-outline" size={iconSize} color={stylesFor.foreground} /> : null}
      {stylesFor.kind === "cash" ? <Ionicons name="cash-outline" size={iconSize} color={stylesFor.foreground} /> : null}
    </View>
  );
}

const LABELS: Record<PaymentMethod, string> = {
  UPI: "UPI", GPAY: "Google Pay", PHONEPE: "PhonePe", PAYTM: "Paytm", CARD: "Card", NETBANKING: "Net banking", WALLET: "Wallet", COD: "Cash on Delivery",
};

const BRAND_STYLES: Record<PaymentMethod, { kind: string; background: string; foreground: string }> = {
  UPI: { kind: "upi", background: "#E8F2FF", foreground: "#1769AA" },
  GPAY: { kind: "google", background: "#F5F8FF", foreground: "#4285F4" },
  PHONEPE: { kind: "phonepe", background: "#F0E7FF", foreground: "#5F259F" },
  PAYTM: { kind: "paytm", background: "#E4F8FF", foreground: "#00A6E8" },
  CARD: { kind: "card", background: colors.primaryMuted, foreground: colors.primary },
  NETBANKING: { kind: "bank", background: "#EEF2F7", foreground: "#39546E" },
  WALLET: { kind: "wallet", background: "#FFF1DA", foreground: "#B66B00" },
  COD: { kind: "cash", background: "#E9F7EE", foreground: "#168447" },
};

const styles = StyleSheet.create({ box: { alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(0,0,0,0.06)" }, mark: { fontWeight: "800", includeFontPadding: false }, });
