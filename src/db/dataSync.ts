import { getSetting, setSetting } from '@/db/settings';
import {
  CREATOR_MODE_KEY,
  DATA_SYNC_LOCAL_REVISION_KEY,
  SINGER_CREATOR_MODE_KEY,
} from '@/domain/dataSync';
import type { AppMode } from '@/domain/appMode';

const CREATOR_MODE_KEYS: Record<AppMode, string> = {
  musician: CREATOR_MODE_KEY,
  singer: SINGER_CREATOR_MODE_KEY,
};

export async function getCreatorModeEnabled(mode: AppMode): Promise<boolean> {
  return (await getSetting(CREATOR_MODE_KEYS[mode])) === '1';
}

export async function setCreatorModeEnabled(
  enabled: boolean,
  mode: AppMode,
): Promise<void> {
  await setSetting(CREATOR_MODE_KEYS[mode], enabled ? '1' : '0');
}

/** Switching roles signs the account out of Creator Mode for both roles. */
export async function clearAllCreatorModes(): Promise<void> {
  await setSetting(CREATOR_MODE_KEY, '0');
  await setSetting(SINGER_CREATOR_MODE_KEY, '0');
}

export async function getLastPulledDataRevision(): Promise<number> {
  const value = Number(await getSetting(DATA_SYNC_LOCAL_REVISION_KEY));
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

export async function setLastPulledDataRevision(revision: number): Promise<void> {
  await setSetting(DATA_SYNC_LOCAL_REVISION_KEY, String(revision));
}
