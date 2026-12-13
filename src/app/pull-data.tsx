import * as FileSystem from 'expo-file-system/legacy';
import { File } from 'expo-file-system';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useToast } from '@/components/ToastProvider';
import { InlineNotice, PrimaryButton, Screen, ScreenHeader, SectionLabel } from '@/components/ui';
import { mergeBackup, mergeBackupPackage } from '@/db/merge';
import { getLastPulledDataRevision, setLastPulledDataRevision } from '@/db/dataSync';
import { parseBackupBytes } from '@/domain/backup/backupPackage';
import {
  DATA_SYNC_FILE,
  DATA_SYNC_FOLDER_URL,
  parseDataSyncManifest,
  type DataSyncManifest,
} from '@/domain/dataSync';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { findDriveFile, readDriveTextFile, UpdateServiceError } from '@/lib/googleDriveUpdates';
import { goBackOrHome } from '@/lib/navigation';
import { useApp } from '@/state/AppProvider';
import { useTheme } from '@/theme/ThemeProvider';

export default function PullDataScreen() {
  const { colors, spacing, typography, radii } = useTheme();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);
  const { reloadSession } = useApp();
  const { showToast } = useToast();
  const [remote, setRemote] = useState<DataSyncManifest | null>(null);
  const [localRevision, setLocalRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [pulling, setPulling] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [text, revision] = await Promise.all([
        readDriveTextFile(DATA_SYNC_FOLDER_URL, DATA_SYNC_FILE),
        getLastPulledDataRevision(),
      ]);
      setRemote(parseDataSyncManifest(JSON.parse(text)));
      setLocalRevision(revision);
      setEmpty(false);
    } catch (loadError) {
      if (loadError instanceof UpdateServiceError && loadError.code === 'not_found') {
        setEmpty(true);
        setRemote(null);
      } else {
        setError(loadError instanceof Error ? loadError.message : String(loadError));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const canPull = remote != null && remote.revision > localRevision;

  const pull = async () => {
    if (!remote || !canPull || pulling) return;
    setPulling(true);
    setError(null);
    try {
      const { downloadUrl } = await findDriveFile(DATA_SYNC_FOLDER_URL, remote.backupFileName);
      const target = `${FileSystem.cacheDirectory}creator-data-${Date.now()}.zip`;
      const result = await FileSystem.downloadAsync(downloadUrl, target);
      if (result.status < 200 || result.status >= 300) {
        throw new Error(`Creator backup download failed (HTTP ${result.status}).`);
      }
      const file = new File(result.uri);
      const digest = (await file.digest('SHA-256')).toLowerCase();
      if (digest !== remote.sha256.toLowerCase()) {
        throw new Error('The creator backup checksum does not match data-latest.json.');
      }
      const parsed = await parseBackupBytes(await file.bytes());
      const options = { replaceSongs: true, replaceSingers: true };
      const mergeResult =
        parsed.kind === 'zip' && parsed.package
          ? await mergeBackupPackage(parsed.package, options)
          : await mergeBackup(parsed.document, options);
      await setLastPulledDataRevision(remote.revision);
      setLocalRevision(remote.revision);
      await reloadSession();
      Alert.alert(
        'Latest data pulled',
        `Creator backup #${remote.revision} was applied. ${mergeResult.addedSongs} songs added, ${mergeResult.updatedSongs} updated; ${mergeResult.addedSingers} singers added, ${mergeResult.updatedSingers} updated.`,
      );
    } catch (pullError) {
      const message = pullError instanceof Error ? pullError.message : String(pullError);
      setError(message);
      showToast(message, 'error');
    } finally {
      setPulling(false);
    }
  };

  const dateLabel = useMemo(() => {
    if (!remote) return '';
    const date = new Date(remote.updatedAt);
    return Number.isNaN(date.getTime()) ? remote.updatedAt : date.toLocaleString();
  }, [remote]);

  return (
    <Screen>
      <ScreenHeader
        title="Pull Latest Data"
        subtitle="Sync creator backups"
        onBack={goBack}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.lg,
        }}>
        <InlineNotice icon="information-circle-outline">
          Only a newer creator backup can be pulled. Matching songs and singers will be updated
          from the creator copy; other local songs, lineups, and settings are kept.
        </InlineNotice>

        {loading ? (
          <View style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : empty ? (
          <InlineNotice icon="cloud-offline-outline">
            The creator has not uploaded any data backup yet.
          </InlineNotice>
        ) : remote ? (
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.lg,
                padding: spacing.lg,
                gap: spacing.md,
              },
            ]}>
            <SectionLabel>Creator backup</SectionLabel>
            <View style={{ gap: 4 }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>
                Revision #{remote.revision}
              </Text>
              <Text style={[typography.small, { color: colors.textMuted }]}>
                {dateLabel}
                {remote.songTitle ? ` · after editing “${remote.songTitle}”` : ''}
              </Text>
              <Text style={[typography.small, { color: colors.textMuted }]}>
                On this device: revision #{localRevision}
              </Text>
            </View>
            <PrimaryButton
              label={canPull ? 'Pull Latest Data' : 'Up to Date'}
              icon={canPull ? 'cloud-download-outline' : 'checkmark-circle-outline'}
              onPress={pull}
              loading={pulling}
              disabled={!canPull}
            />
          </View>
        ) : null}

        {error ? (
          <InlineNotice tone="danger" icon="alert-circle-outline">
            {error}
          </InlineNotice>
        ) : null}

        <PrimaryButton label="Check Again" onPress={load} loading={loading} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
});
