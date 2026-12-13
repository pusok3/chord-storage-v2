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
                const parts = splitBassToken(token);
                renderedToken = (
                  <>
                    {parts.leading ? <Text style={baseTextStyle}>{parts.leading}</Text> : null}
                    <Text
                      style={[
                        baseTextStyle,
                        { color: colors.textMuted, fontWeight: '400' as const },
                      ]}>
                      {parts.root}
                    </Text>
                    <Text style={baseTextStyle}>{parts.bass}</Text>
                    {parts.trailing ? <Text style={baseTextStyle}>{parts.trailing}</Text> : null}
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

function splitBassToken(token: string): {
  leading: string;
  root: string;
  bass: string;
  trailing: string;
} {
  const leading = /^\[+/.exec(token)?.[0] ?? '';
  const trailing = /\]+$/.exec(token)?.[0] ?? '';
  const core = token.slice(leading.length, token.length - trailing.length);
  const slash = core.indexOf('/');
  if (slash < 0) return { leading, root: core, bass: '', trailing };
  return {
    leading,
    root: core.slice(0, slash + 1),
    bass: core.slice(slash + 1),
    trailing,
  };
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
