import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';

import { useToast } from '@/components/ToastProvider';

import {
  checkForUpdate,
  downloadAndInstallUpdate,
  getInstalledVersion,
  getSavedUpdateFolderUrl,
  openInstallPermissionSettings,
  saveUpdateFolderUrl,
  type InstallProgress,
  type UpdateCheckResult,
} from '@/lib/apkUpdater';
import { isDriveApiConfigured, UpdateServiceError } from '@/lib/googleDriveUpdates';
import { DEFAULT_UPDATE_FOLDER_URL } from '@/domain/updates/updateManifest';
import { InlineNotice, PrimaryButton, SecondaryButton, TextField } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

type StatusKind =
  | 'idle'
  | 'checking'
  | 'latest'
  | 'available'
  | 'downloading'
  | 'verifying'
  | 'ready'
  | 'failed'
  | 'older';

function messageFor(error: unknown): string {
  if (error instanceof UpdateServiceError) return error.message;
  return error instanceof Error ? error.message : String(error);
}

export function AppUpdatesSection() {
  const { colors, spacing, typography, radii } = useTheme();
  const { showToast } = useToast();
  const [installed, setInstalled] = useState(() => getInstalledVersion());
  const [savedFolder, setSavedFolder] = useState(DEFAULT_UPDATE_FOLDER_URL);
  const [folderInput, setFolderInput] = useState('');
  const [status, setStatus] = useState<StatusKind>('idle');
  const [error, setError] = useState<string | null>(null);
  const [update, setUpdate] = useState<UpdateCheckResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState(0);
  const checkInFlight = useRef(false);
  const installInFlight = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getSavedUpdateFolderUrl(), Promise.resolve(getInstalledVersion())])
        .then(([folder, version]) => {
          if (!active) return;
          setSavedFolder(folder);
          setInstalled(version);
          setFolderInput(folder);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  const hasUnsavedChanges = folderInput.trim() !== savedFolder;

  const copyFolderUrl = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const normalized = await saveUpdateFolderUrl(folderInput);
      setSavedFolder(normalized);
      setFolderInput(normalized);
      await Clipboard.setStringAsync(normalized);
      setUpdate(null);
      setStatus('idle');
      showToast('Google Drive update URL copied.');
    } catch (saveError) {
      setError(messageFor(saveError));
    } finally {
      setSaving(false);
    }
  };

  const check = async () => {
    if (checkInFlight.current || installing) return;
    if (hasUnsavedChanges) {
      setError('Copy the folder URL before checking for updates.');
      return;
    }
    checkInFlight.current = true;
    setChecking(true);
    setError(null);
    setUpdate(null);
    setStatus('checking');
    try {
      const result = await checkForUpdate();
      setInstalled(result.installed);
      if (result.comparison === 'newer') {
        setUpdate(result);
        setStatus('available');
      } else if (result.comparison === 'same') {
        setStatus('latest');
      } else {
        setStatus('older');
      }
    } catch (checkError) {
      setStatus('failed');
      setError(messageFor(checkError));
    } finally {
      checkInFlight.current = false;
      setChecking(false);
    }
  };

  const install = async () => {
    if (!update || installInFlight.current || checking) return;
    installInFlight.current = true;
    setInstalling(true);
    setError(null);
    setProgress(0);
    const onProgress = (next: InstallProgress) => {
      setProgress(next.percent);
      if (next.phase === 'downloading') setStatus('downloading');
      else if (next.phase === 'verifying') setStatus('verifying');
      else setStatus('ready');
    };
    try {
      await downloadAndInstallUpdate(update.manifest, update.folderUrl, onProgress);
      setStatus('ready');
      setProgress(100);
    } catch (installError) {
      setStatus('failed');
      setError(messageFor(installError));
    } finally {
      installInFlight.current = false;
      setInstalling(false);
    }
  };

  const openPermission = () => {
    openInstallPermissionSettings().catch((permissionError) =>
      setError(messageFor(permissionError)),
    );
  };

  const statusText =
    status === 'idle'
      ? 'Not checked yet.'
      : status === 'checking'
        ? 'Checking for updates…'
        : status === 'latest'
          ? "You're using the latest version."
          : status === 'available'
            ? 'New update available.'
            : status === 'downloading'
              ? `Downloading update… ${progress}%`
              : status === 'verifying'
                ? 'Verifying APK…'
                : status === 'ready'
                  ? 'Installation ready. Follow Android’s prompt.'
                  : status === 'older'
                    ? 'This installed version is newer than the published release.'
                    : 'Update failed.';

  const statusColor =
    status === 'available'
      ? colors.accent
      : status === 'failed'
        ? colors.danger
        : status === 'latest' || status === 'ready'
          ? colors.success
          : colors.textMuted;

  return (
    <View style={{ gap: spacing.md }}>
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.md,
            padding: spacing.lg,
            gap: spacing.md,
          },
        ]}>
        <View style={styles.versionRow}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.textSubtle }]}>
              CURRENT VERSION
            </Text>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>
              {installed.versionName} · build {installed.versionCode}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.textSubtle }]}>UPDATE STATUS</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              {checking || installing ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <View
                  style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statusColor }}
                />
              )}
              <Text
                style={[
                  typography.small,
                  { color: statusColor, flex: 1 },
                ]}>
                {statusText}
              </Text>
            </View>
          </View>
        </View>

        <TextField
          label="Google Drive update folder URL"
          value={folderInput}
          onChangeText={(value) => {
            setFolderInput(value);
            setError(null);
            setUpdate(null);
            setStatus('idle');
          }}
          placeholder={DEFAULT_UPDATE_FOLDER_URL}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          keyboardType="url"
          numberOfLines={1}
          editable={!checking && !installing}
        />

        <View style={[styles.actions, { gap: spacing.sm }]}>
          <View style={{ flex: 1 }}>
            <SecondaryButton
              label="Copy URL"
              icon="copy-outline"
              onPress={copyFolderUrl}
              loading={saving}
              disabled={checking || installing}
            />
          </View>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label="Check for Updates"
              icon="refresh-outline"
              onPress={check}
              loading={checking}
              disabled={installing || saving}
            />
          </View>
        </View>

        {hasUnsavedChanges ? (
          <Text style={[typography.small, { color: colors.warning }]}>
            Unsaved folder change. Copy it before checking again.
          </Text>
        ) : null}

        {!isDriveApiConfigured() && !error ? (
          <InlineNotice tone="warning" icon="key-outline">
            Update checks are not configured in this build. A Google Drive API key must be added
            when the APK is built. See docs/UPDATES.md.
          </InlineNotice>
        ) : null}

        {error ? (
          <InlineNotice tone="danger" icon="alert-circle-outline">
            {error}
          </InlineNotice>
        ) : null}

        {(status === 'downloading' || status === 'verifying') && (
          <View style={{ gap: 6 }}>
            <View
              style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.max(2, progress)}%`, backgroundColor: colors.primary },
                ]}
              />
            </View>
            <Text style={[typography.caption, { color: colors.textSubtle }]}>
              {progress}% · checksum verified before installation
            </Text>
          </View>
        )}
      </View>

      {update &&
      status !== 'downloading' &&
      status !== 'verifying' ? (
        <View
          style={[
            styles.updateCard,
            {
              backgroundColor: colors.accentSoft,
              borderColor: colors.borderStrong,
              borderRadius: radii.md,
              padding: spacing.lg,
              gap: spacing.sm,
            },
          ]}>
          <View style={styles.updateTitleRow}>
            <Ionicons name="arrow-up-circle-outline" size={22} color={colors.accent} />
            <Text style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}>
              Version {update.manifest.versionName} · build {update.manifest.versionCode}
            </Text>
          </View>
          <Text style={[typography.small, { color: colors.textMuted }]}>
            {update.manifest.releaseNotes || 'No release notes provided.'}
          </Text>
          <PrimaryButton
            label={status === 'ready' ? 'Installer opened' : 'Update Now'}
            icon="download-outline"
            onPress={install}
            loading={installing}
            disabled={checking || status === 'ready'}
          />
          <Text style={[typography.small, { color: colors.textMuted }]}>
            Android will show its normal install confirmation. It may ask you to allow installs
            from Chord Storage V2.
          </Text>
          <Pressable onPress={openPermission} hitSlop={8}>
            <Text style={[typography.smallStrong, { color: colors.accent }]}>
              Open install permission settings
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  versionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  sourceBlock: {
    gap: 2,
  },
  actions: {
    flexDirection: 'row',
  },
  progressTrack: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: 7,
    borderRadius: 999,
  },
  updateCard: {
    borderWidth: 1,
  },
  updateTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
