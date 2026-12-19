import { DEFAULT_UPDATE_FOLDER_URL } from '@/domain/updates/updateManifest';

export const DATA_SYNC_FILE = 'data-latest.json';
export const DATA_BACKUP_FILE = 'data-backup.zip';

export const DATA_SYNC_FOLDER_URL =
  process.env.EXPO_PUBLIC_DATA_SYNC_FOLDER_URL?.trim() ||
  DEFAULT_UPDATE_FOLDER_URL;

export const CREATOR_MODE_KEY = 'creator_mode_enabled';
export const SINGER_CREATOR_MODE_KEY = 'creator_mode_enabled_singer';
export const DATA_SYNC_LOCAL_REVISION_KEY = 'data_sync_last_pulled_revision';

export type DataSyncManifest = {
  revision: number;
  backupFileName: string;
  sha256: string;
  updatedAt: string;
  songId?: number;
  songTitle?: string;
  appVersion?: string;
};

export function parseDataSyncManifest(value: unknown): DataSyncManifest {
  if (!value || typeof value !== 'object') {
    throw new Error('The creator data manifest is invalid.');
  }
  const row = value as Record<string, unknown>;
  const revision = Number(row.revision);
  const backupFileName = typeof row.backupFileName === 'string' ? row.backupFileName.trim() : '';
  const sha256 = typeof row.sha256 === 'string' ? row.sha256.trim().toLowerCase() : '';
  const updatedAt = typeof row.updatedAt === 'string' ? row.updatedAt.trim() : '';
  if (!Number.isSafeInteger(revision) || revision < 1) {
    throw new Error('The creator data revision is invalid.');
  }
  if (!/^[A-Za-z0-9._-]+\.zip$/.test(backupFileName)) {
    throw new Error('The creator backup filename is invalid.');
  }
  if (!/^[a-f0-9]{64}$/.test(sha256)) {
    throw new Error('The creator backup checksum is invalid.');
  }
  if (!updatedAt) throw new Error('The creator data timestamp is missing.');
  return {
    revision,
    backupFileName,
    sha256,
    updatedAt,
    songId:
      Number.isSafeInteger(Number(row.songId)) && Number(row.songId) > 0
        ? Number(row.songId)
        : undefined,
    songTitle: typeof row.songTitle === 'string' ? row.songTitle : undefined,
    appVersion: typeof row.appVersion === 'string' ? row.appVersion : undefined,
  };
}
