import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { KeyBadge } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

export type SongCardProps = {
  title: string;
  artist: string;
  keyValue: string;
  keyCaption: string;
  onLineup?: boolean;
  missingAssignment?: boolean;
  missingName?: string | null;
  onPress: () => void;
  trailing?: React.ReactNode;
};

export function SongCard({
  title,
  artist,
  keyValue,
  keyCaption,
  onLineup = false,
  missingAssignment = false,
  missingName = null,
  onPress,
  trailing,
}: SongCardProps) {
  const { colors, spacing, typography, radii } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}${artist ? ` by ${artist}` : ''}, ${keyCaption} ${keyValue}${onLineup ? ', on a lineup' : ''}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
          borderColor: colors.border,
          borderRadius: radii.lg,
          padding: spacing.lg,
          gap: spacing.md,
        },
      ]}>
      <View style={styles.topRow}>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text
              numberOfLines={2}
              style={[
                typography.bodyStrong,
                { color: colors.text, fontSize: 17, lineHeight: 22, flex: 1 },
              ]}>
              {title}
            </Text>
            {onLineup ? (
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{ width: 7, height: 7, borderRadius: 999, backgroundColor: colors.secondary }}
              />
            ) : null}
          </View>
          <Text
            numberOfLines={1}
            style={[typography.small, { color: colors.textMuted }]}>
            {artist || 'Unknown artist'}
          </Text>
        </View>
        {trailing ?? <Ionicons name="chevron-forward" size={19} color={colors.textSubtle} />}
      </View>

      <View style={styles.bottomRow}>
        <View style={{ gap: 3 }}>
          <KeyBadge
            value={keyValue}
            muted={missingAssignment}
            label={missingAssignment ? 'Original key' : keyCaption}
          />
          {missingAssignment ? (
            <View style={styles.missingRow}>
              <View style={[styles.dot, { backgroundColor: colors.danger }]} />
              <Text style={[typography.small, { color: colors.danger }]}>
                No key saved for {missingName ?? 'this singer'}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  missingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 999,
  },
});
