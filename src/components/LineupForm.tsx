import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { DatePickerSheet } from '@/components/DatePickerSheet';
import { SingerAvatar } from '@/components/SingerAvatar';
import { SingerChoiceSheet } from '@/components/SingerChoiceSheet';
import { SongPickerSheet } from '@/components/SongPickerSheet';
import { useToast } from '@/components/ToastProvider';
import {
  DangerButton,
  InlineNotice,
  KeyPickerSheet,
  PrimaryButton,
  ScreenHeader,
  SectionLabel,
} from '@/components/ui';
import {
  assignSingerKey,
  listSongSummaries,
} from '@/db/songs';
import { listSingers } from '@/db/singers';
import {
  getLeaderKeyLookup,
  listLineupDates,
  type Lineup,
  type LineupInput,
  type LineupSongInput,
  type LeadershipMode,
} from '@/db/lineups';
import type { Singer, SongSummary } from '@/db/types';
import type { KeyName } from '@/domain/music/notes';
import { formatLongDate, nextAvailableSundayDateString } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';
import { useApp } from '@/state/AppProvider';

type FormSong = {
  songId: number;
  title: string;
  artist: string;
  originalKey: string;
  hasLyrics: boolean;
  leaderId: number | null;
};

type SingerPicker =
  | { type: 'single' }
  | { type: 'song'; songId: number }
  | null;

type KeyTarget = {
  songId: number;
  leaderId: number;
  leaderName: string;
  songTitle: string;
};

function toInitialSongs(initial: Lineup | undefined): FormSong[] {
  return (initial?.songs ?? []).map((song) => ({
    songId: song.songId,
    title: song.title,
    artist: song.artist,
    originalKey: song.originalKey,
    hasLyrics: song.hasLyrics,
    leaderId: song.storedLeaderId,
  }));
}

