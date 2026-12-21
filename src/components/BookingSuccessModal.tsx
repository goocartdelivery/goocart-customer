import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "@/components/Icon";
import { PrimaryButton } from "@/components/PrimaryButton";
import { colors, radius, spacing, typography } from "@/theme";

type Props = {
  visible: boolean;
  title: string;
  reference: string;
  amount: number;
  onViewActivity: () => void;
  onClose: () => void;
};

export function BookingSuccessModal({ visible, title, reference, amount, onViewActivity, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close booking confirmation" />
        <View style={styles.card} accessibilityViewIsModal>
          <View style={styles.successIcon}>
            <Icon name="checkCircle" size={30} color={colors.success} />
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>Your booking is confirmed. We’ll keep you updated as a partner is assigned.</Text>
          <View style={styles.details}>
            <View style={styles.detailCopy}>
              <Text style={styles.detailLabel}>BOOKING ID</Text>
              <Text style={styles.reference} selectable>{reference}</Text>
            </View>
            <View style={styles.amountWrap}>
              <Text style={styles.detailLabel}>TOTAL</Text>
              <Text style={styles.amount}>₹{amount}</Text>
            </View>
          </View>
          <PrimaryButton label="View activity" onPress={onViewActivity} />
          <Pressable onPress={onClose} style={styles.closeButton} accessibilityRole="button">
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, backgroundColor: "rgba(15, 23, 42, 0.58)" },
  card: { width: "100%", maxWidth: 420, alignItems: "center", padding: spacing.xl, borderRadius: radius.xl, backgroundColor: colors.surface, gap: spacing.md, elevation: 12 },
  successIcon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: colors.successMuted },
  title: { ...typography.h2, color: colors.text, textAlign: "center" },
  message: { ...typography.body, color: colors.muted, lineHeight: 22, textAlign: "center" },
  details: { width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.background },
  detailCopy: { flex: 1, gap: 3 },
  detailLabel: { ...typography.captionStrong, color: colors.muted, fontSize: 10, letterSpacing: 0.7 },
  reference: { ...typography.bodyStrong, color: colors.text, fontSize: 14 },
  amountWrap: { alignItems: "flex-end", gap: 3 },
  amount: { ...typography.h3, color: colors.primary },
  closeButton: { minHeight: 36, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.lg },
  closeText: { ...typography.captionStrong, color: colors.muted },
});
