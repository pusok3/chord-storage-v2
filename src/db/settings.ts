import { getDatabase } from '@/db/client';
import { APP_MODE_KEY, parseAppMode, type AppMode } from '@/domain/appMode';
import type { ThemeMode } from '@/theme/tokens';

const THEME_KEY = 'theme_mode';
const ACTIVE_SINGER_KEY = 'active_singer_id';

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string | null }>(
    'SELECT value FROM app_settings WHERE key = ?',
    key,
  );
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO app_settings(key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    key,
    value,
  );
}

export async function getThemeMode(): Promise<ThemeMode> {
  const value = await getSetting(THEME_KEY);
  return value === 'light' || value === 'dark' || value === 'system'
    ? value
    : 'system';
}

export async function setThemeMode(mode: ThemeMode): Promise<void> {
  await setSetting(THEME_KEY, mode);
}

export async function getAppMode(): Promise<AppMode | null> {
  return parseAppMode(await getSetting(APP_MODE_KEY));
}

export async function setAppMode(mode: AppMode): Promise<void> {
  await setSetting(APP_MODE_KEY, mode);
}

export async function getActiveSingerId(): Promise<number | null> {
  const value = await getSetting(ACTIVE_SINGER_KEY);
  if (!value) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function persistActiveSingerId(id: number | null): Promise<void> {
  await setSetting(ACTIVE_SINGER_KEY, id == null ? '' : String(id));
}

export async function getAllSettings(): Promise<Record<string, string>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ key: string; value: string | null }>(
    'SELECT key, value FROM app_settings',
  );
  return Object.fromEntries(rows.map((row) => [row.key, row.value ?? '']));
}
