import Constants from 'expo-constants';
import * as Application from 'expo-application';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { Directory, File, Paths } from 'expo-file-system';
import { Linking, Platform } from 'react-native';

import { getSetting, setSetting } from '@/db/settings';
import {
  compareVersions,
  DEFAULT_UPDATE_FOLDER_URL,
  extractDriveFolderId,
  LEGACY_UPDATE_FOLDER_ID,
  normalizeUpdateFolderUrl,
  parseUpdateManifest,
  UPDATE_FOLDER_SETTING_KEY,
  type InstalledVersion,
  type UpdateComparison,
  type UpdateManifest,
} from '@/domain/updates/updateManifest';
import {
  findDriveApk,
  readDriveTextFile,
  UpdateServiceError,
} from '@/lib/googleDriveUpdates';

export type UpdateCheckResult = {
  comparison: UpdateComparison;
  manifest: UpdateManifest;
  folderUrl: string;
  installed: InstalledVersion;
};

export type InstallProgress = {
  phase: 'downloading' | 'verifying' | 'installing';
  percent: number;
};

const UPDATE_CACHE_DIR = `${FileSystem.cacheDirectory}updates/`;
const MIN_FREE_SPACE = 20 * 1024 * 1024;

export function getInstalledVersion(): InstalledVersion {
  const nativeVersion = Application.nativeApplicationVersion?.trim();
  const nativeBuild = Number(Application.nativeBuildVersion);
  const configVersion = Constants.expoConfig?.version?.trim();
  const configBuild = Number(Constants.expoConfig?.android?.versionCode);
  return {
    versionName: nativeVersion || configVersion || 'Unknown',
    versionCode:
      Number.isSafeInteger(nativeBuild) && nativeBuild > 0
        ? nativeBuild
        : Number.isSafeInteger(configBuild) && configBuild > 0
          ? configBuild
          : 0,
  };
}

export async function getSavedUpdateFolderUrl(): Promise<string> {
  const saved = await getSetting(UPDATE_FOLDER_SETTING_KEY);
  if (!saved) return DEFAULT_UPDATE_FOLDER_URL;
  try {
    const normalized = normalizeUpdateFolderUrl(saved);
    // The official folder moved. Migrate only the previous official folder;
    // preserve any custom folder a user intentionally saved.
    if (extractDriveFolderId(normalized) === LEGACY_UPDATE_FOLDER_ID) {
      await setSetting(UPDATE_FOLDER_SETTING_KEY, DEFAULT_UPDATE_FOLDER_URL);
      return DEFAULT_UPDATE_FOLDER_URL;
    }
    return normalized;
  } catch {
    return DEFAULT_UPDATE_FOLDER_URL;
  }
}

export async function saveUpdateFolderUrl(input: string): Promise<string> {
  const normalized = normalizeUpdateFolderUrl(input);
  extractDriveFolderId(normalized);
  await setSetting(UPDATE_FOLDER_SETTING_KEY, normalized);
  return normalized;
}

function invalidManifest(error: unknown): UpdateServiceError {
  return new UpdateServiceError(
    'invalid_response',
    error instanceof Error ? error.message : 'The update file is invalid.',
  );
}

/** Reads latest.json from the configured folder. It never downloads the APK. */
export async function checkForUpdate(): Promise<UpdateCheckResult> {
  const folderUrl = await getSavedUpdateFolderUrl();
  const raw = await readDriveTextFile(folderUrl, 'latest.json');

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new UpdateServiceError(
      'invalid_response',
      'latest.json is not valid JSON.',
    );
  }

  let manifest: UpdateManifest;
  try {
    manifest = parseUpdateManifest(parsed);
  } catch (error) {
    throw invalidManifest(error);
  }

  const installed = getInstalledVersion();
  return {
    manifest,
    folderUrl,
    installed,
    comparison: compareVersions(installed, manifest),
  };
}

