import { getSetting, setSetting } from '@/db/settings';
import {
  CREATOR_MODE_KEY,
  DATA_SYNC_LOCAL_REVISION_KEY,
} from '@/domain/dataSync';

export async function getCreatorModeEnabled(): Promise<boolean> {
  return (await getSetting(CREATOR_MODE_KEY)) === '1';
}

export async function setCreatorModeEnabled(enabled: boolean): Promise<void> {
  await setSetting(CREATOR_MODE_KEY, enabled ? '1' : '0');
}

export async function getLastPulledDataRevision(): Promise<number> {
  const value = Number(await getSetting(DATA_SYNC_LOCAL_REVISION_KEY));
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

export async function setLastPulledDataRevision(revision: number): Promise<void> {
  await setSetting(DATA_SYNC_LOCAL_REVISION_KEY, String(revision));
}
