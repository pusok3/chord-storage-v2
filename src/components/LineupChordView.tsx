import Ionicons from '@expo/vector-icons/Ionicons';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  type GestureResponderEvent,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedPopup } from '@/components/AnimatedPopup';
import { ChordChart } from '@/components/ChordChart';
import {
  TranspositionComparison,
  type ComparisonSection,
} from '@/components/TranspositionComparison';
import type { Lineup, LineupSong } from '@/db/lineups';
import { getChordDisplayPreferences } from '@/db/chordPreferences';
import { transposeChordText } from '@/domain/music/chords';
import { transposeNote } from '@/domain/music/notes';
import { normalizeTimeSignature } from '@/domain/song/timeSignature';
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

const TRANSPOSE_MIN = -11;
const TRANSPOSE_MAX = 11;

type AutoScrollMode = 'off' | 'slow' | 'medium';
const AUTO_SCROLL_SPEEDS: Record<Exclude<AutoScrollMode, 'off'>, number> = {
  slow: 15,
  medium: 38,
};

function signed(value: number) {
  return value > 0 ? `+${value}` : String(value);
}

export function LineupChordView({
  lineup,
  song,
  songIndex,
  onBack,
  onSetKey,
  onManageSinger,
  onTransposeChange,
  onNavigate,
}: {
  lineup: Lineup;
  song: LineupSong;
  songIndex: number;
  onBack: () => void;
  onSetKey: () => void;
  onManageSinger: () => void;
  onTransposeChange: (value: number) => void;
  onNavigate: (delta: number) => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const offsetRef = useRef(0);
  const autoTargetRef = useRef(0);
  const contentHeightRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const [autoScrollMode, setAutoScrollMode] = useState<AutoScrollMode>('off');
  const [transposeOpen, setTransposeOpen] = useState(false);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [bassMode, setBassMode] = useState(false);
  const [hideBassNotes, setHideBassNotes] = useState(false);
  const [transposeDraft, setTransposeDraft] = useState(
    song.transposeValue ?? 0,
  );

  useEffect(() => {
    let active = true;
    getChordDisplayPreferences().then((prefs) => {
      if (!active) return;
      setBassMode(prefs.bassMode);
      setHideBassNotes(prefs.hideBassNotes);
    }).catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // The saved singer/original key is never changed by transpose. Only the
  // chart shown here uses the temporary transposed key.
  const baseKey = song.assignedKey ?? song.originalKey;
  const chordKey = transposeNote(baseKey, song.transposeValue ?? 0) ?? baseKey;
  const missingLeader = song.leaderId == null;
  const missingKey = !missingLeader && song.assignedKey == null;
  const canSetKey = !missingLeader && !song.leaderArchived;
  const sections = SECTION_DEFS.map((section) => ({
    ...section,
    text: transposeChordText(song[section.key], song.originalKey, chordKey),
  })).filter((section) => section.text.trim().length > 0);

  const sourceSections = useMemo<ComparisonSection[]>(
    () =>
      SECTION_DEFS.map((section) => ({
        key: section.key,
        label: section.label,
        text: song[section.key],
      })).filter((section) => section.text.trim().length > 0),
    [song],
  );

  const openComparison = useCallback(() => {
    setAutoScrollMode('off');
    setTransposeOpen(false);
    setComparisonOpen(true);
  }, []);

  // A non-blocking triple-tap detector for the focused view. A parent
  // GestureDetector tap would steal single taps from the header controls, so
  // this uses the native touch stream instead. It resets on movement, which
  // makes scrolling fail the triple tap naturally.
  const tripleTapRef = useRef({ count: 0, lastAt: 0, lastX: 0, lastY: 0 });
  const touchStartRef = useRef({ x: 0, y: 0, moved: false });

  const onTouchStart = (event: GestureResponderEvent) => {
    touchStartRef.current = {
      x: event.nativeEvent.pageX,
      y: event.nativeEvent.pageY,
      moved: false,
    };
  };

  const onTouchMove = (event: GestureResponderEvent) => {
    const dx = event.nativeEvent.pageX - touchStartRef.current.x;
    const dy = event.nativeEvent.pageY - touchStartRef.current.y;
    if (dx * dx + dy * dy > 144) touchStartRef.current.moved = true;
  };

  const onTouchEnd = (event: GestureResponderEvent) => {
    if (touchStartRef.current.moved) {
      tripleTapRef.current.count = 0;
      return;
    }
    const now = Date.now();
    const x = event.nativeEvent.pageX;
    const y = event.nativeEvent.pageY;
    const previous = tripleTapRef.current;
    const dx = x - previous.lastX;
    const dy = y - previous.lastY;
    if (now - previous.lastAt > 600 || dx * dx + dy * dy > 900) {
      previous.count = 0;
    }
    previous.count += 1;
    previous.lastAt = now;
    previous.lastX = x;
    previous.lastY = y;
    if (previous.count >= 3) {
      previous.count = 0;
      openComparison();
    }
  };

  const onTouchCancel = () => {
    touchStartRef.current.moved = true;
    tripleTapRef.current.count = 0;
  };

  const [fadeOpacity] = useState(() => new Animated.Value(1));

  // Keep the sheet mounted between songs. A short fade hides the content swap
  // instead of remounting the whole modal and causing a visible flash.
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    offsetRef.current = 0;
    fadeOpacity.setValue(0);
    const animation = Animated.timing(fadeOpacity, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [fadeOpacity, song.lineupSongId]);

  useEffect(() => {
    if (autoScrollMode === 'off') return;
    autoTargetRef.current = offsetRef.current;
    let frame: number | null = null;
    let last = Date.now();
    const startedAt = last;
    const speed = AUTO_SCROLL_SPEEDS[autoScrollMode];

    const tick = () => {
      const now = Date.now();
      const elapsed = Math.min(50, Math.max(0, now - last));
      last = now;
      const maxOffset = Math.max(
        0,
        contentHeightRef.current - viewportHeightRef.current,
      );
      // Measurements can arrive a frame after the press. Give layout a brief
      // chance before deciding that the chart fits entirely.
      if (maxOffset <= 0) {
        if (now - startedAt > 500) {
          setAutoScrollMode('off');
          return;
        }
        frame = requestAnimationFrame(tick);
        return;
      }
      if (autoTargetRef.current >= maxOffset - 0.5) {
        setAutoScrollMode('off');
        return;
      }
      autoTargetRef.current = Math.min(
        maxOffset,
        autoTargetRef.current + (speed * elapsed) / 1000,
      );
      scrollRef.current?.scrollTo({
        y: autoTargetRef.current,
        animated: false,
      });
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => {
      if (frame != null) cancelAnimationFrame(frame);
    };
  }, [autoScrollMode]);

  const applyTranspose = (delta: number) => {
    const next = Math.max(
      TRANSPOSE_MIN,
      Math.min(TRANSPOSE_MAX, transposeDraft + delta),
    );
    if (next === transposeDraft) return;
    setTransposeDraft(next);
    onTransposeChange(next);
  };

  const cycleAutoScroll = () => {
    if (autoScrollMode === 'off') {
      // Auto-scroll starts from the top of the chart, then the next press
      // raises the speed and the third press stops it.
      offsetRef.current = 0;
      autoTargetRef.current = 0;
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      setAutoScrollMode('slow');
      return;
    }
    setAutoScrollMode((current) => (current === 'slow' ? 'medium' : 'off'));
  };

  const autoScrollLabel =
    autoScrollMode === 'off'
      ? 'Auto'
      : autoScrollMode === 'slow'
        ? 'Slow'
        : 'Medium';

  const navigateSong = (delta: number) => {
    const nextIndex = songIndex + delta;
    if (nextIndex < 0 || nextIndex >= lineup.songs.length) return;
    setAutoScrollMode('off');
    setTransposeOpen(false);
    fadeOpacity.setValue(0);
    onNavigate(delta);
  };

  return (
    <Modal
      visible
      animationType="none"
      statusBarTranslucent
      onRequestClose={comparisonOpen ? () => setComparisonOpen(false) : onBack}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View
          style={[
            styles.screen,
            { backgroundColor: colors.background, paddingTop: insets.top },
          ]}
        >
          <Animated.View
            style={{ flex: 1, opacity: fadeOpacity }}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            onTouchCancel={onTouchCancel}
          >
            <View style={[styles.header, { borderBottomColor: colors.border }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to lineup"
                onPress={onBack}
                hitSlop={8}
                style={styles.back}
              >
                <Ionicons name="chevron-back" size={24} color={colors.text} />
              </Pressable>
              <Text
                numberOfLines={1}
                style={[styles.title, { color: colors.text }]}
              >
                {song.title}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  autoScrollMode === 'off'
                    ? 'Start slow auto-scroll'
                    : autoScrollMode === 'slow'
                      ? 'Switch to medium auto-scroll'
                      : 'Stop auto-scroll'
                }
                onPress={cycleAutoScroll}
                hitSlop={6}
                style={[
                  styles.autoScrollButton,
                  {
                    backgroundColor:
                      autoScrollMode === 'off'
                        ? colors.surfaceMuted
                        : colors.accentSoft,
                    borderRadius: 999,
                    paddingHorizontal: spacing.sm,
                    paddingVertical: 3,
                    minWidth: 64,
                    justifyContent: 'center',
                  },
                ]}
              >
                <Ionicons
                  name={autoScrollMode === 'off' ? 'play' : 'pause'}
                  size={11}
                  color={colors.accent}
                />
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                  style={[typography.caption, { color: colors.accent }]}
                >
                  {autoScrollLabel}
                </Text>
              </Pressable>
            </View>

            <ScrollView
              ref={scrollRef}
              style={{ flex: 1 }}
              onScroll={(event) => {
                offsetRef.current = event.nativeEvent.contentOffset.y;
                contentHeightRef.current = event.nativeEvent.contentSize.height;
              }}
              onContentSizeChange={(_, height) => {
                contentHeightRef.current = height;
              }}
              onLayout={(event) => {
                viewportHeightRef.current = event.nativeEvent.layout.height;
              }}
              scrollEventThrottle={16}
              contentContainerStyle={{
                paddingHorizontal: 18,
                paddingTop: spacing.md,
                paddingBottom: spacing.xl,
                gap: spacing.lg,
              }}
            >
              <View style={styles.metaRow}>
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: colors.secondary,
                  }}
                />
                <View style={{ flex: 1 }} pointerEvents="none">
                  <Text
                    style={[
                      typography.caption,
                      {
                        color: colors.textMuted,
                        letterSpacing: 0.5,
                        textTransform: 'uppercase',
                      },
                    ]}
                  >
                    BPM {song.bpm ?? '—'} · Time{' '}
                    {normalizeTimeSignature(song.timeSignature)}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Transpose chords"
                  onPress={() => {
                    setTransposeDraft(song.transposeValue ?? 0);
                    setTransposeOpen(true);
                  }}
                  style={({ pressed }) => [
                    styles.headerControl,
                    {
                      borderColor: colors.border,
                      borderRadius: radii.sm,
                      backgroundColor: pressed
                        ? colors.surfaceMuted
                        : 'transparent',
                    },
                  ]}
                >
                  <Ionicons
                    name="swap-horizontal"
                    size={15}
                    color={colors.accent}
                  />
                  <Text
                    style={[
                      typography.caption,
                      {
                        color: colors.accent,
                        fontVariant: ['tabular-nums'],
                        lineHeight: 16,
                      },
                    ]}
                  >
                    {signed(song.transposeValue ?? 0)}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    canSetKey
                      ? `Change key for ${song.leaderName ?? 'singer'}`
                      : missingLeader
                        ? 'No singer assigned'
                        : 'Original key'
                  }
                  disabled={!canSetKey}
                  onPress={onSetKey}
                  style={({ pressed }) => [
                    styles.headerControl,
                    {
                      borderColor: colors.border,
                      borderRadius: radii.sm,
                      backgroundColor: pressed
                        ? colors.surfaceMuted
                        : 'transparent',
                      opacity: canSetKey ? 1 : 0.65,
                    },
                  ]}
                >
                  <Ionicons
                    name={missingLeader ? 'key-outline' : 'key'}
                    size={14}
                    color={
                      missingKey || missingLeader
                        ? colors.textMuted
                        : colors.accent
                    }
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      typography.bodyStrong,
                      {
                        color:
                          missingKey || missingLeader
                            ? colors.textMuted
                            : colors.accent,
                        fontVariant: ['tabular-nums'],
                        lineHeight: 16,
                      },
                    ]}
                  >
                    {missingLeader ? '—' : baseKey}
                  </Text>
                </Pressable>
              </View>
              {missingKey ? (
                <View
                  style={[
                    styles.notice,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Ionicons
                    name="alert-circle-outline"
                    size={16}
                    color={colors.warning}
                  />
                  <Text
                    style={[
                      typography.small,
                      { color: colors.textMuted, flex: 1 },
                    ]}
                  >
                    {song.leaderArchived
                      ? `Original ${song.originalKey} shown. Restore ${song.leaderName} to save a key.`
                      : `Original ${song.originalKey} shown. No saved key for ${song.leaderName}.`}
                  </Text>
                  {canSetKey ? (
                    <Pressable onPress={onSetKey} hitSlop={6}>
                      <Text
                        style={[typography.caption, { color: colors.accent }]}
                      >
                        SET KEY
                      </Text>
                    </Pressable>
                  ) : song.leaderArchived ? (
                    <Pressable onPress={onManageSinger} hitSlop={6}>
                      <Text
                        style={[
                          typography.caption,
                          { color: colors.textMuted },
                        ]}
                      >
                        RESTORE
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {sections.length === 0 ? (
                <Text
                  style={[
                    typography.small,
                    { color: colors.textMuted, fontStyle: 'italic' },
                  ]}
                >
                  No chords saved for this song yet.
                </Text>
              ) : (
                sections.map((section) => (
                  <View key={section.key} style={{ gap: 3 }}>
                    <Text
                      style={[
                        typography.caption,
                        {
                          color: colors.accent,
                          letterSpacing: 0.8,
                          textTransform: 'uppercase',
                        },
                      ]}
                    >
                      {section.label}
                    </Text>
                    <ChordChart
                      text={section.text}
                      chartKey={chordKey}
                      fontSize={21}
                      separator=" - "
                      bassMode={bassMode}
                      hideBassNotes={hideBassNotes}
                    />
                  </View>
                ))
              )}
            </ScrollView>

            <View
              style={[
                styles.songNav,
                {
                  borderTopColor: colors.border,
                  backgroundColor: colors.background,
                  paddingHorizontal: spacing.md,
                  paddingTop: spacing.sm,
                  paddingBottom: Math.max(insets.bottom, spacing.sm),
                  gap: spacing.sm,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous song"
                disabled={songIndex === 0}
                onPress={() => navigateSong(-1)}
                style={[
                  styles.navButton,
                  { opacity: songIndex === 0 ? 0.35 : 1 },
                ]}
              >
                <Ionicons name="chevron-back" size={18} color={colors.text} />
                <Text style={[typography.small, { color: colors.text }]}>
                  Previous
                </Text>
              </Pressable>
              <Text
                style={[
                  typography.small,
                  styles.songCount,
                  { color: colors.textMuted },
                ]}
              >
                {songIndex + 1} of {lineup.songs.length}{' '}
                {lineup.songs.length === 1 ? 'song' : 'songs'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next song"
                disabled={songIndex === lineup.songs.length - 1}
                onPress={() => navigateSong(1)}
                style={[
                  styles.navButton,
                  {
                    opacity: songIndex === lineup.songs.length - 1 ? 0.35 : 1,
                  },
                ]}
              >
                <Text style={[typography.small, { color: colors.text }]}>
                  Next
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={colors.text}
                />
              </Pressable>
            </View>
          </Animated.View>

          <AnimatedPopup
            visible={transposeOpen}
            onClose={() => setTransposeOpen(false)}
            backdropColor={colors.overlay}
            panelStyle={[
              styles.transposeCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderTopLeftRadius: radii.xl,
                borderTopRightRadius: radii.xl,
                padding: spacing.xl,
                paddingBottom: Math.max(insets.bottom, spacing.lg),
                gap: spacing.lg,
              },
            ]}
          >
            <Text style={[typography.heading, { color: colors.text }]}>
              Transpose
            </Text>
            <View style={styles.transposeRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Decrease transpose"
                disabled={transposeDraft <= TRANSPOSE_MIN}
                onPress={() => applyTranspose(-1)}
                style={[
                  styles.transposeArrow,
                  {
                    borderColor: colors.border,
                    borderRadius: radii.md,
                    opacity: transposeDraft <= TRANSPOSE_MIN ? 0.35 : 1,
                  },
                ]}
              >
                <Ionicons name="chevron-back" size={24} color={colors.text} />
              </Pressable>
              <View style={{ alignItems: 'center', gap: 2 }}>
                <Text
                  style={[
                    typography.display,
                    {
                      color: colors.accent,
                      fontVariant: ['tabular-nums'],
                    },
                  ]}
                >
                  {signed(transposeDraft)}
                </Text>
                <Text style={[typography.caption, { color: colors.textMuted }]}>
                  Chords {baseKey} →{' '}
                  {transposeNote(baseKey, transposeDraft) ?? baseKey}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Increase transpose"
                disabled={transposeDraft >= TRANSPOSE_MAX}
                onPress={() => applyTranspose(1)}
                style={[
                  styles.transposeArrow,
                  {
                    borderColor: colors.border,
                    borderRadius: radii.md,
                    opacity: transposeDraft >= TRANSPOSE_MAX ? 0.35 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="chevron-forward"
                  size={24}
                  color={colors.text}
                />
              </Pressable>
            </View>
            <Text
              style={[
                typography.small,
                { color: colors.textMuted, textAlign: 'center' },
              ]}
            >
              The saved key stays {baseKey}. Only the chords shown here move.
            </Text>
            <Pressable
              onPress={() => setTransposeOpen(false)}
              style={({ pressed }) => [
                styles.transposeDone,
                {
                  backgroundColor: pressed
                    ? colors.primaryPressed
                    : colors.primary,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text
                style={[typography.bodyStrong, { color: colors.onPrimary }]}
              >
                Done
              </Text>
            </Pressable>
          </AnimatedPopup>
        </View>

        {comparisonOpen ? (
          <TranspositionComparison
            title={song.title}
            originalKey={song.originalKey}
            currentKey={chordKey}
            topSections={sections}
            sourceSections={sourceSections}
            bassMode={bassMode}
            hideBassNotes={hideBassNotes}
            onClose={() => setComparisonOpen(false)}
          />
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  back: {
    width: 38,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
  },
  headerControl: {
    height: 34,
    width: 56,
    borderWidth: 1,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  autoScrollButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  songNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  navButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  songCount: {
    flex: 1,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  transposeCard: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
  },
  transposeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  transposeArrow: {
    width: 58,
    height: 58,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transposeDone: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