async function deleteOldUpdateFiles(): Promise<void> {
  try {
    const directory = new Directory(Paths.cache, 'updates');
    if (!directory.exists) return;
    for (const entry of directory.list()) {
      if (entry instanceof File && entry.name.toLowerCase().endsWith('.apk')) {
        try {
          entry.delete();
        } catch {
          // A previous installer may still hold the file; the next run can retry.
        }
      }
    }
  } catch {
    // Cleanup is best-effort and must not block a new download.
  }
}

function ensureAndroid(): void {
  if (Platform.OS !== 'android') {
    throw new UpdateServiceError(
      'configuration',
      'APK installation is only supported on Android.',
    );
  }
}

export async function downloadAndInstallUpdate(
  manifest: UpdateManifest,
  folderUrl: string,
  onProgress: (progress: InstallProgress) => void,
): Promise<void> {
  ensureAndroid();
  const { file, downloadUrl } = await findDriveApk(folderUrl, manifest.apkFileName);

  const free = await FileSystem.getFreeDiskStorageAsync();
  if (free < file.size! + MIN_FREE_SPACE) {
    throw new UpdateServiceError(
      'network',
      'There is not enough free storage to download and install this update.',
    );
  }

  await FileSystem.makeDirectoryAsync(UPDATE_CACHE_DIR, { intermediates: true });
  await deleteOldUpdateFiles();
  const targetUri = `${UPDATE_CACHE_DIR}chord-storage-update.apk`;

  const download = FileSystem.createDownloadResumable(
    downloadUrl,
    targetUri,
    {},
    (snapshot) => {
      const total =
        snapshot.totalBytesExpectedToWrite > 0
          ? snapshot.totalBytesExpectedToWrite
          : file.size!;
      const fraction =
        total > 0 ? Math.min(1, snapshot.totalBytesWritten / total) : 0;
      onProgress({
        phase: 'downloading',
        percent: Math.min(90, Math.max(1, Math.round(fraction * 90))),
      });
    },
  );

  let result: Awaited<ReturnType<typeof download.downloadAsync>>;
  try {
    result = await download.downloadAsync();
  } catch (error) {
    await FileSystem.deleteAsync(targetUri, { idempotent: true }).catch(() => undefined);
    throw new UpdateServiceError(
      'network',
      error instanceof Error
        ? `The update download failed: ${error.message}`
        : 'The update download failed.',
    );
  }
  if (!result?.uri) {
    await FileSystem.deleteAsync(targetUri, { idempotent: true }).catch(() => undefined);
    throw new UpdateServiceError('network', 'The update download did not finish.');
  }

  onProgress({ phase: 'verifying', percent: 92 });
  const info = await FileSystem.getInfoAsync(result.uri);
  if (!info.exists || (info.size ?? 0) <= 0) {
    throw new UpdateServiceError('invalid_response', 'The downloaded APK is empty.');
  }

  let digest: string;
  try {
    digest = await new File(result.uri).digest('SHA-256');
  } catch {
    throw new UpdateServiceError(
      'invalid_response',
      'The APK checksum could not be calculated.',
    );
  }
  if (digest.toLowerCase() !== manifest.sha256.toLowerCase()) {
    await FileSystem.deleteAsync(result.uri, { idempotent: true }).catch(() => undefined);
    throw new UpdateServiceError(
      'invalid_response',
      'The downloaded APK checksum does not match latest.json. Installation was stopped.',
    );
  }

  onProgress({ phase: 'installing', percent: 98 });
  const contentUri = new File(result.uri).contentUri;
  try {
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      type: 'application/vnd.android.package-archive',
      flags: 0x1 | 0x10000000, // GRANT_READ_URI_PERMISSION | NEW_TASK
    });
  } catch {
    throw new UpdateServiceError(
      'permission',
      'Android could not open the installer. Allow “Install unknown apps” for Chord Storage V2, then try again.',
    );
  }
  onProgress({ phase: 'installing', percent: 100 });
}

export async function openInstallPermissionSettings(): Promise<void> {
  ensureAndroid();
  try {
    await IntentLauncher.startActivityAsync('android.settings.MANAGE_UNKNOWN_APP_SOURCES', {
      data: `package:${Application.applicationId ?? 'com.pusok3.chordstorage'}`,
    });
  } catch {
    await Linking.openSettings();
  }
}
