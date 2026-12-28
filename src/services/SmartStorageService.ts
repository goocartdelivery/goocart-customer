import * as SQLite from "expo-sqlite";
import { Image } from "expo-image";

/** Small structured cache for public catalog data. Customer secrets and orders
 * are deliberately excluded; checkout always revalidates with the API. */
const DB_NAME = "goocart-smart-storage.db";
const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export type SmartStorageSettings = {
  enabled: boolean;
  mode: "LITE" | "STANDARD" | "ENHANCED";
  wifiOnly: boolean;
};

const DEFAULTS: SmartStorageSettings = { enabled: true, mode: "STANDARD", wifiOnly: true };
const budgets = { LITE: 50 * 1024 * 1024, STANDARD: 100 * 1024 * 1024, ENHANCED: 250 * 1024 * 1024 } as const;

async function database() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync(DB_NAME).then(async (db) => {
      await db.execAsync(`PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS catalog_cache (cache_key TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, scope TEXT NOT NULL, payload TEXT NOT NULL, updated_at INTEGER NOT NULL, accessed_at INTEGER NOT NULL, size INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS catalog_cache_kind_idx ON catalog_cache(kind); CREATE TABLE IF NOT EXISTS smart_settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);`);
      return db;
    });
  }
  return dbPromise;
}

export async function readSmartStorageSettings(): Promise<SmartStorageSettings> {
  try {
    const db = await database();
    const rows = await db.getAllAsync<{ key: string; value: string }>("SELECT key, value FROM smart_settings");
    const values = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    return { enabled: values.enabled === undefined ? DEFAULTS.enabled : values.enabled === "true", mode: values.mode === "LITE" || values.mode === "ENHANCED" ? values.mode : DEFAULTS.mode, wifiOnly: values.wifiOnly === undefined ? DEFAULTS.wifiOnly : values.wifiOnly === "true" };
  } catch { return DEFAULTS; }
}

export async function writeSmartStorageSettings(settings: SmartStorageSettings) {
  const db = await database();
  await db.withTransactionAsync(async () => {
    for (const [key, value] of Object.entries(settings)) {
      await db.runAsync("INSERT OR REPLACE INTO smart_settings (key, value) VALUES (?, ?)", key, String(value));
    }
  });
}

export async function getCatalogCache<T>(cacheKey: string, scope: string): Promise<T | null> {
  try {
    const settings = await readSmartStorageSettings();
    if (!settings.enabled) return null;
    const db = await database();
    const row = await db.getFirstAsync<{ payload: string; updated_at: number }>("SELECT payload, updated_at FROM catalog_cache WHERE cache_key = ? AND scope = ?", cacheKey, scope);
    if (!row) return null;
    if (Date.now() - Number(row.updated_at) > CACHE_MAX_AGE_MS) { await db.runAsync("DELETE FROM catalog_cache WHERE cache_key = ?", cacheKey); return null; }
    await db.runAsync("UPDATE catalog_cache SET accessed_at = ? WHERE cache_key = ?", Date.now(), cacheKey);
    try { return JSON.parse(row.payload) as T; } catch { return null; }
  } catch { return null; }
}

export async function setCatalogCache(cacheKey: string, kind: string, scope: string, value: unknown) {
  try {
    const settings = await readSmartStorageSettings();
    if (!settings.enabled) return;
    const payload = JSON.stringify(value);
    const now = Date.now();
    const db = await database();
    await db.runAsync("INSERT OR REPLACE INTO catalog_cache (cache_key, kind, scope, payload, updated_at, accessed_at, size) VALUES (?, ?, ?, ?, ?, ?, ?)", cacheKey, kind, scope, payload, now, now, payload.length);
    await evictToBudget(budgets[settings.mode]);
  } catch { /* catalog caching must never block the live API */ }
}

async function evictToBudget(budget: number) {
  const db = await database();
  let total = Number((await db.getFirstAsync<{ total: number }>("SELECT COALESCE(SUM(size), 0) AS total FROM catalog_cache"))?.total ?? 0);
  while (total > budget) {
    const oldest = await db.getFirstAsync<{ cache_key: string; size: number }>("SELECT cache_key, size FROM catalog_cache ORDER BY accessed_at ASC LIMIT 1");
    if (!oldest) break;
    await db.runAsync("DELETE FROM catalog_cache WHERE cache_key = ?", oldest.cache_key);
    total -= Number(oldest.size ?? 0);
  }
}

export async function clearCatalogCache(kind?: string) {
  const db = await database();
  if (kind) await db.runAsync("DELETE FROM catalog_cache WHERE kind = ?", kind);
  else await db.runAsync("DELETE FROM catalog_cache");
}

export async function clearImageCache() {
  await Promise.all([Image.clearMemoryCache(), Image.clearDiskCache()]);
}

export async function smartStorageUsage() {
  const db = await database();
  const row = await db.getFirstAsync<{ bytes: number; records: number; lastSync: number | null }>("SELECT COALESCE(SUM(size),0) AS bytes, COUNT(*) AS records, MAX(updated_at) AS lastSync FROM catalog_cache");
  const settings = await readSmartStorageSettings();
  return { bytes: Number(row?.bytes ?? 0), records: Number(row?.records ?? 0), lastSync: row?.lastSync ?? null, budget: budgets[settings.mode] };
}

export async function initializeSmartStorage() { try { await database(); } catch { /* optional enhancement */ } }
