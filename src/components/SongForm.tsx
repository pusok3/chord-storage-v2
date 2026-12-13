import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ReferenceSongSheet } from '@/components/ReferenceSongSheet';
import { SingerAvatar } from '@/components/SingerAvatar';
import {
  InlineNotice,
  KeyPickerSheet,
  PrimaryButton,
  ScreenHeader,
  SectionLabel,
  TextField,
} from '@/components/ui';
import { getSong, listSongSummaries, type SingerKeyChoice } from '@/db/songs';
import { listLineupSingerIdsForSong } from '@/db/lineups';
import type { Song, SongSummary, Singer } from '@/db/types';
import { useToast } from '@/components/ToastProvider';
import { normalizeChordText, transposeChordText } from '@/domain/music/chords';
import { KeyName } from '@/domain/music/notes';
import {
  TIME_SIGNATURES,
  normalizeTimeSignature,
} from '@/domain/song/timeSignature';
import { useTheme } from '@/theme/ThemeProvider';

const SECTION_DEFS = [
  { key: 'intro', label: 'Intro' },
  { key: 'verse', label: 'Verse' },
  { key: 'preChorus', label: 'Pre-chorus' },
  { key: 'chorus', label: 'Chorus' },
  { key: 'instrumental', label: 'Instrumental' },
  { key: 'bridge', label: 'Bridge' },
  { key: 'outro', label: 'Outro' },
] as const;

export type SongFormValues = {
  title: string;
  artist: string;
  bpm: number | null;
  timeSignature: string;
  originalKey: KeyName;
  intro: string;
  verse: string;
  preChorus: string;
  chorus: string;
  instrumental: string;
  bridge: string;
  outro: string;
};

export type SongFormAssignments = Record<number, KeyName | null>;

type SingerPickerState =
  | { type: 'original' }
  | { type: 'singer'; singerId: number }
  | null;

