import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { colors, radius, spacing, typography } from "@/theme";
import { clearCatalogCache, clearImageCache, initializeSmartStorage, readSmartStorageSettings, smartStorageUsage, writeSmartStorageSettings, type SmartStorageSettings } from "@/services/SmartStorageService";

const modes: SmartStorageSettings["mode"][] = ["LITE", "STANDARD", "ENHANCED"];
const labels = { LITE: "Lite", STANDARD: "Standard", ENHANCED: "Enhanced" };
const budgets = { LITE: "50 MB", STANDARD: "100 MB", ENHANCED: "250 MB" };

export default function SmartStorageScreen() {
  const [settings, setSettings] = useState<SmartStorageSettings>({ enabled: true, mode: "STANDARD", wifiOnly: true });
  const [usage, setUsage] = useState({ bytes: 0, records: 0, lastSync: null as number | null, budget: 0 });
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    await initializeSmartStorage();
    const [next, stats] = await Promise.all([readSmartStorageSettings(), smartStorageUsage()]);
    setSettings(next); setUsage(stats);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const update = async (next: SmartStorageSettings) => { setSettings(next); await writeSmartStorageSettings(next); await load(); };
  const clear = (kind?: string) => Alert.alert("Clear cached data?", "This removes only downloaded catalog data. Your account, orders, subscriptions and payment records remain safe.", [
    { text: "Cancel", style: "cancel" }, { text: "Clear", style: "destructive", onPress: () => { void (async () => { setBusy(true); if (kind === "images") await clearImageCache(); else await clearCatalogCache(kind); await load(); setBusy(false); })(); } },
  ]);
  return <SafeAreaView style={styles.safe} edges={["top", "bottom"]}><ScrollView contentContainerStyle={styles.content}>
    <Pressable onPress={() => router.back()}><Text style={styles.back}>‹ Back</Text></Pressable>
    <Text style={styles.title}>Smart Storage</Text><Text style={styles.subtitle}>Load your GooCart catalogs quickly and browse previously downloaded data when your connection is weak.</Text>
    <View style={styles.card}><View style={styles.row}><View><Text style={styles.heading}>Smart Storage</Text><Text style={styles.caption}>Basic caching works even when disabled.</Text></View><Switch value={settings.enabled} onValueChange={(enabled) => void update({ ...settings, enabled })} /></View></View>
    <View style={styles.card}><Text style={styles.heading}>Cache mode</Text><Text style={styles.caption}>Choose how much catalog data may be kept on this device.</Text><View style={styles.modes}>{modes.map((mode) => <Pressable key={mode} onPress={() => void update({ ...settings, mode })} style={[styles.mode, settings.mode === mode && styles.modeActive]}><Text style={[styles.modeTitle, settings.mode === mode && styles.activeText]}>{labels[mode]}</Text><Text style={[styles.caption, settings.mode === mode && styles.activeText]}>{budgets[mode]}</Text></Pressable>)}</View><View style={styles.row}><Text style={styles.body}>Wi‑Fi only for large downloads</Text><Switch value={settings.wifiOnly} onValueChange={(wifiOnly) => void update({ ...settings, wifiOnly })} /></View></View>
    <View style={styles.card}><Text style={styles.heading}>Storage used</Text><Text style={styles.usage}>{(usage.bytes / 1024 / 1024).toFixed(1)} MB <Text style={styles.caption}>of {budgets[settings.mode]}</Text></Text><Text style={styles.caption}>{usage.records} cached catalog records{usage.lastSync ? ` · Last sync ${new Date(usage.lastSync).toLocaleString()}` : " · Not synced yet"}</Text></View>
    <Pressable disabled={busy} onPress={() => clear("images")} style={styles.action}><Text style={styles.actionText}>Clear image cache</Text></Pressable>
    <Pressable disabled={busy} onPress={() => clear()} style={styles.action}><Text style={styles.actionText}>Clear catalog cache</Text></Pressable>
    <Pressable disabled={busy} onPress={() => void load()} style={styles.primary}><Text style={styles.primaryText}>{busy ? "Working…" : "Sync now"}</Text></Pressable>
    <Pressable onPress={() => void update({ enabled: true, mode: "STANDARD", wifiOnly: true })} style={styles.reset}><Text style={styles.resetText}>Reset Smart Storage settings</Text></Pressable>
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.background }, content: { padding: spacing.lg, gap: spacing.md }, back: { ...typography.bodyStrong, color: colors.primary }, title: { ...typography.h1, color: colors.text }, subtitle: { ...typography.body, color: colors.muted, lineHeight: 21 }, card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.md }, row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }, heading: { ...typography.h2, color: colors.text }, body: { ...typography.body, color: colors.text }, caption: { ...typography.caption, color: colors.muted }, modes: { flexDirection: "row", gap: spacing.sm }, mode: { flex: 1, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border }, modeActive: { backgroundColor: colors.success, borderColor: colors.success }, modeTitle: { ...typography.bodyStrong, color: colors.text }, activeText: { color: colors.white }, usage: { ...typography.h1, color: colors.success }, action: { minHeight: 52, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" }, actionText: { ...typography.bodyStrong, color: colors.text }, primary: { minHeight: 52, backgroundColor: colors.primary, borderRadius: radius.md, alignItems: "center", justifyContent: "center" }, primaryText: { ...typography.button }, reset: { alignItems: "center", padding: spacing.md }, resetText: { ...typography.captionStrong, color: colors.error } });
