import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { AppMode } from '@/domain/appMode';
import { useTheme } from '@/theme/ThemeProvider';

export const ROLE_CHOICES: {
  value: AppMode;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    value: 'musician',
    title: 'Musician',
    description: 'Write chords, save singer keys, plan lineups, and use the tuner.',
    icon: 'musical-notes-outline',
  },
  {
    value: 'singer',
    title: 'Singer',
    description: 'Follow lineups and read lyrics with a reading guide and auto-scroll.',
    icon: 'mic-outline',
  },
];

export function RoleChoiceCards({
  value,
  onChange,
}: {
  value: AppMode | null;
  onChange: (mode: AppMode) => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      {ROLE_CHOICES.map((option) => {
        const selected = value === option.value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={`${option.title}. ${option.description}`}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.card,
              {
                backgroundColor: selected
                  ? colors.accentSoft
                  : pressed
                    ? colors.surfaceMuted
                    : colors.surface,
                borderColor: selected ? colors.accent : colors.border,
                borderRadius: radii.lg,
                padding: spacing.lg,
                gap: spacing.md,
              },
            ]}>
            <View
              style={[
                styles.iconWrap,
                {
                  backgroundColor: selected ? colors.primary : colors.surfaceMuted,
                  borderRadius: 999,
                },
              ]}>
              <Ionicons
                name={option.icon}
                size={25}
                color={selected ? colors.onPrimary : colors.accent}
              />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[typography.bodyStrong, { color: colors.text, fontSize: 18 }]}>
                {option.title}
              </Text>
              <Text style={[typography.small, { color: colors.textMuted, lineHeight: 19 }]}>
                {option.description}
              </Text>
            </View>
            <Ionicons
              name={selected ? 'checkmark-circle' : 'ellipse-outline'}
              size={23}
              color={selected ? colors.accent : colors.textSubtle}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
  },
  iconWrap: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
