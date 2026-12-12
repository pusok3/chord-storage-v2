import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ResetDataSheet } from '@/components/ResetDataSheet';
import { Screen, SectionLabel } from '@/components/ui';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { countSongs } from '@/db/songs';
import { countPendingLegacyKeys } from '@/db/legacy';
import { countSingers } from '@/db/singers';
import { useApp } from '@/state/AppProvider';
import { useTheme } from '@/theme/ThemeProvider';
import type { ThemeMode } from '@/theme/tokens';

type SettingsRowProps = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  onPress: () => void;
  badge?: string;
  tone?: 'default' | 'danger';
};

const THEME_LABEL: Record<ThemeMode, string> = {
  system: 'System Default',
  light: 'Light',
  dark: 'Dark',
};

export default function SettingsScreen() {
  const { colors, spacing, typography, radii } = useTheme();
  const { themeMode, reloadSession, refreshRoster } = useApp();
  const [songCount, setSongCount] = useState<number | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [singerCount, setSingerCount] = useState<number | null>(null);
  const [pendingCount, setPendingCount] = useState(0);

  useHardwareBack(() => {
    router.navigate('/');
    return true;
  });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([countSongs(), countPendingLegacyKeys(), countSingers()])
        .then(([songs, pending, singers]) => {
          if (!active) return;
          setSongCount(songs);
          setPendingCount(pending);
          setSingerCount(singers);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.lg,
        }}>
        <View style={{ paddingTop: 8, gap: 4 }}>
          <Text style={[typography.caption, { color: colors.textMuted }]}>APP & DATA</Text>
          <Text style={[typography.display, { color: colors.text }]}>Settings</Text>
        </View>

        <View
          style={[
            styles.summaryCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.lg,
              padding: spacing.lg,
              gap: spacing.md,
            },
          ]}>
          <View style={[styles.summaryRow, { gap: spacing.md }]}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: colors.textSubtle }]}>
                CURRENT LIBRARY
              </Text>
              <Text style={[typography.heading, { color: colors.text }]}>
                {songCount == null ? '—' : `${songCount} songs`}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: colors.textSubtle }]}>
                TOTAL SINGERS
              </Text>
              <Text style={[typography.heading, { color: colors.text }]}>
                {singerCount == null ? '—' : singerCount}
              </Text>
            </View>
          </View>
        </View>

        <View style={{ gap: spacing.sm }}>
          <SectionLabel>Appearance</SectionLabel>
          <SettingsRow
            icon={themeMode === 'dark' ? 'moon-outline' : themeMode === 'light' ? 'sunny-outline' : 'contrast-outline'}
            title="Theme"
            subtitle={`${THEME_LABEL[themeMode]} · follows your preference`}
            onPress={() => router.push('/appearance')}
          />
        </View>

        <View style={{ gap: spacing.sm }}>
          <SectionLabel>Library data</SectionLabel>
          {pendingCount > 0 ? (
            <SettingsRow
              icon="archive-outline"
              title="Legacy keys to assign"
              subtitle="Old keys that still need a singer"
              badge={String(pendingCount)}
              onPress={() => router.push('/pending-legacy')}
            />
          ) : null}
          <SettingsRow
            icon="cloud-download-outline"
            title="Import data"
            subtitle="Bring in an export file"
            onPress={() => router.push('/restore')}
          />
          <SettingsRow
            icon="share-outline"
            title="Export data"
            subtitle="Save or share songs from your library"
            onPress={() => router.push('/export')}
          />
          <SettingsRow
            icon="document-text-outline"
            title="Import legacy CSV"
            subtitle="Bring in songs from the old app"
            onPress={() => router.push('/import')}
          />
          <SettingsRow
            icon="trash-outline"
            title="Reset Data"
            subtitle="Erase all progress and keep only the 8 starter singers"
            tone="danger"
            onPress={() => setResetOpen(true)}
          />
        </View>

        {Platform.OS === 'android' ? (
          <View style={{ gap: spacing.sm }}>
            <SectionLabel>App Updates</SectionLabel>
            <SettingsRow
              icon="cloud-download-outline"
              title="App Updates"
              subtitle="Check for a new version"
              onPress={() => router.push('/updates' as Href)}
            />
          </View>
        ) : null}

        <View style={{ gap: spacing.sm }}>
          <SectionLabel>Reference</SectionLabel>
          <SettingsRow
            icon="book-outline"
            title="Music Theory"
            subtitle="Diatonic chords for all twelve major keys"
            onPress={() => router.push('/music-theory' as Href)}
          />
        </View>

        <View style={{ gap: spacing.sm }}>
          <SectionLabel>About</SectionLabel>
          <View
            style={[
              styles.aboutCard,
              {
                borderColor: colors.border,
                borderRadius: radii.lg,
                padding: spacing.lg,
                gap: 6,
              },
            ]}>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>Chord Storage V2</Text>
            <Text style={[typography.small, { color: colors.textMuted }]}>
              Chord library and singer-key manager for the WISDOM Villa Esmeralda worship team.
            </Text>
          </View>
        </View>
      </ScrollView>

      {resetOpen ? (
        <ResetDataSheet
          onClose={() => setResetOpen(false)}
          onReset={async () => {
            await reloadSession();
            await refreshRoster();
            router.replace('/');
          }}
        />
      ) : null}
    </Screen>
  );
}

function SettingsRow({ icon, title, subtitle, onPress, badge, tone }: SettingsRowProps) {
  const { colors, spacing, typography, radii } = useTheme();
  const danger = tone === 'danger';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
          borderColor: colors.border,
          borderRadius: radii.md,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          gap: spacing.md,
        },
      ]}>
      <View
        style={[
          styles.rowIcon,
          {
            backgroundColor: danger ? colors.dangerSurface : colors.accentSoft,
            borderRadius: radii.sm,
          },
        ]}>
        <Ionicons name={icon} size={19} color={danger ? colors.danger : colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.bodyStrong, { color: danger ? colors.danger : colors.text }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[typography.small, { color: colors.textMuted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {badge ? (
        <View
          style={[
            styles.badge,
            { backgroundColor: colors.secondary, borderRadius: 999 },
          ]}>
          <Text style={[typography.caption, { color: colors.onSecondary }]}>{badge}</Text>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  summaryCard: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    minWidth: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  aboutCard: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});
