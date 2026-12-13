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
  creatorPatchNumber?: number | null;
  creatorLocallyEdited?: boolean;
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
  creatorPatchNumber = null,
  creatorLocallyEdited = false,
  missingAssignment = false,
  missingName = null,
  onPress,
  trailing,
}: SongCardProps) {
  const { colors, spacing, typography, radii } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}${artist ? ` by ${artist}` : ''}, ${keyCaption} ${keyValue}${onLineup ? ', on a lineup' : ''}${creatorPatchNumber ? `, creator patch ${creatorPatchNumber}${creatorLocallyEdited ? ', edited locally' : ''}` : ''}`}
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
          <Text
            numberOfLines={2}
            style={[
              typography.bodyStrong,
              { color: colors.text, fontSize: 17, lineHeight: 22, flex: 1 },
            ]}>
            {title}
          </Text>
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
        <View style={styles.rightMeta}>
          {onLineup ? (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[
                styles.lineupDot,
                { backgroundColor: colors.secondary },
              ]}
            />
          ) : null}
          {creatorPatchNumber ? (
            <View style={styles.creatorMark}>
              {creatorLocallyEdited ? (
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={[styles.editedDot, { backgroundColor: colors.warning }]}
                />
              ) : null}
              <Ionicons
                name="checkmark-circle"
                size={16}
                color={colors.accent}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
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
  lineupDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    marginBottom: 4,
  },
  rightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 2,
  },
  creatorMark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  editedDot: {
    width: 5,
    height: 5,
    borderRadius: 999,
  },
});
