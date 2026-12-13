/* eslint-disable react-hooks/immutability */
import {
  memo,
  useCallback,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChordChart } from '@/components/ChordChart';
import { transposeChordText } from '@/domain/music/chords';
import { transposeNote } from '@/domain/music/notes';
import { useTheme } from '@/theme/ThemeProvider';

export type ComparisonSection = {
  key: string;
  label: string;
  text: string;
};

type ScrollRef = RefObject<ScrollViewInstance | null>;

export function TranspositionComparison({
  title,
  originalKey,
  currentKey,
  topSections,
  sourceSections,
  bassMode,
  hideBassNotes,
  onClose,
}: {
  title: string;
  originalKey: string;
  currentKey: string;
  topSections: ComparisonSection[];
  sourceSections: ComparisonSection[];
  bassMode: boolean;
  hideBassNotes: boolean;
  onClose: () => void;
}) {
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const [semitones, setSemitones] = useState(2);
  const topScrollRef = useRef<ScrollViewInstance>(null);
  const bottomScrollRef = useRef<ScrollViewInstance>(null);
  const lastTop = useRef(0);
  const lastBottom = useRef(0);
  const dragX = useSharedValue(0);
  const contentShift = useSharedValue(0);
  const contentOpacity = useSharedValue(1);

  const targetKey = useMemo(
    () => transposeNote(currentKey, semitones) ?? currentKey,
    [currentKey, semitones],
  );

  const bottomSections = useMemo(
    () =>
      sourceSections.map((section) => ({
        ...section,
        text: transposeChordText(section.text, originalKey, targetKey),
      })),
    [originalKey, sourceSections, targetKey],
  );

  const syncFromTop = useCallback((y: number) => {
    lastTop.current = y;
    if (Math.abs(y - lastBottom.current) > 1) {
      lastBottom.current = y;
      bottomScrollRef.current?.scrollTo({ y, animated: false });
    }
  }, []);

  const syncFromBottom = useCallback((y: number) => {
    lastBottom.current = y;
    if (Math.abs(y - lastTop.current) > 1) {
      lastTop.current = y;
      topScrollRef.current?.scrollTo({ y, animated: false });
    }
  }, []);

  const swipe = useCallback(
    (direction: 1 | -1) => {
      setSemitones((value) => value + direction);
      contentShift.value = direction * 16;
      contentOpacity.value = 0.72;
      contentShift.value = withSpring(0, { damping: 18, stiffness: 220 });
      contentOpacity.value = withTiming(1, { duration: 180 });
    },
    [contentOpacity, contentShift],
  );

  const swipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-16, 16])
        .failOffsetY([-14, 14])
        .maxPointers(1)
        .onUpdate((event) => {
          dragX.value = Math.max(-22, Math.min(22, event.translationX * 0.18));
        })
        .onEnd((event) => {
          dragX.value = withSpring(0, { damping: 18, stiffness: 240 });
          // Swapped from the previous direction: left raises, right lowers.
          if (event.translationX <= -48) runOnJS(swipe)(1);
          else if (event.translationX >= 48) runOnJS(swipe)(-1);
        }),
    [dragX, swipe],
  );

  const bottomAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: dragX.value + contentShift.value }],
    opacity: contentOpacity.value,
  }));

  const plusOneStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dragX.value, [-22, 0], [1, 0], Extrapolation.CLAMP),
  }));

  const minusOneStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dragX.value, [0, 22], [0, 1], Extrapolation.CLAMP),
  }));

  const exitGesture = useMemo(
    () =>
      Gesture.Tap()
        .numberOfTaps(3)
        .maxDelay(420)
        .maxDuration(260)
        .maxDistance(12)
        .runOnJS(true)
        .onEnd((_event, success) => {
          if (success) onClose();
        }),
    [onClose],
  );

  const signed = semitones > 0 ? `+${semitones}` : String(semitones);

  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      <GestureDetector gesture={exitGesture}>
        <View style={{ flex: 1 }}>
          <View style={{ flex: 1 }}>
            <ComparisonPane
              title={title}
              label="Original"
              detail={currentKey}
              chartKey={currentKey}
              sections={topSections}
              scrollRef={topScrollRef}
              onScrollY={syncFromTop}
              bassMode={bassMode}
              hideBassNotes={hideBassNotes}
            />
          </View>
          <View
            style={{
              height: StyleSheet.hairlineWidth,
              backgroundColor: colors.border,
            }}
          />
          <View style={{ flex: 1, overflow: 'hidden' }}>
            <GestureDetector gesture={swipeGesture}>
              <Animated.View style={[{ flex: 1 }, bottomAnimStyle]}>
                <ComparisonPane
                  title={title}
                  label="Transposed"
                  detail={`${signed} st · ${targetKey}`}
                  chartKey={targetKey}
                  sections={bottomSections}
                  scrollRef={bottomScrollRef}
                  onScrollY={syncFromBottom}
                  bassMode={bassMode}
                  hideBassNotes={hideBassNotes}
                />
              </Animated.View>
            </GestureDetector>
            <View pointerEvents="none" style={styles.swipeBadgeLayer}>
              <Animated.View
                style={[
                  styles.swipeBadge,
                  { backgroundColor: colors.accentSoft },
                  plusOneStyle,
                ]}>
                <Text style={[typography.caption, { color: colors.accent }]}>
                  ← +1 semitone
                </Text>
              </Animated.View>
              <Animated.View
                style={[
                  styles.swipeBadge,
                  { backgroundColor: colors.surfaceMuted },
                  minusOneStyle,
                ]}>
                <Text style={[typography.caption, { color: colors.textMuted }]}>
                  −1 semitone →
                </Text>
              </Animated.View>
            </View>
          </View>
        </View>
      </GestureDetector>

      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          bottom: Math.max(insets.bottom, 6) + 3,
          alignSelf: 'center',
        }}
      >
        <Text style={[typography.caption, { color: colors.textSubtle }]}>
          Triple-tap to exit
        </Text>
      </View>
    </View>
  );
}