export function LineupForm({
  mode,
  initial,
  activeSingers,
  onCancel,
  onSave,
  onRequestDelete,
  startWithSongPicker = false,
}: {
  mode: 'create' | 'edit';
  initial?: Lineup;
  activeSingers: Singer[];
  onCancel: () => void;
  onSave: (input: LineupInput) => Promise<void>;
  onRequestDelete?: () => void;
  startWithSongPicker?: boolean;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const { appMode } = useApp();
  const hideKeys = appMode === 'singer';
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const [date, setDate] = useState<string | null>(initial?.date ?? null);
  const [leadershipMode, setLeadershipMode] = useState<LeadershipMode>(
    initial?.mode ?? 'single',
  );
  const [singleLeaderId, setSingleLeaderId] = useState<number | null>(
    initial?.singleLeader?.id ?? null,
  );
  const [songs, setSongs] = useState<FormSong[]>(() => toInitialSongs(initial));
  const [allSingers, setAllSingers] = useState<Singer[]>(activeSingers);
  const [songOptions, setSongOptions] = useState<SongSummary[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [keys, setKeys] = useState<Record<number, Record<number, KeyName>>>({});
  const [keyVersion, setKeyVersion] = useState(0);
  const [dateOpen, setDateOpen] = useState(false);
  const [picker, setPicker] = useState<SingerPicker>(null);
  const [songPickerOpen, setSongPickerOpen] = useState(false);
  const autoOpenedSongPicker = useRef(false);
  const [keyTarget, setKeyTarget] = useState<KeyTarget | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [singers, options, lineupDates] = await Promise.all([
          listSingers(true),
          listSongSummaries({ sort: 'title' }),
          listLineupDates(),
        ]);
        if (cancelled) return;
        setAllSingers(singers);
        setSongOptions(options);
        if (mode === 'create' && !initial) {
          setDate((current) => current ?? nextAvailableSundayDateString(lineupDates));
        }
        if (startWithSongPicker && !autoOpenedSongPicker.current) {
          autoOpenedSongPicker.current = true;
          setSongPickerOpen(true);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : String(loadError));
        }
      } finally {
        if (!cancelled) setOptionsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initial, mode, startWithSongPicker]);

  const singerById = useMemo(
    () => new Map(allSingers.map((singer) => [singer.id, singer])),
    [allSingers],
  );
  const singleLeader = singleLeaderId != null ? singerById.get(singleLeaderId) ?? null : null;

  const effectiveLeaderId = useCallback(
    (song: FormSong): number | null =>
      leadershipMode === 'single' ? singleLeaderId : song.leaderId,
    [leadershipMode, singleLeaderId],
  );

  const missingLeaderCount = useMemo(() => {
    if (leadershipMode === 'single') return singleLeaderId == null ? 1 : 0;
    return songs.filter((song) => song.leaderId == null).length;
  }, [leadershipMode, singleLeaderId, songs]);

  const missingKeyCount = useMemo(
    () =>
      hideKeys
        ? 0
        : songs.filter((song) => {
            const leaderId = effectiveLeaderId(song);
            return leaderId != null && keys[song.songId]?.[leaderId] == null;
          }).length,
    [effectiveLeaderId, hideKeys, keys, songs],
  );

  const missingLyricsCount = useMemo(
    () => (hideKeys ? songs.filter((song) => !song.hasLyrics).length : 0),
    [hideKeys, songs],
  );

  const ready =
    date != null &&
    songs.length > 0 &&
    missingLeaderCount === 0 &&
    (hideKeys ? missingLyricsCount === 0 : missingKeyCount === 0);

  const songIdsKey = useMemo(() => songs.map((song) => song.songId).join(','), [songs]);
  const leaderIdsKey = useMemo(() => {
    if (leadershipMode === 'single') return singleLeaderId == null ? '' : String(singleLeaderId);
    return songs
      .map((song) => song.leaderId)
      .filter((id): id is number => id != null)
      .sort((a, b) => a - b)
      .join(',');
  }, [leadershipMode, singleLeaderId, songs]);

  useEffect(() => {
    if (hideKeys) return;
    let cancelled = false;
    const songIds = songIdsKey ? songIdsKey.split(',').map(Number) : [];
    const leaderIds = leaderIdsKey ? leaderIdsKey.split(',').map(Number) : [];
    getLeaderKeyLookup(songIds, leaderIds)
      .then((lookup) => {
        if (!cancelled) setKeys(lookup);
      })
      .catch((lookupError) => {
        if (!cancelled) {
          setError(lookupError instanceof Error ? lookupError.message : String(lookupError));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [hideKeys, keyVersion, leaderIdsKey, songIdsKey]);

  const switchMode = (next: LeadershipMode) => {
    if (next === leadershipMode) return;
    setLeadershipMode(next);
    if (next === 'multiple' && singleLeaderId != null) {
      // Start each unassigned song with the current single leader, while
      // retaining any per-song suggestions that already exist.
      setSongs((current) =>
        current.map((song) =>
          song.leaderId == null ? { ...song, leaderId: singleLeaderId } : song,
        ),
      );
    }
  };

  const addSongs = (ids: number[]) => {
    setSongs((current) => {
      const existing = new Set(current.map((song) => song.songId));
      const additions = ids
        .filter((id) => !existing.has(id))
        .map((id) => songOptions.find((song) => song.id === id))
        .filter((song): song is SongSummary => song != null)
        .map((song) => ({
          songId: song.id,
          title: song.title,
          artist: song.artist,
          originalKey: song.originalKey,
          hasLyrics: song.hasLyrics ?? false,
          leaderId: leadershipMode === 'single' ? singleLeaderId : null,
        }));
      return [...current, ...additions];
    });
  };

  const moveSong = (index: number, direction: number) => {
    setSongs((current) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  };

  const removeSong = (songId: number) => {
    setSongs((current) => current.filter((song) => song.songId !== songId));
  };

  const save = async () => {
    if (!date) {
      setError('Choose a date for this lineup.');
      return;
    }
    if (leadershipMode === 'single' && singleLeaderId == null) {
      setError('Choose the singer who leads this lineup.');
      return;
    }
    const songInputs: LineupSongInput[] = songs.map((song) => ({
      songId: song.songId,
      leaderId: song.leaderId,
    }));
    setSaving(true);
    setError(null);
    try {
      await onSave({
        date,
        mode: leadershipMode,
        leaderId: leadershipMode === 'single' ? singleLeaderId : null,
        songs: songInputs,
      });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setSaving(false);
    }
  };

  const setSongLeader = (songId: number, singer: Singer | null) => {
    setSongs((current) =>
      current.map((song) =>
        song.songId === songId ? { ...song, leaderId: singer?.id ?? null } : song,
      ),
    );
  };

  const assignKey = async (key: KeyName) => {
    if (!keyTarget) return;
    try {
      await assignSingerKey(keyTarget.songId, keyTarget.leaderId, key);
      setKeyTarget(null);
      setKeyVersion((value) => value + 1);
      showToast(`Saved ${key} for ${keyTarget.leaderName}.`);
    } catch (keyError) {
      showToast(keyError instanceof Error ? keyError.message : String(keyError), 'error');
    }
  };

  const pickerTitle =
    picker?.type === 'single'
      ? 'Song leader'
      : picker?.type === 'song'
        ? 'Singer for this song'
        : 'Choose singer';
  const pickerSelected =
    picker?.type === 'single'
      ? singleLeaderId
      : picker?.type === 'song'
        ? songs.find((song) => song.songId === picker.songId)?.leaderId ?? null
        : null;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title={mode === 'edit' ? 'Edit lineup' : 'New lineup'}
        subtitle={date ? formatLongDate(date) : 'Choose a date and song leaders'}
        onBack={onCancel}
        right={
          <PrimaryButton
            label="Save"
            onPress={save}
            loading={saving}
            disabled={!date || (leadershipMode === 'single' && singleLeaderId == null)}
            style={{ minHeight: 40, paddingHorizontal: 14 }}
          />
        }
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.xxxl,
          gap: spacing.lg,
        }}>
        {error ? (
          <InlineNotice tone="danger" icon="alert-circle-outline">
            {error}
          </InlineNotice>
        ) : null}

        <View style={{ gap: spacing.md }}>
          <SectionLabel>Date &amp; song leads</SectionLabel>
          <Pressable
            accessibilityRole="button"
            onPress={() => setDateOpen(true)}
            style={({ pressed }) => [
              styles.dateRow,
              {
                backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
                borderColor: date ? colors.border : colors.secondary,
                borderRadius: radii.md,
                padding: spacing.md,
                gap: spacing.md,
              },
            ]}>
            <View
              style={[
                styles.iconBox,
                { backgroundColor: colors.accentSoft, borderRadius: radii.sm },
              ]}>
              <Ionicons name="calendar-outline" size={19} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text style={[typography.caption, { color: colors.textMuted }]}>DATE</Text>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>
                {date ? formatLongDate(date) : 'Choose a date'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} />
          </Pressable>

          <View style={[styles.modeRow, { gap: spacing.sm }]}>
            {(
              [
                {
                  value: 'single' as const,
                  icon: 'person-outline' as const,
                  label: 'Single Song Lead',
                  hint: 'One singer leads every song.',
                },
                {
                  value: 'multiple' as const,
                  icon: 'people-outline' as const,
                  label: 'Multiple Song Leads',
                  hint: 'Choose a singer for each song.',
                },
              ]
            ).map((option) => {
              const active = leadershipMode === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => switchMode(option.value)}
                  style={({ pressed }) => [
                    styles.modeCard,
                    {
                      backgroundColor: active
                        ? colors.accentSoft
                        : pressed
                          ? colors.surfaceMuted
                          : colors.surface,
                      borderColor: active ? colors.secondary : colors.border,
                      borderRadius: radii.md,
                      padding: spacing.md,
                      gap: 4,
                    },
                  ]}>
                  <Ionicons
                    name={option.icon}
                    size={19}
                    color={active ? colors.primary : colors.textMuted}
                  />
                  <Text
                    style={[
                      typography.smallStrong,
                      { color: active ? colors.accent : colors.text },
                    ]}>
                    {option.label}
                  </Text>
                  <Text style={[typography.small, { color: colors.textMuted, lineHeight: 17 }]}>
                    {option.hint}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {leadershipMode === 'single' ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setPicker({ type: 'single' })}
              style={({ pressed }) => [
                styles.leaderRow,
                {
                  backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
                  borderColor: singleLeader ? colors.border : colors.secondary,
                  borderRadius: radii.md,
                  padding: spacing.md,
                  gap: spacing.md,
                },
              ]}>
              {singleLeader ? (
                <SingerAvatar singer={singleLeader} size={36} />
              ) : (
                <View
                  style={[
                    styles.avatarPlaceholder,
                    { backgroundColor: colors.accentSoft, borderRadius: 999 },
                  ]}>
                  <Ionicons name="person-outline" size={19} color={colors.primary} />
                </View>
              )}
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={[typography.caption, { color: colors.textMuted }]}>SONG LEADER</Text>
                <Text style={[typography.bodyStrong, { color: colors.text }]}>
                  {singleLeader?.name ?? 'Choose a singer'}
                </Text>
                {singleLeader?.archivedAt ? (
                  <Text style={[typography.small, { color: colors.danger }]}>
                    Archived · kept for this lineup
                  </Text>
                ) : null}
              </View>
              <Text style={[typography.smallStrong, { color: colors.accent }]}>Change</Text>
            </Pressable>
          ) : (
            <InlineNotice icon="people-outline">
              Each song has its own singer. Choose someone on each song below; the same singer
              can lead more than one song.
            </InlineNotice>
          )}

          {activeSingers.length === 0 ? (
            <InlineNotice tone="warning" icon="warning-outline">
              {hideKeys
                ? 'No singers are available yet. Pull the latest data in Settings, then come back to finish this lineup.'
                : 'No singers are available. Add a singer in Singers, then come back to finish this lineup.'}
            </InlineNotice>
          ) : null}
        </View>

        <View
          style={[
            styles.readyCard,
            {
              backgroundColor: ready ? colors.successSoft : colors.surfaceMuted,
              borderColor: ready ? colors.success : colors.border,
              borderRadius: radii.md,
              padding: spacing.md,
              gap: spacing.sm,
            },
          ]}>
          <Ionicons
            name={ready ? 'checkmark-circle-outline' : 'information-circle-outline'}
            size={18}
            color={ready ? colors.success : colors.textMuted}
          />
          <Text
            style={[
              typography.small,
              { color: ready ? colors.success : colors.textMuted, flex: 1 },
            ]}>
            {ready
              ? 'Everything is set for this lineup.'
              : !date
                ? 'Choose a date for this lineup.'
                : !songs.length
                ? 'Add songs to start building this lineup.'
                : leadershipMode === 'single' && singleLeaderId == null
                  ? 'Choose one song leader for the whole lineup.'
                  : missingLeaderCount > 0
                    ? `${missingLeaderCount} song${
                        missingLeaderCount === 1 ? '' : 's'
                      } still need a singer. You can save now and finish later.`
                    : hideKeys
                      ? `${missingLyricsCount} song${
                          missingLyricsCount === 1 ? '' : 's'
                        } still need lyrics. Add them from the Library.`
                      : `${missingKeyCount} saved key${
                          missingKeyCount === 1 ? '' : 's'
                        } missing. Set the singer’s key or save and finish later.`}
          </Text>
        </View>

        <View style={{ gap: spacing.md }}>
          <SectionLabel
            right={
              <Pressable
                accessibilityRole="button"
                onPress={() => setSongPickerOpen(true)}
                hitSlop={8}>
                <Text style={[typography.smallStrong, { color: colors.accent }]}>
                  + Add songs
                </Text>
              </Pressable>
            }>
            Songs · {songs.length}
          </SectionLabel>

          {optionsLoading ? (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : songs.length === 0 ? (
            <Pressable
              onPress={() => setSongPickerOpen(true)}
              style={({ pressed }) => [
                styles.addSongsEmpty,
                {
                  borderColor: colors.borderStrong,
                  backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
                  borderRadius: radii.md,
                  padding: spacing.xl,
                  gap: spacing.sm,
                },
              ]}>
              <Ionicons name="musical-notes-outline" size={24} color={colors.textMuted} />
              <Text style={[typography.bodyStrong, { color: colors.text }]}>Add songs</Text>
              <Text style={[typography.small, { color: colors.textMuted, textAlign: 'center' }]}>
                Choose songs from your library for this date.
              </Text>
            </Pressable>
          ) : (
            songs.map((song, index) => {
              const leaderId = effectiveLeaderId(song);
              const leader = leaderId != null ? singerById.get(leaderId) ?? null : null;
              const assignedKey = leaderId != null ? keys[song.songId]?.[leaderId] ?? null : null;
              const missingLeader = leaderId == null;
              const missingKey = !missingLeader && assignedKey == null;
              return (
                <View
                  key={song.songId}
                  style={[
                    styles.songCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderRadius: radii.md,
                      padding: spacing.md,
                      gap: spacing.sm,
                    },
                  ]}>
                  <View style={[styles.songTop, { gap: spacing.sm }]}>
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.textSubtle, width: 16, paddingTop: 3 },
                      ]}>
                      {index + 1}
                    </Text>
                    <View style={{ flex: 1, gap: 1 }}>
                      <Text style={[typography.bodyStrong, { color: colors.text }]}>
                        {song.title}
                      </Text>
                      <Text style={[typography.small, { color: colors.textMuted }]}>
                        {song.artist || 'Unknown artist'}
                        {hideKeys
                          ? song.hasLyrics
                            ? ''
                            : ' · No lyrics yet'
                          : ` · Original ${song.originalKey}`}
                      </Text>
                    </View>
                    <View style={[styles.orderButtons, { gap: 2 }]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Move song up"
                        disabled={index === 0}
                        onPress={() => moveSong(index, -1)}
                        hitSlop={4}
                        style={{ opacity: index === 0 ? 0.3 : 1 }}>
                        <Ionicons name="chevron-up" size={18} color={colors.textMuted} />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Move song down"
                        disabled={index === songs.length - 1}
                        onPress={() => moveSong(index, 1)}
                        hitSlop={4}
                        style={{ opacity: index === songs.length - 1 ? 0.3 : 1 }}>
                        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
                      </Pressable>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${song.title} from lineup`}
                      onPress={() => removeSong(song.songId)}
                      hitSlop={6}>
                      <Ionicons name="close" size={19} color={colors.textSubtle} />
                    </Pressable>
                  </View>

                  <View style={[styles.songLeaderRow, { gap: spacing.sm }]}>
                    {leader ? (
                      <SingerAvatar singer={leader} size={26} />
                    ) : (
                      <Ionicons name="person-outline" size={18} color={colors.danger} />
                    )}
                    {leadershipMode === 'multiple' ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setPicker({ type: 'song', songId: song.songId })}
                        style={{ flex: 1 }}>
                        <Text
                          style={[
                            typography.smallStrong,
                            { color: missingLeader ? colors.danger : colors.text },
                          ]}>
                          {missingLeader ? 'Choose a singer' : leader?.name}
                          {leader?.archivedAt ? ' · Archived' : ''}
                        </Text>
                        <Text
                          style={[
                            typography.small,
                            {
                              color: colors.textMuted,
                              fontStyle: missingLeader ? 'normal' : 'italic',
                            },
                          ]}>
                          {missingLeader
                            ? hideKeys
                              ? 'Choose a singer for this song.'
                              : 'The singer’s saved key will be used.'
                            : 'Tap to change singer'}
                        </Text>
                      </Pressable>
                    ) : (
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            typography.smallStrong,
                            { color: singleLeaderId == null ? colors.danger : colors.text },
                          ]}>
                          {singleLeader?.name ?? 'Choose a leader above'}
                          {singleLeader?.archivedAt ? ' · Archived' : ''}
                        </Text>
                        <Text style={[typography.small, { color: colors.textMuted }]}>
                          {singleLeader ? 'Leads every song' : 'One singer leads the whole lineup.'}
                        </Text>
                      </View>
                    )}

                    {hideKeys ? null : missingLeader ? null : missingKey ? (
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <Text style={[typography.small, { color: colors.danger }]}>
                          No saved key
                        </Text>
                        {!leader?.archivedAt ? (
                          <Pressable
                            onPress={() =>
                              setKeyTarget({
                                songId: song.songId,
                                leaderId: leaderId!,
                                leaderName: leader?.name ?? 'Singer',
                                songTitle: song.title,
                              })
                            }
                            hitSlop={6}>
                            <Text style={[typography.caption, { color: colors.accent }]}>
                              SET KEY
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Change key for ${leader?.name ?? 'singer'}`}
                        disabled={leader?.archivedAt != null}
                        onPress={() =>
                          setKeyTarget({
                            songId: song.songId,
                            leaderId: leaderId!,
                            leaderName: leader?.name ?? 'Singer',
                            songTitle: song.title,
                          })
                        }
                        style={({ pressed }) => [
                          styles.keyPill,
                          {
                            backgroundColor: pressed
                              ? colors.surfaceMuted
                              : colors.accentSoft,
                            borderColor: colors.borderStrong,
                            borderRadius: radii.sm,
                            paddingHorizontal: spacing.sm,
                            paddingVertical: 4,
                          },
                        ]}>
                        <Text style={[typography.caption, { color: colors.textMuted }]}>
                          KEY
                        </Text>
                        <Text
                          style={[
                            typography.smallStrong,
                            { color: colors.accent, fontVariant: ['tabular-nums'] },
                          ]}>
                          {assignedKey}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </View>

        <Text style={[typography.small, { color: colors.textSubtle }]}>
          {hideKeys
            ? 'Songs stay the same. This lineup only keeps the date, order, and who leads each song.'
            : 'Songs and saved singer keys stay the same. This lineup only keeps the date, order, and who leads each song.'}
        </Text>

        {onRequestDelete ? (
          <DangerButton
            label="Delete this lineup"
            onPress={onRequestDelete}
          />
        ) : null}
      </ScrollView>

      <DatePickerSheet
        visible={dateOpen}
        selected={date}
        onSelect={setDate}
        onClose={() => setDateOpen(false)}
      />

      <SingerChoiceSheet
        visible={picker != null}
        title={pickerTitle}
        singers={activeSingers}
        selectedId={pickerSelected}
        allowNone={picker?.type === 'song'}
        noneLabel="No singer yet"
        onSelect={(singer) => {
          if (picker?.type === 'single') {
            setSingleLeaderId(singer?.id ?? null);
          } else if (picker?.type === 'song') {
            setSongLeader(picker.songId, singer);
          }
        }}
        onClose={() => setPicker(null)}
      />

      <SongPickerSheet
        visible={songPickerOpen}
        songs={songOptions}
        existingIds={new Set(songs.map((song) => song.songId))}
        hideKeyInfo={hideKeys}
        onAdd={addSongs}
        onClose={() => setSongPickerOpen(false)}
      />

      {hideKeys ? null : (
        <KeyPickerSheet
        visible={keyTarget != null}
        title={`${keyTarget?.songTitle ?? 'Song'} · ${keyTarget?.leaderName ?? 'Singer'}`}
        selected={
          keyTarget
            ? keys[keyTarget.songId]?.[keyTarget.leaderId] ?? null
            : null
        }
        onSelect={(key) => {
          if (key) assignKey(key);
        }}
        onClose={() => setKeyTarget(null)}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  iconBox: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  modeCard: {
    flex: 1,
    borderWidth: 1,
    minHeight: 94,
  },
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  avatarPlaceholder: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  loading: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  addSongsEmpty: {
    alignItems: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  songCard: {
    borderWidth: 1,
  },
  songTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  orderButtons: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  songLeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 2,
  },
  keyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
  },
});
