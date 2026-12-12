import { Fragment, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { parseChordToken } from '@/domain/music/chords';
import { degreeText } from '@/domain/music/degrees';
import { useTheme } from '@/theme/ThemeProvider';

export function ChordChart({
  text,
  chartKey,
  numbersMode = false,
  fontSize = 16,
  separator = '\u2013',
}: {
  text: string;
  chartKey: string;
  numbersMode?: boolean;
  fontSize?: number;
  separator?: string;
}) {
  const { colors, typography, spacing } = useTheme();
  const displayText = useMemo(
    () => (numbersMode ? degreeText(text, chartKey) : text),
    [chartKey, numbersMode, text],
  );
  const lines = displayText.replace(/\r\n?/g, '\n').split('\n');

  return (
    <View style={{ gap: 2 }}>
      {lines.map((line, lineIndex) => {
        if (!line.trim()) {
          return <View key={`empty-${lineIndex}`} style={{ height: 8 }} />;
        }
        const tokens = line.split('-');
        return (
          <View
            key={`${lineIndex}-${line}`}
            style={[styles.line, { flexWrap: 'wrap', columnGap: 1, rowGap: 3 }]}>
            {tokens.map((rawToken, tokenIndex) => {
              const token = rawToken.trim();
              const chordLike = isChordLikeToken(token, numbersMode);
              return (
                <Fragment key={`${tokenIndex}-${token}`}>
                  <Text
                    style={[
                      typography.body,
                      {
                        color: chordLike ? colors.chord : colors.textMuted,
                        fontWeight: chordLike ? '700' : '400',
                        lineHeight: fontSize + 10,
                        fontSize,
                      },
                      !chordLike && token && styles.annotation,
                    ]}>
                    {token || ' '}
                  </Text>
                  {tokenIndex < tokens.length - 1 ? (
                    <Text style={[typography.small, { color: colors.textSubtle }]}>{separator}</Text>
                  ) : null}
                </Fragment>
              );
            })}
          </View>
        );
      })}
      {!displayText.trim() ? (
        <Text style={[typography.small, { color: colors.textSubtle, paddingVertical: spacing.sm }]}>
          No chords entered for this section.
        </Text>
      ) : null}
    </View>
  );
}

function isChordLikeToken(token: string, numbersMode: boolean): boolean {
  if (!token) return false;
  if (numbersMode && /^\[?\d+(?:\]|\b)/.test(token)) return true;
  return parseChordToken(token) != null;
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  annotation: {
    fontStyle: 'normal',
  },
});
