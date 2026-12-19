import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LineupCard } from '@/components/LineupCard';
import { LineupChordView } from '@/components/LineupChordView';
import { LineupLyricsView } from '@/components/LineupLyricsView';
import { useToast } from '@/components/ToastProvider';
import { EmptyState, KeyPickerSheet, PrimaryButton, Screen } from '@/components/ui';
import { assignSingerKey, updateSongTranspose } from '@/db/songs';
import { listLineups, type Lineup } from '@/db/lineups';
import { getChordDisplayPreferences, type ChordDisplayPreferences } from '@/db/chordPreferences';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { todayDateString } from '@/lib/dates';
import type { KeyName } from '@/domain/music/notes';
import { useTheme } from '@/theme/ThemeProvider';
import { useApp } from '@/state/AppProvider';

type KeyTarget = {
  songId: number;
  songTitle: string;
  leaderId: number;
  leaderName: string;
  assignedKey: KeyName | null;
};

export default function LineupsScreen() {
  const { colors, spacing, typography, radii } = useTheme();
  const { appMode } = useApp();
  const singerMode = appMode === 'singer';
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const [lineups, setLineups] = useState<Lineup[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedLineupIds, setExpandedLineupIds] = useState<Set<number>>(() => new Set());
  const [exitPromptOpen, setExitPromptOpen] = useState(false);
  const expansionInitialized = useRef(false);
  const [keyTarget, setKeyTarget] = useState<KeyTarget | null>(null);
  const [openSong, setOpenSong] = useState<{ lineupId: number; lineupSongId: number } | null>(
    null,
  );
  const [chordPreferences, setChordPreferences] = useState<ChordDisplayPreferences>({
    bassMode: false,
    hideBassNotes: false,
  });

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [rows, chordPrefs] = await Promise.all([
        listLineups(),
        getChordDisplayPreferences(),
      ]);
      setLineups(rows);
      setChordPreferences(chordPrefs);
      setExpandedLineupIds((current) => {
        const valid = new Set(
          [...current].filter((id) => rows.some((lineup) => lineup.id === id)),
        );
        if (!expansionInitialized.current && rows.length > 0) {
          const today = todayDateString();
          const first =
            rows
              .filter((lineup) => lineup.date >= today)
              .sort((a, b) => a.date.localeCompare(b.date))[0] ??
            rows
              .filter((lineup) => lineup.date < today)
              .sort((a, b) => b.date.localeCompare(a.date))[0];
          expansionInitialized.current = true;
          return first ? new Set([first.id]) : new Set();
        }
        return valid;
      });
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useFocusEffect(
    useCallback(() => () => setOpenSong(null), []),
  );

  const toggleLineup = (lineupId: number) => {
    setExpandedLineupIds((current) => {
      const next = new Set(current);
      if (next.has(lineupId)) next.delete(lineupId);
      else next.add(lineupId);
      return next;
    });
  };

  const handleBack = useCallback(() => {
    if (keyTarget) {
      setKeyTarget(null);
      return true;
    }
    if (openSong) {
      setOpenSong(null);
      return true;
    }
    if (expandedLineupIds.size > 0) {
      setExpandedLineupIds(new Set());
      return true;
    }
    if (exitPromptOpen) return true;
    setExitPromptOpen(true);
    Alert.alert(
      'Exit Chord Storage V2?',
      'Your library is saved on this device.',
      [
        { text: 'Stay', style: 'cancel', onPress: () => setExitPromptOpen(false) },
        {
          text: 'Exit',
          style: 'destructive',
          onPress: () => {
            setExitPromptOpen(false);
            BackHandler.exitApp();
          },
        },
      ],
      { cancelable: true, onDismiss: () => setExitPromptOpen(false) },
    );
    return true;
  }, [exitPromptOpen, expandedLineupIds, keyTarget, openSong]);
  useHardwareBack(handleBack);

  const sections = useMemo(() => {
    const today = todayDateString();
    const upcoming = lineups
      .filter((lineup) => lineup.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date));
    const past = lineups
      .filter((lineup) => lineup.date < today)
      .sort((a, b) => b.date.localeCompare(a.date));
    const result: { title: string; data: Lineup[] }[] = [];
    if (upcoming.length) result.push({ title: 'Upcoming', data: upcoming });
    if (past.length) result.push({ title: 'Past', data: past });
    return result;
  }, [lineups]);

  const selectedLineup = openSong
    ? lineups.find((lineup) => lineup.id === openSong.lineupId) ?? null
    : null;
  const selectedSong = selectedLineup
    ? selectedLineup.songs.find((song) => song.lineupSongId === openSong?.lineupSongId) ?? null
    : null;
  const selectedSongIndex =
    selectedLineup && selectedSong
      ? selectedLineup.songs.findIndex((song) => song.lineupSongId === selectedSong.lineupSongId)
      : 0;

  const header = (
    <View style={{
        gap: spacing.lg,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.sm,
        paddingBottom: spacing.md,
      }}>
      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.textMuted }]}>SUNDAYS & EVENTS</Text>
          <Text style={[typography.display, { color: colors.text, marginTop: 2 }]}>
            Lineups
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create a lineup"
          onPress={() => router.push('/lineup/new')}
          style={({ pressed }) => [
            styles.addButton,
            {
              backgroundColor: pressed ? colors.primaryPressed : colors.primary,
              borderRadius: radii.md,
            },
          ]}>
          <Ionicons name="add" size={22} color={colors.onPrimary} />
        </Pressable>
      </View>
    </View>
  );

  const emptyAction = (
    <View style={{ width: '100%', gap: spacing.sm }}>
      <PrimaryButton
        label="Create a lineup"
        icon="add"
        onPress={() => router.push('/lineup/new')}
      />
    </View>
  );

  return (
    <Screen>
      {loading && lineups.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <SectionList
          accessibilityElementsHidden={openSong != null}
          importantForAccessibility={openSong != null ? 'no-hide-descendants' : 'auto'}
          pointerEvents={openSong != null ? 'none' : 'auto'}
          sections={sections}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <LineupCard
              lineup={item}
              hideKeyInfo={singerMode}
              expanded={expandedLineupIds.has(item.id)}
              onToggle={() => toggleLineup(item.id)}
              onOpenSong={(song) =>
                setOpenSong({ lineupId: item.id, lineupSongId: song.lineupSongId })
              }
              onAddSong={() =>
                router.push({
                  pathname: '/lineup/[id]',
                  params: { id: String(item.id), add: '1' },
                })
              }
              onEdit={() => router.push({ pathname: '/lineup/[id]', params: { id: String(item.id) } })}
            />
          )}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <View style={{ paddingHorizontal: spacing.lg }}>
              <EmptyState
                title="No lineups yet"
                body={
                  singerMode
                    ? 'Create a dated plan and choose who leads. Open a song from the lineup to read its lyrics.'
                    : 'Create a dated plan, choose who leads, and the saved singer key will appear on every song. Your songs and singer keys stay in the library.'
                }
                icon="calendar-outline"
                action={emptyAction}
              />
            </View>
          }
          ListFooterComponent={
            lineups.length > 0 || error ? (
              <View style={{ marginTop: spacing.xl, paddingHorizontal: spacing.lg, gap: spacing.sm }}>
                {error ? (
                  <Text style={[typography.small, { color: colors.danger }]}>{error}</Text>
                ) : null}
                {lineups.length > 0 ? (
                  <Text
                    style={[
                      typography.small,
                      {
                        color: colors.textMuted,
                        textAlign: 'center',
                        fontStyle: 'italic',
                      },
                    ]}>
                    {'Enjoy worshipping God through music! <3'}
                  </Text>
                ) : null}
              </View>
            ) : undefined
          }
          contentContainerStyle={{
            paddingBottom: insets.bottom + 110,
            flexGrow: 1,
          }}
          ItemSeparatorComponent={() => <View style={{ height: spacing.xl }} />}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load(true)}
              tintColor={colors.accent}
              colors={[colors.accent]}
            />
          }
        />
      )}



      {selectedLineup && selectedSong ? (
        singerMode ? (
          <LineupLyricsView
            key={selectedSong.lineupSongId}
            lineup={selectedLineup}
            song={selectedSong}
            songIndex={selectedSongIndex}
            onBack={() => setOpenSong(null)}
            onNavigate={(delta) => {
              const next = selectedLineup.songs[selectedSongIndex + delta];
              if (next) {
                setOpenSong({
                  lineupId: selectedLineup.id,
                  lineupSongId: next.lineupSongId,
                });
              }
            }}
          />
        ) : (
        <LineupChordView
          lineup={selectedLineup}
          song={selectedSong}
          songIndex={selectedSongIndex}
          onBack={() => setOpenSong(null)}
          onSetKey={() => {
            if (selectedSong.leaderId == null || selectedSong.leaderName == null) return;
            setKeyTarget({
              songId: selectedSong.songId,
              songTitle: selectedSong.title,
              leaderId: selectedSong.leaderId,
              leaderName: selectedSong.leaderName,
              assignedKey: selectedSong.assignedKey,
            });
          }}
          onManageSinger={() => router.push('/singers')}
          onTransposeChange={(value) => {
            updateSongTranspose(selectedSong.songId, value)
              .then(() => load(true))
              .catch((error) =>
                showToast(error instanceof Error ? error.message : String(error), 'error'),
              );
          }}
          bassMode={chordPreferences.bassMode}
          hideBassNotes={chordPreferences.hideBassNotes}
          onNavigate={(delta) => {
            const next = selectedLineup.songs[selectedSongIndex + delta];
            if (next) {
              setOpenSong({
                lineupId: selectedLineup.id,
                lineupSongId: next.lineupSongId,
              });
            }
          }}
        />
        )
      ) : null}

      <KeyPickerSheet
        visible={keyTarget != null}
        title={`${keyTarget?.songTitle ?? 'Song'} · ${keyTarget?.leaderName ?? 'Singer'}`}
        selected={keyTarget?.assignedKey ?? null}
        onSelect={(key) => {
          if (!keyTarget || !key) return;
          assignSingerKey(keyTarget.songId, keyTarget.leaderId, key)
            .then(() => {
              showToast(`Saved ${key} for ${keyTarget.leaderName}.`);
              setKeyTarget(null);
              return load(true);
            })
            .catch((keyError) =>
              showToast(
                keyError instanceof Error ? keyError.message : String(keyError),
                'error',
              ),
            );
        }}
        onClose={() => setKeyTarget(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingTop: 8,
  },
  addButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
});
