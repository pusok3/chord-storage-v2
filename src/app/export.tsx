import Constants from 'expo-constants';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SlidingTabs } from '@/components/SlidingTabs';
import { SingerPickerSheet } from '@/components/SingerPickerSheet';
import { SongPickerSheet } from '@/components/SongPickerSheet';
import { useToast } from '@/components/ToastProvider';
import {
  PrimaryButton,
  Screen,
  ScreenHeader,
  SecondaryButton,
  SectionLabel,
} from '@/components/ui';
import { createBackupZipFromLibrary } from '@/db/backup';
import { listSingers } from '@/db/singers';
import { listSongSummaries } from '@/db/songs';
import type { Singer, SongSummary } from '@/db/types';
import { shareFile, writeCacheBytes } from '@/lib/files';
import { fileStamp } from '@/lib/time';
import { useTheme } from '@/theme/ThemeProvider';
import { goBackOrHome } from '@/lib/navigation';

type Scope = 'everything' | 'selected';

export default function ExportScreen() {
  const { colors, spacing, typography, radii } = useTheme();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);
  const { showToast } = useToast();
  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [singers, setSingers] = useState<Singer[]>([]);
  const [scope, setScope] = useState<Scope>('everything');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [selectedSingerIds, setSelectedSingerIds] = useState<number[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [singerPickerOpen, setSingerPickerOpen] = useState(false);
  const [busy, setBusy] = useState<'all' | 'selected' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([listSongSummaries({}), listSingers(true)])
        .then(([songRows, singerRows]) => {
          if (!active) return;
          setSongs(songRows);
          setSingers(singerRows);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  const selectedSongs = useMemo(
    () => songs.filter((song) => selectedIds.includes(song.id)),
    [selectedIds, songs],
  );
  const selectedSingers = useMemo(
    () => singers.filter((singer) => selectedSingerIds.includes(singer.id)),
    [selectedSingerIds, singers],
  );

  const exportData = async (songIds: number[] | null, singerIds: number[] = []) => {
    const selective = songIds != null || singerIds.length > 0;
    setBusy(selective ? 'selected' : 'all');
    setMessage('Preparing your data file…');
    setFailed(false);
    try {
      const result = await createBackupZipFromLibrary(
        Constants.expoConfig?.version ?? '3.4.0',
        songIds ?? undefined,
        singerIds,
      );
      const exportedSongCount = result.document.data.songs.length;
      const exportedSingerCount = result.document.data.singers.length;
      const fileName = selective
        ? `chord-storage-export-${exportedSongCount}-songs-${exportedSingerCount}-singers-${fileStamp()}.zip`
        : `chord-storage-export-${fileStamp()}.zip`;
      const file = await writeCacheBytes(fileName, result.bytes);
      await shareFile(
        file,
        'application/zip',
        'Share Chord Storage V2 data',
        'public.zip-archive',
      );
      const missing =
        result.missingPhotoCount > 0
          ? ` ${result.missingPhotoCount} picture${result.missingPhotoCount === 1 ? '' : 's'} skipped.`
          : '';
      const text = selective
        ? `Export ready with ${exportedSongCount} song${exportedSongCount === 1 ? '' : 's'} and ${exportedSingerCount} singer${exportedSingerCount === 1 ? '' : 's'} included.${missing}`
        : `All data exported with ${result.photoCount} singer picture${result.photoCount === 1 ? '' : 's'}.${missing}`;
      setMessage(text);
      showToast(text);
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      setMessage(text);
      setFailed(true);
      showToast(text, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <ScreenHeader
        title="Export data"
        subtitle="Save or share your music library"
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
              borderWidth: StyleSheet.hairlineWidth,
              borderRadius: radii.xl,
              padding: spacing.xl,
              gap: spacing.sm,
            },
          ]}>
          <Ionicons name="share-outline" size={28} color={colors.primary} />
          <Text style={[typography.title, { color: colors.text }]}>
            Take your library with you
          </Text>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Save your songs, keys, singers, pictures, and lineups in one file. Keep it safe or
            share it with another device. Nothing leaves this phone unless you share it.
          </Text>
        </View>

        <SlidingTabs
          options={[
            { value: 'everything', label: 'Everything' },
            { value: 'selected', label: 'Selected' },
          ]}
          value={scope}
          onChange={setScope}
        />

        {scope === 'everything' ? (
          <View style={{ gap: spacing.sm }}>
            <SectionLabel>Everything</SectionLabel>
            <View
              style={[
                styles.card,
                {
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                  borderRadius: radii.md,
                  padding: spacing.lg,
                  gap: spacing.md,
                },
              ]}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>
                All {songs.length} songs and their data
              </Text>
              <Text style={[typography.small, { color: colors.textMuted }]}>
                Export every song, singer, saved key, picture, lineup, and setting.
              </Text>
              <PrimaryButton
                label="Export all data"
                icon="archive-outline"
                onPress={() => exportData(null)}
                loading={busy === 'all'}
                disabled={busy === 'selected'}
              />
            </View>
          </View>
        ) : (
          <View style={{ gap: spacing.sm }}>
            <SectionLabel>Selected songs</SectionLabel>
            <View
              style={[
                styles.card,
                {
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                  borderRadius: radii.md,
                  padding: spacing.lg,
                  gap: spacing.md,
                },
              ]}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>
                Just the songs and singers you choose
              </Text>
              <Text style={[typography.small, { color: colors.textMuted }]}>
                Pick songs, singers, or both. A selected singer brings every song with their
                saved key, plus their picture.
              </Text>
              <View style={{ gap: 4 }}>
                <Text style={[typography.smallStrong, { color: colors.text }]}>
                  {selectedSongs.length === 0
                    ? 'No songs selected'
                    : `${selectedSongs.length} song${selectedSongs.length === 1 ? '' : 's'} selected`}
                </Text>
                {selectedSongs.length > 0 ? (
                  <Text
                    numberOfLines={2}
                    style={[typography.small, { color: colors.textMuted }]}>
                    {selectedSongs.map((song) => song.title).join(' · ')}
                  </Text>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <SecondaryButton
                    label={selectedIds.length > 0 ? 'Choose more' : 'Choose songs'}
                    icon="list-outline"
                    onPress={() => setPickerOpen(true)}
                    disabled={busy != null}
                  />
                </View>
                {selectedIds.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear selected songs"
                    disabled={busy != null}
                    onPress={() => setSelectedIds([])}
                    style={({ pressed }) => [
                      styles.clearButton,
                      {
                        backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
                        borderColor: colors.border,
                        borderRadius: radii.md,
                        opacity: busy != null ? 0.5 : 1,
                      },
                    ]}>
                    <Text style={[typography.smallStrong, { color: colors.textMuted }]}>
                      Clear
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              <View
                style={{
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.border,
                  paddingTop: spacing.md,
                  gap: spacing.sm,
                }}>
                <Text style={[typography.smallStrong, { color: colors.text }]}>
                  Singers
                </Text>
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  Include singers, all their song keys, and their pictures. Choosing a singer
                  also brings every song with a saved key for them.
                </Text>
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  {selectedSingers.length === 0
                    ? 'No singers selected'
                    : `${selectedSingers.length} singer${selectedSingers.length === 1 ? '' : 's'} selected`}
                </Text>
                {selectedSingers.length > 0 ? (
                  <Text
                    numberOfLines={2}
                    style={[typography.small, { color: colors.textMuted }]}>
                    {selectedSingers.map((singer) => singer.name).join(' · ')}
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <SecondaryButton
                      label={
                        selectedSingerIds.length > 0 ? 'Choose more singers' : 'Choose singers'
                      }
                      icon="people-outline"
                      onPress={() => setSingerPickerOpen(true)}
                      disabled={busy != null}
                    />
                  </View>
                  {selectedSingerIds.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Clear selected singers"
                      disabled={busy != null}
                      onPress={() => setSelectedSingerIds([])}
                      style={({ pressed }) => [
                        styles.clearButton,
                        {
                          backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
                          borderColor: colors.border,
                          borderRadius: radii.md,
                          opacity: busy != null ? 0.5 : 1,
                        },
                      ]}>
                      <Text style={[typography.smallStrong, { color: colors.textMuted }]}>
                        Clear
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>

              <PrimaryButton
                label="Export selected"
                icon="archive-outline"
                onPress={() => exportData(selectedIds, selectedSingerIds)}
                loading={busy === 'selected'}
                disabled={
                  (selectedIds.length === 0 && selectedSingerIds.length === 0) ||
                  busy === 'all'
                }
              />
            </View>
          </View>
        )}

        {message ? (
          <Text
            style={[
              typography.small,
              { color: failed ? colors.danger : colors.success },
            ]}>
            {message}
          </Text>
        ) : null}

      </ScrollView>

      <SongPickerSheet
        visible={pickerOpen}
        songs={songs}
        existingIds={new Set(selectedIds)}
        title="Choose songs"
        subtitle="Pick songs to include in the export."
        onAdd={(ids) => {
          setSelectedIds((current) => [...new Set([...current, ...ids])]);
        }}
        onClose={() => setPickerOpen(false)}
      />

      <SingerPickerSheet
        visible={singerPickerOpen}
        singers={singers}
        existingIds={new Set(selectedSingerIds)}
        onAdd={(ids) => {
          setSelectedSingerIds((current) => [...new Set([...current, ...ids])]);
        }}
        onClose={() => setSingerPickerOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    marginTop: 4,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  clearButton: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