export function SongForm({
  mode,
  initialSong,
  initialAssignments,
  singers,
  onCancel,
  onSave,
  onRequestDelete,
  creatorVerified = false,
  onSavingChange,
}: {
  mode: 'create' | 'edit';
  initialSong?: Song;
  initialAssignments?: SingerKeyChoice[];
  singers: Singer[];
  onCancel: () => void;
  onSave: (
    values: SongFormValues,
    assignments: SingerKeyChoice[],
  ) => Promise<void>;
  onRequestDelete?: () => void;
  creatorVerified?: boolean;
  onSavingChange?: (saving: boolean) => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [initialSnapshot] = useState(() => ({
    title: initialSong?.title ?? '',
    artist: initialSong?.artist ?? '',
    bpm: initialSong?.bpm == null ? '' : String(initialSong.bpm),
    timeSignature: normalizeTimeSignature(initialSong?.timeSignature),
    originalKey: (initialSong?.originalKey ?? 'D') as KeyName,
    sections: {
      intro: initialSong?.intro ?? '',
      verse: initialSong?.verse ?? '',
      preChorus: initialSong?.preChorus ?? '',
      chorus: initialSong?.chorus ?? '',
      instrumental: initialSong?.instrumental ?? '',
      bridge: initialSong?.bridge ?? '',
      outro: initialSong?.outro ?? '',
    },
    assignments: (() => {
      const initial: SongFormAssignments = {};
      for (const singer of singers) initial[singer.id] = null;
      for (const row of initialAssignments ?? []) {
        initial[row.singerId] = row.key ?? null;
      }
      return initial;
    })(),
  }));
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [lineupActiveIds, setLineupActiveIds] = useState<Set<number>>(() => new Set());
  const [title, setTitle] = useState(initialSnapshot.title);
  const [artist, setArtist] = useState(initialSnapshot.artist);
  const [bpm, setBpm] = useState(initialSnapshot.bpm);
  const [timeSignature, setTimeSignature] = useState(initialSnapshot.timeSignature);
  const [originalKey, setOriginalKey] = useState<KeyName>(initialSnapshot.originalKey);
  const [sections, setSections] = useState<Record<(typeof SECTION_DEFS)[number]['key'], string>>(
    initialSnapshot.sections,
  );
  const [assignments, setAssignments] = useState<SongFormAssignments>(
    initialSnapshot.assignments,
  );
  const [picker, setPicker] = useState<SingerPickerState>(null);
  const [singerKeysOpen, setSingerKeysOpen] = useState(false);
  const [referenceSongs, setReferenceSongs] = useState<SongSummary[]>([]);
  const [referenceSong, setReferenceSong] = useState<SongSummary | null>(null);
  const [referenceOpen, setReferenceOpen] = useState(false);
  const [referenceLoading, setReferenceLoading] = useState(false);
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialSong) return;
    let cancelled = false;
    listLineupSingerIdsForSong(initialSong.id)
      .then((ids) => {
        if (!cancelled) setLineupActiveIds(ids);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [initialSong]);

  useEffect(() => {
    if (mode !== 'create') return;
    let cancelled = false;
    listSongSummaries({ sort: 'title' })
      .then((rows) => {
        if (!cancelled) setReferenceSongs(rows);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [mode]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const scrollOutroIntoView = () => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 300);
  };

  const applyReferenceSong = async (summary: SongSummary | null) => {
    setReferenceSong(summary);
    if (!summary) return;
    setReferenceLoading(true);
    setError(null);
    try {
      const source = await getSong(summary.id);
      if (!source) throw new Error('The reference song could not be loaded.');
      setOriginalKey(source.originalKey);
      setBpm(source.bpm == null ? '' : String(source.bpm));
      setTimeSignature(normalizeTimeSignature(source.timeSignature));
      setSections({
        intro: source.intro,
        verse: source.verse,
        preChorus: source.preChorus,
        chorus: source.chorus,
        instrumental: source.instrumental,
        bridge: source.bridge,
        outro: source.outro,
      });
      showToast(`Chords, key, BPM, and time signature copied from ${source.title}.`);
    } catch (referenceError) {
      setError(
        referenceError instanceof Error ? referenceError.message : String(referenceError),
      );
    } finally {
      setReferenceLoading(false);
    }
  };

  const hasChartContent = useMemo(
    () => SECTION_DEFS.some((section) => sections[section.key].trim().length > 0),
    [sections],
  );

  const dirty = useMemo(() => {
    const base = initialSnapshot;
    return (
      title.trim() !== base.title.trim() ||
      artist !== base.artist ||
      bpm.trim() !== base.bpm ||
      normalizeTimeSignature(timeSignature) !== base.timeSignature ||
      originalKey !== base.originalKey ||
      SECTION_DEFS.some((section) => sections[section.key] !== base.sections[section.key]) ||
      singers.some(
        (singer) =>
          (assignments[singer.id] ?? null) !== (base.assignments[singer.id] ?? null),
      )
    );
  }, [artist, assignments, bpm, initialSnapshot, originalKey, sections, singers, timeSignature, title]);

  const applyOriginalKey = (key: KeyName, transpose: boolean) => {
    if (transpose) {
      setSections((current) => ({
        intro: transposeChordText(current.intro, originalKey, key),
        verse: transposeChordText(current.verse, originalKey, key),
        preChorus: transposeChordText(current.preChorus, originalKey, key),
        chorus: transposeChordText(current.chorus, originalKey, key),
        instrumental: transposeChordText(current.instrumental, originalKey, key),
        bridge: transposeChordText(current.bridge, originalKey, key),
        outro: transposeChordText(current.outro, originalKey, key),
      }));
    }
    setOriginalKey(key);
  };

  const selectOriginalKey = (key: KeyName | null) => {
    if (!key || key === originalKey) return;
    if (!hasChartContent) {
      setOriginalKey(key);
      return;
    }
    Alert.alert(
      'Change Original Key',
      'The chord chart already has chords. Move them to the new key, or keep them as written and only change the key label.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Keep chords', onPress: () => applyOriginalKey(key, false) },
        { text: 'Move chords to new key', onPress: () => applyOriginalKey(key, true) },
      ],
    );
  };

  const save = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Song title is required.');
      return;
    }
    if (bpm.trim() && !/^\d+$/.test(bpm.trim())) {
      setError('BPM must be a whole number.');
      return;
    }
    setError(null);
    setSaving(true);
    onSavingChange?.(true);
    try {
      const values: SongFormValues = {
        title: cleanTitle,
        artist,
        bpm: bpm.trim() ? Number(bpm.trim()) : null,
        timeSignature: normalizeTimeSignature(timeSignature),
        originalKey,
        intro: normalizeChordText(sections.intro),
        verse: normalizeChordText(sections.verse),
        preChorus: normalizeChordText(sections.preChorus),
        chorus: normalizeChordText(sections.chorus),
        instrumental: normalizeChordText(sections.instrumental),
        bridge: normalizeChordText(sections.bridge),
        outro: normalizeChordText(sections.outro),
      };
      const choices = singers.map((singer) => ({
        singerId: singer.id,
        key: assignments[singer.id] ?? null,
      }));
      await onSave(values, choices);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  };

  const pickerSinger =
    picker?.type === 'singer'
      ? singers.find((singer) => singer.id === picker.singerId) ?? null
      : null;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title={mode === 'edit' ? 'Edit song' : 'Add song'}
        subtitle={mode === 'edit' ? title || 'Song details' : 'Build a new chord chart'}
        onBack={saving ? undefined : onCancel}
        right={
          <PrimaryButton
            label="Save"
            onPress={save}
            loading={saving}
            disabled={saving || !dirty || !title.trim()}
            style={{ minHeight: 40, paddingHorizontal: 14 }}
          />
        }
      />
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom:
            spacing.xxxl + (Platform.OS === 'android' ? keyboardHeight : 0),
          gap: spacing.lg,
        }}>
        {error ? (
          <InlineNotice tone="danger" icon="alert-circle-outline">
            {error}
          </InlineNotice>
        ) : null}

        {mode === 'edit' && creatorVerified ? (
          <InlineNotice tone="warning" icon="shield-checkmark-outline">
            Editing this song will change its creator verified mark to amber for your local copy.
          </InlineNotice>
        ) : null}

        <View style={{ gap: spacing.md }}>
          <SectionLabel>Song</SectionLabel>
          <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Song title" />
          <TextField
            label="Artist"
            value={artist}
            onChangeText={setArtist}
            placeholder="Artist"
          />
          <View style={[styles.twoColumn, { gap: spacing.md }]}>
            <View style={{ flex: 1 }}>
              <TextField
                label="BPM"
                value={bpm}
                onChangeText={setBpm}
                placeholder="120"
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flex: 1.4, gap: spacing.xs }}>
              <Text style={[typography.smallStrong, { color: colors.textMuted }]}>
                Time signature
              </Text>
              <View style={[styles.chipWrap, { gap: spacing.xs }]}>
                {TIME_SIGNATURES.map((signature) => {
                  const active = timeSignature === signature;
                  return (
                    <Pressable
                      key={signature}
                      onPress={() => setTimeSignature(signature)}
                      style={[
                        styles.chip,
                        {
                          borderColor: active ? colors.accent : colors.border,
                          backgroundColor: active ? colors.accentSoft : colors.surface,
                          borderRadius: radii.sm,
                          paddingHorizontal: spacing.sm,
                          paddingVertical: 9,
                        },
                      ]}>
                      <Text
                        style={[
                          typography.small,
                          { color: active ? colors.accent : colors.textMuted },
                        ]}>
                        {signature}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {mode === 'create' ? (
            <View style={{ gap: spacing.xs }}>
              <Text style={[typography.smallStrong, { color: colors.textMuted }]}>
                Reference song{' '}
                <Text style={{ color: colors.textSubtle, fontWeight: '400' }}>
                  (optional)
                </Text>
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose a reference song"
                onPress={() => setReferenceOpen(true)}
                disabled={referenceLoading}
                style={({ pressed }) => [
                  styles.referenceRow,
                  {
                    backgroundColor: referenceSong ? colors.surface : colors.surfaceMuted,
                    borderColor: referenceSong ? colors.borderStrong : colors.border,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    opacity: referenceSong ? 1 : 0.65,
                  },
                  pressed && { backgroundColor: colors.surfaceMuted },
                ]}>
                {referenceLoading ? (
                  <ActivityIndicator color={colors.accent} size="small" />
                ) : (
                  <Ionicons
                    name="copy-outline"
                    size={19}
                    color={referenceSong ? colors.accent : colors.textSubtle}
                  />
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={[
                      typography.bodyStrong,
                      { color: referenceSong ? colors.text : colors.textMuted },
                    ]}>
                    {referenceSong ? referenceSong.title : 'No reference song'}
                  </Text>
                  <Text style={[typography.small, { color: colors.textMuted }]}>
                    {referenceSong
                      ? `${referenceSong.artist || 'Unknown artist'} · original key ${referenceSong.originalKey}`
                      : 'Choose a saved song to copy its chords and original key.'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} />
              </Pressable>
              <Text style={[typography.small, { color: colors.textSubtle }]}>
                Only the chord sections, original key, BPM, and time signature are copied. Title and
                artist stay as entered.
              </Text>
            </View>
          ) : null}

        </View>

        <View style={{ gap: spacing.sm }}>
          <SectionLabel
            right={
              <View style={styles.originalKeyLabel}>
                <Ionicons name="key-outline" size={14} color={colors.textMuted} />
                <Text style={[typography.small, { color: colors.textMuted }]}>Reference key</Text>
              </View>
            }>
            Original key
          </SectionLabel>
          <Pressable
            onPress={() => setPicker({ type: 'original' })}
            style={({ pressed }) => [
              styles.keyRow,
              {
                backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
                borderColor: colors.border,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>{originalKey}</Text>
              <Text style={[typography.small, { color: colors.textMuted }]}>
                The chords are written in this key. Each singer can use a different key.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} />
          </Pressable>
        </View>

        <View style={{ gap: spacing.sm }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: singerKeysOpen }}
            accessibilityLabel={`${singerKeysOpen ? 'Hide' : 'Show'} singer keys`}
            onPress={() => setSingerKeysOpen((open) => !open)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: 2,
            }}>
            <Text
              style={[
                typography.caption,
                { color: colors.textMuted, textTransform: 'uppercase' },
              ]}>
              Singer keys
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[typography.small, { color: colors.textSubtle }]}>
                {singers.length} singers
              </Text>
              <Ionicons
                name={singerKeysOpen ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={colors.textMuted}
              />
            </View>
          </Pressable>
          {singerKeysOpen ? (
            <>
          <Text style={[typography.small, { color: colors.textMuted, fontStyle: 'italic' }]}>
            Tap a singer to save their key for this song.
          </Text>
          {singers.length === 0 ? (
            <InlineNotice icon="people-outline">
              No singers yet. You can save the song now and add keys for each singer later.
            </InlineNotice>
          ) : (
            <View
              style={[
                styles.singerPanel,
                {
                  borderColor: colors.border,
                  borderRadius: radii.md,
                  backgroundColor: colors.surface,
                },
              ]}>
              {singers.map((singer, index) => {
                const key = assignments[singer.id] ?? null;
                const isActive = lineupActiveIds.has(singer.id);
                return (
                  <Pressable
                    key={singer.id}
                    onPress={() => setPicker({ type: 'singer', singerId: singer.id })}
                    style={({ pressed }) => [
                      styles.singerRow,
                      {
                        borderTopColor: colors.border,
                        borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                        backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
                        padding: spacing.md,
                      },
                    ]}>
                    <SingerAvatar singer={singer} size={30} selected={isActive} />
                    <View style={{ flex: 1, gap: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={[typography.smallStrong, { color: colors.text }]}>
                          {singer.name}
                        </Text>
                        {isActive ? (
                          <Text style={[typography.caption, { color: colors.accent }]}>
                            ACTIVE
                          </Text>
                        ) : null}
                      </View>
                      <Text style={[typography.small, { color: colors.textMuted }]}>
                        {key ? `Assigned key ${key}` : 'Unassigned'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.keySlot,
                        {
                          borderColor: key ? colors.borderStrong : colors.border,
                          backgroundColor: key ? colors.accentSoft : colors.surfaceMuted,
                          borderRadius: radii.sm,
                        },
                      ]}>
                      <Text
                        style={[
                          typography.bodyStrong,
                          { color: key ? colors.accent : colors.textSubtle },
                        ]}>
                        {key ?? '—'}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
            </>
          ) : null}
        </View>

        <View style={{ gap: spacing.md }}>
          <SectionLabel>Chord chart sections</SectionLabel>
          <Text style={[typography.small, { color: colors.textMuted }]}>
            Use hyphens between chords and new lines between progressions.
          </Text>
          {SECTION_DEFS.map((section) => (
            <TextField
              key={section.key}
              label={section.label}
              value={sections[section.key]}
              onChangeText={(value) =>
                setSections((current) => ({ ...current, [section.key]: value }))
              }
              placeholder="Chords"
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              onFocus={section.key === 'outro' ? scrollOutroIntoView : undefined}
            />
          ))}
        </View>

        <PrimaryButton
          label={mode === 'edit' ? 'Save changes' : 'Create song'}
          onPress={save}
          loading={saving}
          disabled={saving || !dirty || !title.trim()}
          icon="checkmark"
        />

        {onRequestDelete ? (
          <Pressable
            onPress={onRequestDelete}
            style={[styles.deleteLink, { borderColor: colors.border, borderRadius: radii.md }]}>
            <Ionicons name="trash-outline" size={17} color={colors.danger} />
            <Text style={[typography.smallStrong, { color: colors.danger }]}>
              Permanently delete this song
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {mode === 'create' ? (
        <ReferenceSongSheet
          visible={referenceOpen}
          songs={referenceSongs}
          selectedId={referenceSong?.id ?? null}
          onSelect={applyReferenceSong}
          onClose={() => setReferenceOpen(false)}
        />
      ) : null}

      <KeyPickerSheet
        visible={picker != null}
        title={
          picker?.type === 'singer'
            ? `${pickerSinger?.name ?? 'Singer'} key`
            : 'Original key'
        }
        selected={
          picker?.type === 'singer'
            ? assignments[picker.singerId] ?? null
            : originalKey
        }
        allowClear={picker?.type === 'singer'}
        onSelect={(key) => {
          if (picker?.type === 'original') {
            selectOriginalKey(key);
          } else if (picker?.type === 'singer') {
            setAssignments((current) => ({ ...current, [picker.singerId]: key }));
          }
        }}
        onClose={() => setPicker(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  twoColumn: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    borderWidth: 1,
    minWidth: 42,
    alignItems: 'center',
  },
  originalKeyLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  keyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  referenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 10,
  },
  singerPanel: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  singerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  smallAvatar: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keySlot: {
    minWidth: 42,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    paddingHorizontal: 8,
  },
  deleteLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderWidth: 1,
  },
});
