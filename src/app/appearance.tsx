import Ionicons from '@expo/vector-icons/Ionicons';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useCallback } from 'react';
import { useColorScheme, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { InlineNotice, Screen, ScreenHeader } from '@/components/ui';
import { useApp } from '@/state/AppProvider';
import { useTheme } from '@/theme/ThemeProvider';
import type { ThemeMode } from '@/theme/tokens';
import { goBackOrHome } from '@/lib/navigation';

const OPTIONS: {
  value: ThemeMode;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    value: 'system',
    title: 'System Default',
    description: 'Follow Android appearance and switch automatically.',
    icon: 'phone-portrait-outline',
  },
  {
    value: 'light',
    title: 'Light',
    description: 'Always use the crisp teal-and-neutral light palette.',
    icon: 'sunny-outline',
  },
  {
    value: 'dark',
    title: 'Dark',
    description: 'Always use the deep charcoal-and-teal dark palette.',
    icon: 'moon-outline',
  },
];

export default function AppearanceScreen() {
  const { colors, spacing, typography, radii, colorScheme } = useTheme();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);
  const { themeMode, selectThemeMode } = useApp();
  const systemScheme = useColorScheme();

  return (
    <Screen>
      <ScreenHeader
        title="Appearance"
        subtitle="Light, dark, or follow Android"
        onBack={goBack}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.md,
        }}>
        {OPTIONS.map((option) => {
          const selected = themeMode === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => selectThemeMode(option.value)}
              style={({ pressed }) => [
                styles.option,
                {
                  backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
                  borderColor: selected ? colors.accent : colors.border,
                  borderRadius: radii.lg,
                  padding: spacing.lg,
                  gap: spacing.md,
                },
              ]}>
              <View
                style={[
                  styles.iconWrap,
                  { backgroundColor: colors.accentSoft, borderRadius: 999 },
                ]}>
                <Ionicons name={option.icon} size={20} color={colors.accent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[typography.bodyStrong, { color: colors.text }]}>
                  {option.title}
                </Text>
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  {option.description}
                </Text>
              </View>
              <View
                style={[
                  styles.radio,
                  {
                    borderColor: selected ? colors.accent : colors.borderStrong,
                    backgroundColor: selected ? colors.accent : 'transparent',
                  },
                ]}>
                {selected ? (
                  <View style={[styles.radioDot, { backgroundColor: colors.onPrimary }]} />
                ) : null}
              </View>
            </Pressable>
          );
        })}

        <View
          style={[
            styles.preview,
            {
              borderColor: colors.border,
              borderRadius: radii.lg,
              padding: spacing.lg,
              gap: spacing.md,
            },
          ]}>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            CURRENT SYSTEM APPEARANCE
          </Text>
          <Text style={[typography.heading, { color: colors.text }]}>
            {systemScheme === 'dark' ? 'Android is using Dark' : 'Android is using Light'}
          </Text>
          <Text style={[typography.small, { color: colors.textMuted }]}>
            Resolved theme: {colorScheme === 'dark' ? 'Dark' : 'Light'}
            {themeMode === 'system' ? ' · following the system live' : ' · manually overridden'}
          </Text>
          <View style={[styles.swatches, { gap: spacing.sm }]}>
            {[colors.background, colors.surface, colors.primary, colors.accent, colors.secondary].map(
              (color, index) => (
                <View
                  key={`${color}-${index}`}
                  style={[
                    styles.swatch,
                    {
                      backgroundColor: color,
                      borderColor: colors.border,
                      borderRadius: 999,
                    },
                  ]}
                />
              ),
            )}
          </View>
        </View>

        <InlineNotice icon="color-palette-outline">
          The theme preference is saved locally. Status and navigation bars update with the
          selected appearance.
        </InlineNotice>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  iconWrap: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radio: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  preview: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  swatches: {
    flexDirection: 'row',
  },
  swatch: {
    width: 34,
    height: 34,
    borderWidth: 1,
  },
});
