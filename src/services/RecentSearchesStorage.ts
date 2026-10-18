import AsyncStorage from "@react-native-async-storage/async-storage";
import { userStorageKey } from "@/services/userKey";

const STORAGE_BASE = "goocart.recent-searches.v1";
const MAX_RECENT = 8;

function storageKey(): string {
  return userStorageKey(STORAGE_BASE);
}

export async function loadRecentSearches(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(storageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t): t is string => typeof t === "string")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

/** Prepends `term` (deduped, case-insensitive) and persists. Returns the new list. */
export async function pushRecentSearch(term: string): Promise<string[]> {
  const cleaned = term.trim().replace(/\s+/g, " ");
  if (cleaned.length < 2) return loadRecentSearches();

  const existing = await loadRecentSearches();
  const next = [cleaned, ...existing.filter((t) => t.toLowerCase() !== cleaned.toLowerCase())].slice(
    0,
    MAX_RECENT,
  );
  await AsyncStorage.setItem(storageKey(), JSON.stringify(next));
  return next;
}

export async function clearRecentSearches(): Promise<void> {
  await AsyncStorage.removeItem(storageKey());
}
