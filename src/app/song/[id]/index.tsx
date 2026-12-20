import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ChordChart } from '@/components/ChordChart';
import { SingerSongDetailScreen } from '@/components/SingerScreens';
import { SlidingTabs } from '@/components/SlidingTabs';
import { SingerAvatar } from '@/components/SingerAvatar';
import { useToast } from '@/components/ToastProvider';
import {
  ConfirmDialog,
  EmptyState,
  IconButton,
  InlineNotice,
  KeyPickerSheet,
  Screen,
  ScreenHeader,
  SectionLabel,
  SecondaryButton,
} from '@/components/ui';
import {
  assignSingerKey,
  clearSingerKey,
  getSong,
  listSongSingerRows,
} from '@/db/songs';
import { listLineupSingerIdsForSong } from '@/db/lineups';
import { getCreatorTag, type CreatorTag } from '@/db/creatorPatches';
import type { Song, SingerKeyRow } from '@/db/types';
import { SHARP_KEYS, type KeyName } from '@/domain/music/notes';
import { transposeChordText } from '@/domain/music/chords';
import { normalizeTimeSignature } from '@/domain/song/timeSignature';
import { useTheme } from '@/theme/ThemeProvider';
import { goBackOrHome } from '@/lib/navigation';
import { syncCreatorPatchAfterSave } from '@/lib/creatorPatchSync';
import { useApp } from '@/state/AppProvider';

const SECTION_DEFS = [
  { key: 'intro', label: 'Intro' },
  { key: 'verse', label: 'Verse' },
  { key: 'preChorus', label: 'Pre-chorus' },
  { key: 'chorus', label: 'Chorus' },
  { key: 'instrumental', label: 'Instrumental' },
  { key: 'bridge', label: 'Bridge' },
  { key: 'outro', label: 'Outro' },
] as const;

export default function SongDetailScreen() {
  const { appMode } = useApp();
  if (appMode === 'singer') return <SingerSongDetailScreen />;
  return <MusicianSongDetailScreen />;
}

function MusicianSongDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const songId = Number(id);
  const { colors, spacing, typography, radii } = useTheme();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);
  const { showToast } = useToast();
  const { appMode } = useApp();
  const [song, setSong] = useState<Song | null>(null);
  const [activeRows, setActiveRows] = useState<SingerKeyRow[]>([]);
  const [archivedRows, setArchivedRows] = useState<SingerKeyRow[]>([]);
  const [lineupActiveIds, setLineupActiveIds] = useState<Set<number>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [numbersMode, setNumbersMode] = useState(false);
  const [pickerSinger, setPickerSinger] = useState<SingerKeyRow | null>(null);
  const [pendingClear, setPendingClear] = useState<SingerKeyRow | null>(null);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [displayKey, setDisplayKey] = useState<KeyName>('C');
  const [creatorTag, setCreatorTag] = useState<CreatorTag | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const loadedSong = await getSong(songId);
      if (!loadedSong) {
        setError('Song not found.');
        setSong(null);
        return;
      }
      const [rows, activeIds, tag] = await Promise.all([
        listSongSingerRows(songId),
        listLineupSingerIdsForSong(songId),
        getCreatorTag(songId, appMode ?? 'musician'),
      ]);
      setSong(loadedSong);
      setCreatorTag(tag);
      setDisplayKey(loadedSong.originalKey);
      setActiveRows(rows.active);
      setArchivedRows(rows.archived);
      setLineupActiveIds(activeIds);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoading(false);
    }
  }, [appMode, songId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const originalKey: KeyName = song?.originalKey ?? 'C';

  const changeKey = (direction: number) => {
    const index = SHARP_KEYS.indexOf(displayKey);
    const next = (index + direction + SHARP_KEYS.length) % SHARP_KEYS.length;
    setDisplayKey(SHARP_KEYS[next]);
  };

  const transposedSections = useMemo(() => {
    if (!song) return [];
    return SECTION_DEFS.map((section) => ({
      ...section,
      text: transposeChordText(song[section.key], song.originalKey, displayKey),
    })).filter((section) => section.text.trim().length > 0);
  }, [displayKey, song]);

  if (loading && !song) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </Screen>
    );
  }

  if (!song) {
    return (
      <Screen>
        <ScreenHeader title="Song" onBack={goBack} />
        <View style={{ padding: spacing.lg, flex: 1, justifyContent: 'center' }}>
          <EmptyState title="Song unavailable" body={error ?? 'This song could not be loaded.'} />
          <SecondaryButton label="Go back" onPress={goBack} />
        </View>
      </Screen>
    );
  }

  const setSingerKey = async (singer: SingerKeyRow, key: KeyName) => {
    try {
      await assignSingerKey(song.id, singer.singerId, key);
      try {
        const synced = await syncCreatorPatchAfterSave(
          Constants.expoConfig?.version ?? '3.8.6',
          song.id,
          { title: song.title, artist: song.artist },
        );
        showToast(
          synced
            ? `Key assigned to ${singer.singerName}. Creator patch #${synced.patch} uploaded.`
            : `Key assigned to ${singer.singerName}.`,
        );
      } catch (syncError) {
        showToast(
          `Key assigned, but creator patch upload failed: ${
            syncError instanceof Error ? syncError.message : String(syncError)
          }`,
          'error',
        );
      }
      await load();
    } catch (assignError) {
      showToast(assignError instanceof Error ? assignError.message : String(assignError), 'error');
    }
  };

  const clearKey = async (singer: SingerKeyRow) => {
    try {
      await clearSingerKey(song.id, singer.singerId);
      setPendingClear(null);
      try {
        const synced = await syncCreatorPatchAfterSave(
          Constants.expoConfig?.version ?? '3.8.6',
          song.id,
          { title: song.title, artist: song.artist },
        );
        showToast(
          synced
            ? `Key cleared for ${singer.singerName}. Creator patch #${synced.patch} uploaded.`
            : `Key cleared for ${singer.singerName}.`,
        );
      } catch (syncError) {
        showToast(
          `Key cleared, but creator patch upload failed: ${
            syncError instanceof Error ? syncError.message : String(syncError)
          }`,
          'error',
        );
      }
      await load();
    } catch (clearError) {
      showToast(clearError instanceof Error ? clearError.message : String(clearError), 'error');
    }
  };

  const previewing = displayKey !== originalKey;

  return (
    <Screen>
      <ScreenHeader
        title={song.title}
        subtitle={song.artist || 'Unknown artist'}
        onBack={goBack}
        right={
          <IconButton
            name="create-outline"
            accessibilityLabel="Edit song"
            onPress={() =>
              router.push({ pathname: '/song/[id]/edit', params: { id: String(song.id) } })
            }
          />
        }
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.lg,
        }}>
        <View style={{ gap: spacing.sm }}>
          <SectionLabel>Song info</SectionLabel>
          <View
            style={[
              styles.infoCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.md,
                padding: spacing.lg,
                gap: spacing.lg,
              },
            ]}>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <InfoStat label="BPM" value={song.bpm ? String(song.bpm) : '—'} />
              <InfoStat label="Time" value={normalizeTimeSignature(song.timeSignature)} />
              <InfoStat label="Original key" value={song.originalKey} />
            </View>
            {creatorTag ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Ionicons
                  name="checkmark-circle"
                  size={15}
                  color={creatorTag.locallyEdited ? colors.warning : colors.accent}
                />
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  Creator verified
                  {creatorTag.locallyEdited ? ' · edited locally' : ''}
                </Text>
              </View>
            ) : null}
            <View
              style={{
                height: StyleSheet.hairlineWidth,
                backgroundColor: colors.border,
              }}
            />
            <View
              style={[
                styles.keyControls,
                { gap: spacing.md, justifyContent: 'center' },
              ]}>
              <IconButton
                name="chevron-back"
                accessibilityLabel="Previous preview key"
                onPress={() => changeKey(-1)}
              />
              <View
                style={[
                  styles.bigKey,
                  {
                    backgroundColor: colors.primary,
                    borderRadius: radii.md,
                    paddingHorizontal: spacing.xl,
                    paddingVertical: spacing.md,
                  },
                ]}>
                <Text style={[typography.caption, { color: colors.onPrimary, opacity: 0.7 }]}>
                  {previewing ? 'PREVIEW' : 'KEY'}
                </Text>
                <Text style={[typography.title, { color: colors.onPrimary }]}>
                  {displayKey}
                </Text>
              </View>
              <IconButton
                name="chevron-forward"
                accessibilityLabel="Next preview key"
                onPress={() => changeKey(1)}
              />
            </View>
            {previewing ? (
              <>
                <Pressable
                  onPress={() => setDisplayKey(originalKey)}
                  style={[
                    styles.resetPill,
                    { borderColor: colors.borderStrong, borderRadius: 999, alignSelf: 'center' },
                  ]}>
                  <Text style={[typography.caption, { color: colors.accent }]}>
                    RESET TO ORIGINAL
                  </Text>
                </Pressable>
                <Text
                  style={[
                    typography.small,
                    { color: colors.textSubtle, fontStyle: 'italic', textAlign: 'center' },
                  ]}>
                  Preview only. The original key and your saved keys stay the same.
                </Text>
              </>
            ) : null}
          </View>
        </View>

        <View style={{ gap: spacing.sm }}>
          <View style={styles.sectionHeader}>
            <SectionLabel>Chord chart</SectionLabel>
            <SlidingTabs
              options={[
                { value: 'chords', label: 'Chords' },
                { value: 'numbers', label: 'Numbers' },
              ]}
              value={numbersMode ? 'numbers' : 'chords'}
              onChange={(mode) => setNumbersMode(mode === 'numbers')}
              style={{ width: 150 }}
            />
          </View>

          <InlineNotice icon="information-circle-outline">
            This view is for testing the singer&apos;s key. To edit the song&apos;s chords, tap
            the edit icon in the top right. Long-press a chord section to copy it.
          </InlineNotice>

          {transposedSections.length === 0 ? (
            <InlineNotice icon="document-text-outline">
              This song has no chord chart sections yet. Use Edit to add chords.
            </InlineNotice>
          ) : (
            transposedSections.map((section) => (
              <Pressable
                key={section.key}
                accessibilityRole="button"
                accessibilityLabel={`Copy ${section.label} chords`}
                accessibilityHint="Long press to copy this section's chords."
                delayLongPress={350}
                onLongPress={async () => {
                  try {
                    await Clipboard.setStringAsync(section.text);
                    showToast(`${section.label} chords copied.`);
                  } catch {
                    showToast('Could not copy the chords.', 'error');
                  }
                }}
                style={({ pressed }) => [
                  styles.chartCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderRadius: radii.md,
                    padding: spacing.lg,
                    gap: spacing.sm,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}>
                <Text
                  style={[
                    typography.caption,
                    { color: colors.textMuted, textTransform: 'uppercase' },
                  ]}>
                  {section.label}
                </Text>
                <ChordChart
                  text={section.text}
                  chartKey={displayKey}
                  numbersMode={numbersMode}
                />
              </Pressable>
            ))
          )}
        </View>

        <View style={{ gap: spacing.sm }}>
          <SectionLabel
            right={
              <Pressable onPress={() => router.push('/singers')}>
                <Text style={[typography.small, { color: colors.accent, fontWeight: '600' }]}>
                  Manage singers
                </Text>
              </Pressable>
            }>
            Singer keys · {activeRows.length} singers
          </SectionLabel>
          <Text style={[typography.small, { color: colors.textMuted, fontStyle: 'italic' }]}>
            Tap a singer to save or change their key.
          </Text>

          {activeRows.length === 0 ? (
            <InlineNotice icon="people-outline">
              No singers yet. Add singers to save a key for each person.
            </InlineNotice>
          ) : (
            <View
              style={[
                styles.singerPanel,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radii.md,
                },
              ]}>
              {activeRows.map((row, index) => {
                const inLineup = lineupActiveIds.has(row.singerId);
                return (
                  <Pressable
                    key={row.singerId}
                    onPress={() => setPickerSinger(row)}
                    style={({ pressed }) => [
                      styles.singerRow,
                      {
                        borderTopColor: colors.border,
                        borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                        backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
                        padding: spacing.md,
                        gap: spacing.md,
                      },
                    ]}>
                    <SingerAvatar
                      singer={{ name: row.singerName, photoPath: row.singerPhotoPath }}
                      size={32}
                      selected={inLineup}
                    />
                    <View style={{ flex: 1, gap: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={[typography.smallStrong, { color: colors.text }]}>
                          {row.singerName}
                        </Text>
                        {inLineup ? (
                          <Text style={[typography.caption, { color: colors.accent }]}>
                            ACTIVE
                          </Text>
                        ) : null}
                      </View>
                      <Text style={[typography.small, { color: colors.textMuted }]}>
                        {row.assignedKey ? `Key ${row.assignedKey}` : 'Unassigned'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.compactKey,
                        {
                          borderColor: row.assignedKey ? colors.borderStrong : colors.border,
                          backgroundColor: row.assignedKey
                            ? colors.accentSoft
                            : colors.surfaceMuted,
                          borderRadius: radii.sm,
                        },
                      ]}>
                      <Text
                        style={[
                          typography.smallStrong,
                          {
                            color: row.assignedKey ? colors.accent : colors.textSubtle,
                            fontVariant: ['tabular-nums'],
                          },
                        ]}>
                        {row.assignedKey ?? '—'}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {archivedRows.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Pressable
                onPress={() => setArchivedOpen((open) => !open)}
                style={[styles.archiveToggle, { borderColor: colors.border }]}>
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  Archived singers ({archivedRows.length})
                </Text>
                <Ionicons
                  name={archivedOpen ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={colors.textMuted}
                />
              </Pressable>
              {archivedOpen
                ? archivedRows.map((row) => (
                    <View
                      key={row.singerId}
                      style={[
                        styles.archivedRow,
                        {
                          borderColor: colors.border,
                          borderRadius: radii.sm,
                          backgroundColor: colors.surfaceMuted,
                          padding: spacing.md,
                        },
                      ]}>
                      <SingerAvatar
                        singer={{ name: row.singerName, photoPath: row.singerPhotoPath }}
                        size={28}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={[typography.smallStrong, { color: colors.textMuted }]}>
                          {row.singerName} · archived
                        </Text>
                        <Text style={[typography.small, { color: colors.textSubtle }]}>
                          Key {row.assignedKey ?? '—'} · restore to edit
                        </Text>
                      </View>
                      <Ionicons name="lock-closed-outline" size={15} color={colors.textSubtle} />
                    </View>
                  ))
                : null}
            </View>
          ) : null}
        </View>

      </ScrollView>

      <KeyPickerSheet
        visible={pickerSinger != null}
        title={`${pickerSinger?.singerName ?? 'Singer'} key`}
        selected={pickerSinger?.assignedKey ?? null}
        allowClear
        clearLabel="Clear saved key"
        onSelect={(key) => {
          if (!pickerSinger) return;
          if (key == null) {
            if (pickerSinger.assignedKey) setPendingClear(pickerSinger);
            return;
          }
          setSingerKey(pickerSinger, key);
        }}
        onClose={() => setPickerSinger(null)}
      />

      <ConfirmDialog
        visible={pendingClear != null}
        title={`Clear ${pendingClear?.singerName ?? 'this singer'}'s key?`}
        message="This only clears this singer's saved key. The song, its Original Key, and every other singer's key stay the same."
        confirmLabel="Clear key"
        destructive
        onConfirm={() => {
          if (pendingClear) clearKey(pendingClear);
        }}
        onCancel={() => setPendingClear(null)}
      />

    </Screen>
  );
}

function InfoStat({ label, value }: { label: string; value: string }) {
  const { colors, typography } = useTheme();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[typography.caption, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[typography.bodyStrong, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyCard: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  infoCard: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  creatorLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  keyControls: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  bigKey: {
    minWidth: 92,
    alignItems: 'center',
  },
  resetPill: {
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  missingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.2)',
    paddingTop: 12,
  },
  assignButton: {
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  segmented: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 10,
    padding: 3,
    gap: 2,
  },
  segment: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chartCard: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  singerPanel: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  singerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  singerAvatar: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactKey: {
    minWidth: 40,
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderWidth: 1,
  },
  archiveToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  archivedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
