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
  ActivityIndicator,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getSongLyrics } from '@/db/lyrics';
import type { Lineup, LineupSong } from '@/db/lineups';
import {
  findActiveLyricLine,
  lyricLines,
  splitBracketSegments,
  type LyricLineBounds,
} from '@/domain/lyrics/teleprompter';
import { useTheme } from '@/theme/ThemeProvider';

type AutoScrollMode = 'off' | 'slow' | 'medium';
const AUTO_SCROLL_SPEEDS: Record<Exclude<AutoScrollMode, 'off'>, number> = {
  slow: 17,
  medium: 34,
};

type LineupLyricsViewProps = {
  lineup: Lineup;
  song: LineupSong;
  songIndex: number;
  onBack: () => void;
  onNavigate: (delta: number) => void;
};

export function LineupLyricsView(props: LineupLyricsViewProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [fadeOpacity] = useState(() => new Animated.Value(1));

  // Same 220 ms fade used by the focused chord reader when changing songs.
  // The inner reader is keyed by the lineup song so its lyric, active line,
  // and scroll state reset while the whole reader fades in as a unit.
  useLayoutEffect(() => {
    fadeOpacity.setValue(0);
    const animation = Animated.timing(fadeOpacity, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [fadeOpacity, props.song.lineupSongId]);

  return (
    <Modal
      visible
      animationType="none"
      statusBarTranslucent
      onRequestClose={props.onBack}>
      <View
        style={[
          styles.screen,
          { backgroundColor: colors.background, paddingTop: insets.top },
        ]}>
        <Animated.View style={{ flex: 1, opacity: fadeOpacity }}>
          <LyricsReader key={props.song.lineupSongId} {...props} />
        </Animated.View>
      </View>
    </Modal>
  );
}

function LyricsReader({
  lineup,
  song,
  songIndex,
  onBack,
  onNavigate,
}: LineupLyricsViewProps) {
  const { colors, spacing, typography, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const offsetRef = useRef(0);
  const autoTargetRef = useRef(0);
  const contentHeightRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const lineBoundsRef = useRef<LyricLineBounds[]>([]);
  const activeLineRef = useRef(-1);
  const isUserScrollingRef = useRef(false);
  const [lyrics, setLyrics] = useState<string | null>(null);
  const [guideY, setGuideY] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [activeLine, setActiveLine] = useState(-1);
  const [autoScrollMode, setAutoScrollMode] = useState<AutoScrollMode>('off');

  const lines = useMemo(() => lyricLines(lyrics ?? ''), [lyrics]);
  const hasLyrics = lines.length > 0;

  useEffect(() => {
    let cancelled = false;
    getSongLyrics(song.songId)
      .then((text) => {
        if (!cancelled) setLyrics(text);
      })
      .catch(() => {
        if (!cancelled) setLyrics('');
      });
    return () => {
      cancelled = true;
    };
  }, [song.songId]);

  const updateActiveLine = useCallback(
    (offset: number, eyeY: number) => {
      const next = findActiveLyricLine(lineBoundsRef.current, offset, eyeY);
      if (next !== activeLineRef.current) {
        activeLineRef.current = next;
        setActiveLine(next);
      }
    },
    [],
  );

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
      if (isUserScrollingRef.current) {
        // The reader is dragging the lyrics: pause our own movement and keep
        // the target at their finger position. The next frame after release
        // resumes from there immediately.
        autoTargetRef.current = offsetRef.current;
        frame = requestAnimationFrame(tick);
        return;
      }
      const maxOffset = Math.max(
        0,
        contentHeightRef.current - viewportHeightRef.current,
      );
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

  const cycleAutoScroll = () => {
    if (autoScrollMode === 'off') {
      const maxOffset = Math.max(
        0,
        contentHeightRef.current - viewportHeightRef.current,
      );
      if (maxOffset > 0 && offsetRef.current >= maxOffset - 0.5) {
        // Only a finished lyric starts over from the top. Anywhere else,
        // Auto picks up from the current reading position.
        offsetRef.current = 0;
        autoTargetRef.current = 0;
        scrollRef.current?.scrollTo({ y: 0, animated: false });
      } else {
        autoTargetRef.current = offsetRef.current;
      }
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

  return (
    <>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to lineup"
            onPress={onBack}
            hitSlop={8}
            style={styles.back}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>
              {song.title}
            </Text>
            <Text numberOfLines={1} style={[typography.caption, { color: colors.textMuted }]}>
              {song.artist || 'Unknown artist'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              autoScrollMode === 'off'
                ? 'Start slow auto-scroll'
                : autoScrollMode === 'slow'
                  ? 'Switch to medium auto-scroll'
                  : 'Stop auto-scroll'
            }
            disabled={!hasLyrics}
            onPress={cycleAutoScroll}
            hitSlop={6}
            style={[
              styles.autoScrollButton,
              {
                backgroundColor:
                  autoScrollMode === 'off' ? colors.surfaceMuted : colors.accentSoft,
                borderRadius: 999,
                paddingHorizontal: spacing.sm,
                paddingVertical: 3,
                minWidth: 64,
                justifyContent: 'center',
                opacity: hasLyrics ? 1 : 0.45,
              },
            ]}>
            <Ionicons
              name={autoScrollMode === 'off' ? 'play' : 'pause'}
              size={11}
              color={colors.accent}
            />
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={[typography.caption, { color: colors.accent }]}>
              {autoScrollLabel}
            </Text>
          </Pressable>
        </View>

        <View
          style={{ flex: 1 }}
          onLayout={(event) => {
            const height = event.nativeEvent.layout.height;
            viewportHeightRef.current = height;
            setViewportHeight((current) => (current === height ? current : height));
            const nextGuide = Math.max(96, Math.min(260, Math.round(height * 0.32)));
            setGuideY((current) => (current === nextGuide ? current : nextGuide));
            updateActiveLine(offsetRef.current, nextGuide);
          }}>
          {lyrics == null ? (
            <View style={styles.center}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : !hasLyrics ? (
            <View style={styles.center}>
              <Ionicons name="document-text-outline" size={30} color={colors.textSubtle} />
              <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
                No lyrics saved for this song yet.
              </Text>
              <Text style={[typography.small, { color: colors.textSubtle, textAlign: 'center' }]}>
                Add lyrics from the Library to read them here.
              </Text>
            </View>
          ) : (
            <>
              <ScrollView
                ref={scrollRef}
                style={{ flex: 1 }}
                onScroll={(event) => {
                  offsetRef.current = event.nativeEvent.contentOffset.y;
                  contentHeightRef.current = event.nativeEvent.contentSize.height;
                  if (isUserScrollingRef.current) {
                    autoTargetRef.current = offsetRef.current;
                  }
                  updateActiveLine(offsetRef.current, guideY);
                }}
                onScrollBeginDrag={() => {
                  isUserScrollingRef.current = true;
                }}
                onScrollEndDrag={() => {
                  isUserScrollingRef.current = false;
                  autoTargetRef.current = offsetRef.current;
                }}
                onMomentumScrollBegin={() => {
                  isUserScrollingRef.current = true;
                }}
                onMomentumScrollEnd={() => {
                  isUserScrollingRef.current = false;
                  autoTargetRef.current = offsetRef.current;
                }}
                onContentSizeChange={(_, height) => {
                  contentHeightRef.current = height;
                }}
                scrollEventThrottle={16}
                contentContainerStyle={{
                  paddingHorizontal: 22,
                  paddingTop: guideY,
                  paddingBottom: Math.max(viewportHeight - guideY, 140),
                }}>
                {lines.map((line, index) => {
                  const active = index === activeLine;
                  return (
                    <View
                      key={index}
                      onLayout={(event) => {
                        const { y, height } = event.nativeEvent.layout;
                        lineBoundsRef.current[index] = { y, height };
                        updateActiveLine(offsetRef.current, guideY);
                      }}
                      style={[
                        styles.lyricLine,
                        {
                          backgroundColor: active ? colors.accentSoft : 'transparent',
                          borderRadius: radii.sm,
                          paddingHorizontal: spacing.sm,
                        },
                      ]}>
                      {line.length > 0 ? (
                        <Text
                          style={[
                            styles.lyricText,
                            { color: active ? colors.accent : colors.text },
                          ]}>
                          {splitBracketSegments(line).map((segment, segmentIndex) => (
                            <Text
                              key={`${segmentIndex}-${segment.bracketed ? 'b' : 't'}`}
                              style={
                                segment.bracketed
                                  ? { color: colors.textMuted, fontWeight: '400' }
                                  : undefined
                              }>
                              {segment.text}
                            </Text>
                          ))}
                        </Text>
                      ) : (
                        <View style={styles.blankLine} />
                      )}
                    </View>
                  );
                })}
              </ScrollView>
              {guideY > 0 ? (
                <View
                  pointerEvents="none"
                  style={[StyleSheet.absoluteFill, { top: 0 }]}>
                  <View
                    style={[
                      styles.guideLine,
                      { top: guideY - 1, backgroundColor: colors.accent },
                    ]}
                  />
                </View>
              ) : null}
            </>
          )}
        </View>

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
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous song"
            disabled={songIndex === 0}
            onPress={() => onNavigate(-1)}
            style={[styles.navButton, { opacity: songIndex === 0 ? 0.35 : 1 }]}>
            <Ionicons name="chevron-back" size={18} color={colors.text} />
            <Text style={[typography.small, { color: colors.text }]}>Previous</Text>
          </Pressable>
          <Text style={[typography.small, styles.songCount, { color: colors.textMuted }]}>
            {songIndex + 1} of {lineup.songs.length}{' '}
            {lineup.songs.length === 1 ? 'song' : 'songs'}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next song"
            disabled={songIndex === lineup.songs.length - 1}
            onPress={() => onNavigate(1)}
            style={[
              styles.navButton,
              { opacity: songIndex === lineup.songs.length - 1 ? 0.35 : 1 },
            ]}>
            <Text style={[typography.small, { color: colors.text }]}>Next</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.text} />
          </Pressable>
        </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 28,
  },
  header: {
    minHeight: 58,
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
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
  },
  autoScrollButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  lyricLine: {
    minHeight: 30,
    justifyContent: 'center',
  },
  lyricText: {
    fontSize: 20,
    lineHeight: 30,
    fontWeight: '500',
  },
  blankLine: {
    height: 18,
  },
  guideLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    opacity: 0.85,
    borderRadius: 1,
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
});