const ComparisonPane = memo(function ComparisonPane({
  title,
  label,
  detail,
  chartKey,
  sections,
  scrollRef,
  onScrollY,
  bassMode,
  hideBassNotes,
}: {
  title: string;
  label: string;
  detail: string;
  chartKey: string;
  sections: ComparisonSection[];
  scrollRef: ScrollRef;
  onScrollY: (y: number) => void;
  bassMode: boolean;
  hideBassNotes: boolean;
}) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'baseline',
          paddingHorizontal: spacing.md,
          paddingTop: spacing.sm,
          paddingBottom: 4,
          gap: spacing.sm,
        }}
      >
        <Text
          numberOfLines={1}
          style={[
            typography.caption,
            {
              color: colors.accent,
              letterSpacing: 0.9,
              textTransform: 'uppercase',
              fontWeight: '700',
            },
          ]}
        >
          {label}
        </Text>
        <Text
          numberOfLines={1}
          style={[typography.caption, { color: colors.textMuted, flex: 1 }]}
        >
          {title}
        </Text>
        <Text
          style={[
            typography.caption,
            {
              color: colors.textMuted,
              fontVariant: ['tabular-nums'],
            },
          ]}
        >
          {detail}
        </Text>
      </View>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: spacing.md,
          paddingTop: 2,
          paddingBottom: spacing.xl,
          gap: spacing.md,
        }}
        onScroll={(event) => onScrollY(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        nestedScrollEnabled
      >
        {sections.length === 0 ? (
          <Text
            style={[
              typography.small,
              { color: colors.textMuted, fontStyle: 'italic' },
            ]}
          >
            No chords saved for this song.
          </Text>
        ) : (
          sections.map((section) => (
            <View key={section.key} style={{ gap: 2 }}>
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
                chartKey={chartKey}
                fontSize={18}
                separator=" - "
                bassMode={bassMode}
                hideBassNotes={hideBassNotes}
              />
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  swipeBadgeLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 42,
  },
  swipeBadge: {
    position: 'absolute',
    top: 42,
    alignSelf: 'center',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});
