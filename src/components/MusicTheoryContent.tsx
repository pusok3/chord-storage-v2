import { StyleSheet, Text, View } from 'react-native';

import { SHARP_KEYS, noteToPitchClass } from '@/domain/music/notes';
import { useTheme } from '@/theme/ThemeProvider';

const DEGREE_INTERVALS = [0, 2, 4, 5, 7, 9, 11];
const DEGREE_QUALITIES = ['', 'm', 'm', '', '', 'm', 'dim'];
const DEGREE_LABELS = ['1', '2', '3', '4', '5', '6', '7'];

export function MusicTheoryContent() {
  const { colors, spacing, typography, radii } = useTheme();

  return (
    <>
      <Text style={[typography.small, { color: colors.textMuted }]}>
        Major-key diatonic chords in consistent sharp notation. Each row is one key; the
        columns are scale degrees 1–7.
      </Text>

      {SHARP_KEYS.map((key) => {
        const rootPc = noteToPitchClass(key) ?? 0;
        const chords = DEGREE_INTERVALS.map((interval, index) => {
          const root = SHARP_KEYS[(rootPc + interval) % 12];
          return `${root}${DEGREE_QUALITIES[index]}`;
        });
        return (
          <View
            key={key}
            style={[
              styles.keyCard,
              {
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.border,
                borderRadius: radii.md,
                padding: spacing.md,
                gap: spacing.sm,
              },
            ]}>
            <View style={[styles.keyHeader, { gap: spacing.sm }]}>
              <View
                style={[styles.keyCircle, { backgroundColor: colors.primary, borderRadius: 999 }]}>
                <Text style={[typography.smallStrong, { color: colors.onPrimary }]}>{key}</Text>
              </View>
              <Text style={[typography.small, { color: colors.textMuted, flex: 1 }]}>
                {key} major
              </Text>
            </View>
            <View style={[styles.chordGrid, { gap: 4 }]}>
              {chords.map((chord, index) => (
                <View key={`${key}-${index}`} style={{ flex: 1, minWidth: 58, gap: 2 }}>
                  <Text style={[typography.caption, { color: colors.textSubtle }]}>
                    {DEGREE_LABELS[index]}
                  </Text>
                  <View
                    style={[
                      styles.chordCell,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        borderRadius: radii.sm,
                        paddingVertical: 6,
                      },
                    ]}>
                    <Text
                      style={[
                        typography.small,
                        {
                          color: colors.chord,
                          fontWeight: '700',
                          textAlign: 'center',
                        },
                      ]}>
                      {chord}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        );
      })}

      <Text style={[typography.small, { color: colors.textSubtle }]}>
        Sharp spellings are canonical throughout Chord Storage V2. A sharp key can represent the
        same pitch collection as its flat enharmonic equivalent.
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  keyCard: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  keyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  keyCircle: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chordGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chordCell: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});
