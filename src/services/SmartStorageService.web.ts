import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";

/** Browser implementation of Smart Storage. The native implementation uses
 * SQLite; web uses AsyncStorage/localStorage so the app never imports the
 * expo-sqlite WASM worker during a browser bundle. */
const PREFIX = "goocart.smart-storage.web.v1:";
const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const INDEX_KEY = `${PREFIX}index`;
const SETTINGS_KEY = `${PREFIX}settings`;

export type SmartStorageSettings = { enabled: boolean; mode: "LITE" | "STANDARD" | "ENHANCED"; wifiOnly: boolean };
const DEFAULTS: SmartStorageSettings = { enabled: true, mode: "STANDARD", wifiOnly: true };
const budgets = { LITE: 50 * 1024 * 1024, STANDARD: 100 * 1024 * 1024, ENHANCED: 250 * 1024 * 1024 } as const;
type IndexRow = { key: string; kind: string; scope: string; updatedAt: number; accessedAt: number; size: number };

async function readIndex(): Promise<IndexRow[]> {
  try { const raw = await AsyncStorage.getItem(INDEX_KEY); return raw ? JSON.parse(raw) as IndexRow[] : []; } catch { return []; }
}
async function writeIndex(rows: IndexRow[]) { await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(rows)); }

export async function readSmartStorageSettings(): Promise<SmartStorageSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    const value = raw ? JSON.parse(raw) as Partial<SmartStorageSettings> : {};
    return { enabled: value.enabled ?? DEFAULTS.enabled, mode: value.mode === "LITE" || value.mode === "ENHANCED" ? value.mode : DEFAULTS.mode, wifiOnly: value.wifiOnly ?? DEFAULTS.wifiOnly };
  } catch { return DEFAULTS; }
}

export async function writeSmartStorageSettings(settings: SmartStorageSettings) { await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }

export async function getCatalogCache<T>(cacheKey: string, scope: string): Promise<T | null> {
  try {
    const settings = await readSmartStorageSettings();
    if (!settings.enabled) return null;
    const rows = await readIndex();
    const row = rows.find((item) => item.key === cacheKey && item.scope === scope);
    if (!row || Date.now() - row.updatedAt > CACHE_MAX_AGE_MS) { if (row) await clearCatalogCacheEntry(cacheKey); return null; }
    const raw = await AsyncStorage.getItem(`${PREFIX}cache:${cacheKey}`);
    if (!raw) return null;
    const next = rows.map((item) => item.key === cacheKey ? { ...item, accessedAt: Date.now() } : item);
    void writeIndex(next);
    return JSON.parse(raw) as T;
  } catch { return null; }
}

async function clearCatalogCacheEntry(cacheKey: string) {
  await AsyncStorage.removeItem(`${PREFIX}cache:${cacheKey}`);
  await writeIndex((await readIndex()).filter((item) => item.key !== cacheKey));
}

export async function setCatalogCache(cacheKey: string, kind: string, scope: string, value: unknown) {
  try {
    const settings = await readSmartStorageSettings();
    if (!settings.enabled) return;
    const payload = JSON.stringify(value);
    const now = Date.now();
    await AsyncStorage.setItem(`${PREFIX}cache:${cacheKey}`, payload);
    const rows = (await readIndex()).filter((item) => item.key !== cacheKey);
    rows.push({ key: cacheKey, kind, scope, updatedAt: now, accessedAt: now, size: payload.length });
    const budget = budgets[settings.mode];
    let total = rows.reduce((sum, item) => sum + item.size, 0);
    rows.sort((a, b) => a.accessedAt - b.accessedAt);
    while (total > budget && rows.length) {
      const oldest = rows.shift()!;
      total -= oldest.size;
      await AsyncStorage.removeItem(`${PREFIX}cache:${oldest.key}`);
    }
    await writeIndex(rows);
  } catch { /* cache failures must never block live API data */ }
}

export async function clearCatalogCache(kind?: string) {
  const rows = await readIndex();
  const keep = kind ? rows.filter((item) => item.kind !== kind) : [];
  const remove = kind ? rows.filter((item) => item.kind === kind) : rows;
  await Promise.all(remove.map((item) => AsyncStorage.removeItem(`${PREFIX}cache:${item.key}`)));
  await writeIndex(keep);
}

export async function clearImageCache() { await Promise.all([Image.clearMemoryCache(), Image.clearDiskCache()]); }

export async function smartStorageUsage() {
  const rows = await readIndex();
  const settings = await readSmartStorageSettings();
  return { bytes: rows.reduce((sum, item) => sum + item.size, 0), records: rows.length, lastSync: rows.length ? Math.max(...rows.map((item) => item.updatedAt)) : null, budget: budgets[settings.mode] };
}

export async function initializeSmartStorage() { /* AsyncStorage requires no schema bootstrap on web. */ }
