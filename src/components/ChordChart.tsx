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
  bassMode = false,
  hideBassNotes = false,
}: {
  text: string;
  chartKey: string;
  numbersMode?: boolean;
  fontSize?: number;
  separator?: string;
  bassMode?: boolean;
  hideBassNotes?: boolean;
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
              const parsed = chordLike ? parseChordToken(token) : null;
              const overChord = !numbersMode && parsed?.bass != null;
              const baseTextStyle = [
                typography.body,
                {
                  color: chordLike ? colors.chord : colors.textMuted,
                  fontWeight: chordLike ? ('700' as const) : ('400' as const),
                  lineHeight: fontSize + 10,
                  fontSize,
                },
                !chordLike && token ? styles.annotation : null,
              ];
              let renderedToken: React.ReactNode;
              if (overChord && hideBassNotes) {
                renderedToken = (
                  <Text style={baseTextStyle}>
                    {hideBassNote(token, parsed!) || ' '}
                  </Text>
                );
              } else if (overChord && bassMode) {
                const slash = token.indexOf('/');
                renderedToken = (
                  <>
                    <Text style={[baseTextStyle, { color: colors.textMuted }]}>
                      {token.slice(0, slash + 1)}
                    </Text>
                    <Text style={[baseTextStyle, { color: colors.chord }]}>
                      {token.slice(slash + 1)}
                    </Text>
                  </>
                );
              } else {
                renderedToken = <Text style={baseTextStyle}>{token || ' '}</Text>;
              }
              return (
                <Fragment key={`${tokenIndex}-${token}`}>
                  {renderedToken}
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

function hideBassNote(token: string, parsed: NonNullable<ReturnType<typeof parseChordToken>>): string {
  const slash = token.indexOf('/');
  if (slash < 0 || !parsed.bass) return token;
  const end = slash + 1 + parsed.bass.length + parsed.bassQuality.length;
  return `${token.slice(0, slash)}${token.slice(end)}`;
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
