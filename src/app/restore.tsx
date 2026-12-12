import Ionicons from '@expo/vector-icons/Ionicons';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useToast } from '@/components/ToastProvider';
import {
  ConfirmDialog,
  InlineNotice,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SecondaryButton,
  SectionLabel,
} from '@/components/ui';
import {
  analyzeBackupMatches,
  mergeBackup,
  mergeBackupPackage,
  type BackupImportAnalysis,
} from '@/db/merge';
import {
  MAX_BACKUP_PACKAGE_BYTES,
  parseBackupBytes,
} from '@/domain/backup/backupPackage';
import type { BackupDocument } from '@/domain/backup/backupFormat';
import { useApp } from '@/state/AppProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { goBackOrHome } from '@/lib/navigation';

type SourceKind = 'zip' | 'json';

/** Older selected exports predate the explicit scope marker. */
function isSelectiveSongExport(document: BackupDocument, fileName: string): boolean {
  return (
    document.exportScope === 'songs' ||
    (document.exportScope == null && /-\d+-songs-/.test(fileName))
  );
}

export default function RestoreScreen() {
  const { colors, spacing, typography, radii } = useTheme();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);
  const { showToast } = useToast();
  const { reloadSession } = useApp();
  const [document, setDocument] = useState<BackupDocument | null>(null);
  const [analysis, setAnalysis] = useState<BackupImportAnalysis | null>(null);
  const [sourceKind, setSourceKind] = useState<SourceKind | null>(null);
  const [pickedUri, setPickedUri] = useState<string | null>(null);
  const [photoCount, setPhotoCount] = useState(0);
  const [skippedPhotoCount, setSkippedPhotoCount] = useState(0);
  const [fileName, setFileName] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [replaceSongs, setReplaceSongs] = useState(false);
  const [replaceSingers, setReplaceSingers] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summary = useMemo(() => {
    if (!document) return null;
    const linkedLegacy = new Set(
      document.data.assignments
        .map((assignment) => assignment.legacyCurrentKeyId)
        .filter((id): id is number => id != null),
    );
    return {
      songs: document.data.songs.length,
      singers: document.data.singers.length,
      archivedSingers: document.data.singers.filter((singer) => singer.archivedAt != null).length,
      assignments: document.data.assignments.length,
      pendingLegacy: document.data.legacyCurrentKeys.filter((row) => !linkedLegacy.has(row.id))
        .length,
      photos: photoCount,
      lineups: document.data.lineups.length,
      selective: isSelectiveSongExport(document, fileName),
      appVersion: document.appVersion,
    };
  }, [document, fileName, photoCount]);

  const chooseFile = async () => {
    setLoadingFile(true);
    setError(null);
    setAnalysis(null);
    setReplaceSongs(false);
    setReplaceSingers(false);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const file = new File(asset.uri);
      if (!file.exists) throw new Error('The selected file is no longer available.');
      if (file.size > MAX_BACKUP_PACKAGE_BYTES) {
        throw new Error('This export file is too large to import.');
      }
      const parsed = await parseBackupBytes(await file.bytes());
      setDocument(parsed.document);
      setSourceKind(parsed.kind);
      setPhotoCount(parsed.photoCount);
      setSkippedPhotoCount(parsed.skippedPhotoCount);
      setPickedUri(asset.uri);
      setFileName(asset.name);
      setAnalyzing(true);
      const matches = await analyzeBackupMatches(parsed.document);
      setAnalysis(matches);
    } catch (readError) {
      setDocument(null);
      setAnalysis(null);
      setSourceKind(null);
      setPickedUri(null);
      setPhotoCount(0);
      setSkippedPhotoCount(0);
      setError(readError instanceof Error ? readError.message : String(readError));
    } finally {
      setAnalyzing(false);
      setLoadingFile(false);
    }
  };

  const runRestore = async () => {
    if (!document || !pickedUri || !analysis) return;
    setConfirmOpen(false);
    setRestoring(true);
    try {
      const parsed = await parseBackupBytes(await new File(pickedUri).bytes());
      const options = { replaceSongs, replaceSingers };
      const result =
        parsed.kind === 'zip' && parsed.package
          ? await mergeBackupPackage(parsed.package, options)
          : await mergeBackup(parsed.document, options);
      const skipped = result.skippedPhotos + result.failedPhotos;
      let pictureLine = '';
      if (result.restoredPhotos > 0) {
        pictureLine = ` ${result.restoredPhotos} singer picture${result.restoredPhotos === 1 ? '' : 's'} restored.`;
      }
      if (skipped > 0) {
        pictureLine += ` ${skipped} unavailable picture${skipped === 1 ? '' : 's'} fell back to initials.`;
      }
      await reloadSession();
      Alert.alert(
        'Import complete',
        `${result.addedSongs} song${result.addedSongs === 1 ? '' : 's'} added, ${result.updatedSongs} replaced. ${result.addedSingers} singer${result.addedSingers === 1 ? '' : 's'} added, ${result.updatedSingers} replaced. ${result.addedLineups} lineup${result.addedLineups === 1 ? '' : 's'} added. Other library data was kept.${pictureLine}`,
        [{ text: 'Open library', onPress: () => router.replace('/library') }],
      );
    } catch (restoreError) {
      showToast(
        restoreError instanceof Error ? restoreError.message : String(restoreError),
        'error',
      );
    } finally {
      setRestoring(false);
    }
  };

  const matchedSongCount = analysis?.matchedSongs.length ?? 0;
  const matchedSingerCount = analysis?.matchedSingers.length ?? 0;
  const hasMatches = matchedSongCount > 0 || matchedSingerCount > 0;
  const nothingWillChange =
    analysis != null &&
    analysis.newSongCount === 0 &&
    analysis.newSingerCount === 0 &&
    (matchedSongCount === 0 || !replaceSongs) &&
    (matchedSingerCount === 0 || !replaceSingers) &&
    summary?.lineups === 0;

  return (
    <Screen>
      <ScreenHeader
        title="Import data"
        subtitle="Add or replace only what you choose"
        onBack={goBack}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.lg,
        }}>
        <View
          style={[
            styles.hero,
            {
              backgroundColor: colors.accentSoft,
              borderColor: colors.borderStrong,
              borderRadius: radii.lg,
              padding: spacing.lg,
              gap: spacing.md,
            },
          ]}>
          <Ionicons name="shield-checkmark-outline" size={28} color={colors.primary} />
          <Text style={[typography.title, { color: colors.text }]}>Bring your library back</Text>
          <Text style={[typography.small, { color: colors.textMuted }]}>
            Importing never wipes your library. New songs and singers are added; you choose
            whether matching songs and singers should be replaced. Lineups and settings stay.
          </Text>
        </View>

        {loadingFile ? (
          <View style={{ alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm }}>
            <ActivityIndicator color={colors.accent} />
            <Text style={[typography.small, { color: colors.textMuted }]}>
              Checking your file…
            </Text>
          </View>
        ) : !document ? (
          <PrimaryButton
            label="Choose import data"
            icon="document-outline"
            onPress={chooseFile}
          />
        ) : (
          <>
            <View
              style={[
                styles.summaryCard,
                {
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                  borderRadius: radii.md,
                  padding: spacing.lg,
                  gap: spacing.md,
                },
              ]}>
              <View style={{ gap: 2 }}>
                <Text style={[typography.smallStrong, { color: colors.text }]}>{fileName}</Text>
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  {summary?.selective
                    ? 'Selected-song export'
                    : sourceKind === 'zip'
                      ? 'Export file'
                      : 'Old JSON file'}{' '}
                  · version {document.version} · app {summary?.appVersion ?? 'unknown'}
                </Text>
              </View>
              <View style={[styles.statGrid, { gap: spacing.md }]}>
                <Stat label="Songs" value={summary?.songs ?? 0} />
                <Stat label="Singers" value={summary?.singers ?? 0} />
                <Stat label="Archived singers" value={summary?.archivedSingers ?? 0} />
                <Stat label="Saved keys" value={summary?.assignments ?? 0} />
                <Stat label="Old keys to assign" value={summary?.pendingLegacy ?? 0} />
                <Stat label="Lineups" value={summary?.lineups ?? 0} />
                <Stat label="Pictures" value={summary?.photos ?? 0} />
              </View>
            </View>

            {analyzing ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <ActivityIndicator color={colors.accent} />
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  Checking what already exists…
                </Text>
              </View>
            ) : analysis ? (
              <View
                style={[
                  styles.summaryCard,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    borderRadius: radii.md,
                    padding: spacing.lg,
                    gap: spacing.md,
                  },
                ]}>
                <Text style={[typography.smallStrong, { color: colors.text }]}>
                  Import behavior
                </Text>
                {matchedSongCount > 0 ? (
                  <ToggleRow
                    title={`Replace ${matchedSongCount} existing song${matchedSongCount === 1 ? '' : 's'}`}
                    subtitle={`${analysis.matchedSongs
                      .slice(0, 3)
                      .map((song) => song.title)
                      .join(' · ')}${matchedSongCount > 3 ? '…' : ''}`}
                    value={replaceSongs}
                    onChange={setReplaceSongs}
                  />
                ) : null}
                {matchedSingerCount > 0 ? (
                  <ToggleRow
                    title={`Replace ${matchedSingerCount} existing singer${matchedSingerCount === 1 ? '' : 's'}`}
                    subtitle={`${analysis.matchedSingers
                      .slice(0, 3)
                      .map((singer) => singer.name)
                      .join(' · ')}${matchedSingerCount > 3 ? '…' : ''}`}
                    value={replaceSingers}
                    onChange={setReplaceSingers}
                  />
                ) : null}
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  {analysis.newSongCount} new song
                  {analysis.newSongCount === 1 ? '' : 's'} and {analysis.newSingerCount} new
                  singer{analysis.newSingerCount === 1 ? '' : 's'} will be added automatically.
                  {!hasMatches ? ' No existing items match this file.' : ''}
                </Text>
              </View>
            ) : null}

            {skippedPhotoCount > 0 ? (
              <InlineNotice tone="warning" icon="warning-outline">
                {skippedPhotoCount} picture{skippedPhotoCount === 1 ? '' : 's'} in this file
                {skippedPhotoCount === 1 ? ' is' : ' are'} missing or unreadable. Those singers
                will use their initials instead.
              </InlineNotice>
            ) : null}

            <InlineNotice tone="warning" icon="warning-outline">
              Nothing is deleted from your current library. Matches are kept unless you enable
              their replacement toggle. New lineups may be added, but existing lineups and all
              settings stay.
            </InlineNotice>

            <SectionLabel>Import actions</SectionLabel>
            <PrimaryButton
              label="Import data"
              icon="download-outline"
              onPress={() => setConfirmOpen(true)}
              loading={restoring}
              disabled={analyzing || !analysis || nothingWillChange}
            />
            {nothingWillChange ? (
              <Text style={[typography.small, { color: colors.textMuted }]}>
                Nothing would change with these choices. Enable a replacement toggle or choose
                another file.
              </Text>
            ) : null}
            <SecondaryButton label="Choose another file" onPress={chooseFile} />
          </>
        )}

        {error ? (
          <InlineNotice tone="danger" icon="alert-circle-outline">
            {error}
          </InlineNotice>
        ) : null}
      </ScrollView>

      <ConfirmDialog
        visible={confirmOpen}
        title="Import data?"
        message={`${analysis?.newSongCount ?? 0} new song${(analysis?.newSongCount ?? 0) === 1 ? '' : 's'} will be added. ${
          matchedSongCount > 0
            ? replaceSongs
              ? `${matchedSongCount} existing song${matchedSongCount === 1 ? '' : 's'} will be replaced.`
              : `${matchedSongCount} existing song${matchedSongCount === 1 ? '' : 's'} will be kept.`
            : ''
        } ${
          matchedSingerCount > 0
            ? replaceSingers
              ? `${matchedSingerCount} existing singer${matchedSingerCount === 1 ? '' : 's'} will be replaced.`
              : `${matchedSingerCount} existing singer${matchedSingerCount === 1 ? '' : 's'} will be kept.`
            : ''
        } Your other songs, singers, lineups, and settings are not deleted.`}
        confirmLabel="Import data"
        destructive={replaceSongs || replaceSingers}
        onConfirm={runRestore}
        onCancel={() => setConfirmOpen(false)}
      />
    </Screen>
  );
}

function ToggleRow({
  title,
  subtitle,
  value,
  onChange,
}: {
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.smallStrong, { color: colors.text }]}>{title}</Text>
        <Text style={[typography.small, { color: colors.textMuted }]}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.surfaceMuted, true: colors.accentSoft }}
        thumbColor={value ? colors.primary : colors.textSubtle}
        accessibilityLabel={title}
      />
    </View>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  const { colors, typography } = useTheme();
  return (
    <View style={{ minWidth: 96, flexGrow: 1, gap: 1 }}>
      <Text style={[typography.caption, { color: colors.textSubtle }]}>{label.toUpperCase()}</Text>
      <Text style={[typography.heading, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
  },
  summaryCard: {
    borderWidth: 1,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
