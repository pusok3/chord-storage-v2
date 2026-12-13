import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { CreatorModeSheet } from '@/components/CreatorModeSheet';
import { ResetDataSheet } from '@/components/ResetDataSheet';
import { ConfirmDialog, Screen, SectionLabel } from '@/components/ui';
import { useToast } from '@/components/ToastProvider';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { countSongs } from '@/db/songs';
import { countSingers } from '@/db/singers';
import { getCreatorModeEnabled, setCreatorModeEnabled } from '@/db/dataSync';
import {
  getChordDisplayPreferences,
  setChordDisplayPreferences,
} from '@/db/chordPreferences';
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
  const { showToast } = useToast();
  const [songCount, setSongCount] = useState<number | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [creatorEnabled, setCreatorEnabled] = useState(false);
  const [creatorSheetOpen, setCreatorSheetOpen] = useState(false);
  const [disableCreatorOpen, setDisableCreatorOpen] = useState(false);
  const [singerCount, setSingerCount] = useState<number | null>(null);
  const [bassMode, setBassMode] = useState(false);
  const [hideBassNotes, setHideBassNotes] = useState(false);

  useHardwareBack(() => {
    router.navigate('/');
    return true;
  });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([
        countSongs(),
        countSingers(),
        getCreatorModeEnabled(),
        getChordDisplayPreferences(),
      ])
        .then(([songs, singers, creator, chordPrefs]) => {
          if (!active) return;
          setSongCount(songs);
          setSingerCount(singers);
          setCreatorEnabled(creator);
          setBassMode(chordPrefs.bassMode);
          setHideBassNotes(chordPrefs.hideBassNotes);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  const changeBassMode = async (value: boolean) => {
    const next = { bassMode: value, hideBassNotes: value ? false : hideBassNotes };
    setBassMode(next.bassMode);
    setHideBassNotes(next.hideBassNotes);
    try {
      await setChordDisplayPreferences(next);
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'error');
    }
  };

  const changeHideBassNotes = async (value: boolean) => {
    const next = { bassMode: value ? false : bassMode, hideBassNotes: value };
    setBassMode(next.bassMode);
    setHideBassNotes(next.hideBassNotes);
    try {
      await setChordDisplayPreferences(next);
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'error');
    }
  };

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
          <SectionLabel>Focused Chord View</SectionLabel>
          <SettingsSwitchRow
            icon="musical-notes-outline"
            title="Bass mode"
            subtitle="Highlight only the bass note in over chords"
            value={bassMode}
            onValueChange={changeBassMode}
          />
          <SettingsSwitchRow
            icon="eye-off-outline"
            title="Hide bass notes"
            subtitle="Hide the note after the slash in over chords"
            value={hideBassNotes}
            onValueChange={changeHideBassNotes}
          />
          <Text style={[typography.small, { color: colors.textSubtle, paddingHorizontal: 4 }]}>
            Applies only when a song is opened from a lineup date. The two options are mutually
            exclusive.
          </Text>
        </View>

        <View style={{ gap: spacing.sm }}>
          <SectionLabel>Library data</SectionLabel>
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
          <SectionLabel>Creator & Data</SectionLabel>
          <SettingsRow
            icon={creatorEnabled ? 'shield-checkmark-outline' : 'lock-closed-outline'}
            title={creatorEnabled ? 'Disable Creator Mode' : 'Enable Creator Mode'}
            subtitle={
              creatorEnabled
                ? 'Song saves upload creator patches'
                : 'Unlock creator patch uploads with a keyword'
            }
            onPress={() => {
              if (creatorEnabled) setDisableCreatorOpen(true);
              else setCreatorSheetOpen(true);
            }}
          />
          <SettingsRow
            icon="cloud-download-outline"
            title="Pull Latest Data"
            subtitle="Sync the newest creator patches"
            onPress={() => router.push('/pull-data' as Href)}
          />
        </View>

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
              Chord library and singer-key manager for the{' '}
              <Text style={{ fontStyle: 'italic' }}>
                WISDOM Villa Esmeralda worship team
              </Text>
              .
            </Text>
          </View>
        </View>
      </ScrollView>

      <CreatorModeSheet
        visible={creatorSheetOpen}
        onClose={() => setCreatorSheetOpen(false)}
        onEnabled={() => {
          setCreatorEnabled(true);
          showToast('Creator mode enabled. Song saves will upload creator patches.');
        }}
      />

      <ConfirmDialog
        visible={disableCreatorOpen}
        title="Disable Creator Mode?"
        message="Songs will keep saving locally, but they will no longer upload creator patches to Google Drive."
        confirmLabel="Disable"
        destructive
        onConfirm={async () => {
          await setCreatorModeEnabled(false);
          setCreatorEnabled(false);
          setDisableCreatorOpen(false);
          showToast('Creator mode disabled.');
        }}
        onCancel={() => setDisableCreatorOpen(false)}
      />

      <ResetDataSheet
        visible={resetOpen}
        onClose={() => setResetOpen(false)}
        onReset={async () => {
          await reloadSession();
          await refreshRoster();
          router.replace('/');
        }}
      />
    </Screen>
  );
}

function SettingsSwitchRow({
  icon,
  title,
  subtitle,
  value,
  onValueChange,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radii.md,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.md,
          gap: spacing.md,
        },
      ]}>
      <View
        style={[
          styles.rowIcon,
          { backgroundColor: colors.surfaceMuted, borderRadius: radii.sm },
        ]}>
        <Ionicons name={icon} size={19} color={colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.bodyStrong, { color: colors.text }]}>{title}</Text>
        <Text style={[typography.small, { color: colors.textMuted }]}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.surfaceStrong, true: colors.accentSoft }}
        thumbColor={value ? colors.accent : colors.surface}
        ios_backgroundColor={colors.surfaceStrong}
      />
    </View>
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
