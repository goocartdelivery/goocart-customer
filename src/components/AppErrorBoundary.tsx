import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { reportClientError } from "@/services/ErrorTelemetry";
import { colors, spacing, typography } from "@/theme";

type Props = { children: React.ReactNode };
type State = { error: Error | null };

export class AppErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State { return { error }; }

  componentDidCatch(error: Error) { reportClientError(error, "react-error-boundary"); }

  render() {
    if (!this.state.error) return this.props.children;
    return <View style={styles.safe}><Text style={styles.eyebrow}>GOOCART</Text><Text style={styles.title}>We hit a temporary problem</Text><Text style={styles.copy}>Your account and orders are safe. Reload the app to continue.</Text><Pressable accessibilityRole="button" onPress={() => this.setState({ error: null })} style={styles.button}><Text style={styles.buttonText}>Try again</Text></Pressable></View>;
  }
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md }, eyebrow: { ...typography.eyebrow, color: colors.primary }, title: { ...typography.h1, color: colors.text, textAlign: "center" }, copy: { ...typography.body, color: colors.muted, textAlign: "center" }, button: { backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: spacing.xl, paddingVertical: spacing.md }, buttonText: { ...typography.button, color: colors.white } });
