import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SingerAvatar } from '@/components/SingerAvatar';
import type { Lineup, LineupSong } from '@/db/lineups';
import { formatLineupDate } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';

export function LineupCard({
  lineup,
  expanded,
  onToggle,
  onOpenSong,
  onAddSong,
  onEdit,
  hideKeyInfo = false,
}: {
  lineup: Lineup;
  expanded: boolean;
  onToggle: () => void;
  onOpenSong: (song: LineupSong) => void;
  onAddSong: () => void;
  onEdit: () => void;
  hideKeyInfo?: boolean;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const isSingle = lineup.mode === 'single';
  const singleLeader = lineup.singleLeader;
  const archivedCount = lineup.leaders.filter((leader) => leader.archived).length;
  const missingTotal = hideKeyInfo
    ? lineup.missingLeaderCount + lineup.missingLyricsCount
    : lineup.missingLeaderCount + lineup.missingKeyCount;
  const isReady = hideKeyInfo
    ? lineup.songs.length > 0 &&
      lineup.missingLeaderCount === 0 &&
      lineup.missingLyricsCount === 0
    : lineup.ready;
  const statusLabel = !lineup.songs.length
    ? 'No songs yet'
    : isReady
      ? 'Ready'
      : `${missingTotal} to finish`;
  const statusColor = isReady
    ? colors.success
    : missingTotal
      ? colors.secondary
      : colors.textMuted;

  return (
    <View
      style={[
        styles.section,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radii.lg,
        },
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${formatLineupDate(lineup.date)}, ${
          expanded ? 'hide' : 'show'
        } songs.`}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.header,
          {
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            gap: spacing.sm,
            backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
          },
        ]}>
        <View style={styles.dateRow}>
          <Text
            style={[
              typography.bodyStrong,
              { color: colors.text, flex: 1, fontSize: 17, lineHeight: 23 },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}>
            {formatLineupDate(lineup.date)}
          </Text>
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={colors.textSubtle}
          />
        </View>

        <View style={styles.metaRow}>
          {isSingle ? (
            singleLeader ? (
              <SingerAvatar
                singer={{ name: singleLeader.name, photoPath: singleLeader.photoPath }}
                size={22}
              />
            ) : (
              <Ionicons name="person-outline" size={17} color={colors.textMuted} />
            )
          ) : (
            <View style={styles.avatarStack}>
              {lineup.leaders.slice(0, 3).map((leader, index) => (
                <SingerAvatar
                  key={leader.id}
                  singer={{ name: leader.name, photoPath: leader.photoPath }}
                  size={21}
                  style={{ marginLeft: index === 0 ? 0 : -7 }}
                />
              ))}
              {lineup.leaders.length === 0 ? (
                <Ionicons name="people-outline" size={17} color={colors.textMuted} />
              ) : null}
            </View>
          )}

          <Text style={[typography.small, { color: colors.textMuted, flex: 1 }]} numberOfLines={1}>
            {isSingle
              ? singleLeader
                ? singleLeader.name
                : 'Choose a leader'
              : `${lineup.leaders.length} song ${
                  lineup.leaders.length === 1 ? 'lead' : 'leads'
                }`}
            {archivedCount ? ` · ${archivedCount} archived` : ''}
            {` · ${lineup.songs.length} ${lineup.songs.length === 1 ? 'song' : 'songs'}`}
          </Text>
          {missingTotal > 0 ? (
            <View
              style={{
                backgroundColor: colors.warningSurface,
                borderColor: colors.warning,
                borderWidth: StyleSheet.hairlineWidth,
                borderRadius: 999,
                paddingHorizontal: spacing.sm,
                paddingVertical: 2,
              }}>
              <Text style={[typography.caption, { color: colors.text }]}>
                {statusLabel}
              </Text>
            </View>
          ) : (
            <Text style={[typography.caption, { color: statusColor }]}>{statusLabel}</Text>
          )}
        </View>
      </Pressable>

      {expanded ? (
        <View style={styles.body}>
          {lineup.songs.length === 0 ? (
            <Text
              style={[
                typography.small,
                {
                  color: colors.textMuted,
                  fontStyle: 'italic',
                  paddingHorizontal: spacing.lg,
                  paddingBottom: spacing.sm,
                },
              ]}>
              No songs yet. Add a song from your library.
            </Text>
          ) : (
            lineup.songs.map((song, index) => (
              <SongRow
                key={song.lineupSongId}
                song={song}
                index={index}
                showLeader={!isSingle}
                hideKeyInfo={hideKeyInfo}
                onOpen={() => onOpenSong(song)}
              />
            ))
          )}

          <View style={[styles.actions, { paddingHorizontal: spacing.lg, gap: spacing.lg }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add a song to this lineup"
              onPress={onAddSong}
              hitSlop={8}
              style={styles.textAction}>
              <Ionicons name="add" size={17} color={colors.accent} />
              <Text style={[typography.smallStrong, { color: colors.accent }]}>Add song</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit this lineup"
              onPress={onEdit}
              hitSlop={8}
              style={styles.textAction}>
              <Ionicons name="create-outline" size={15} color={colors.textMuted} />
              <Text style={[typography.small, { color: colors.textMuted }]}>Edit lineup</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function SongRow({
  song,
  index,
  showLeader,
  hideKeyInfo,
  onOpen,
}: {
  song: LineupSong;
  index: number;
  showLeader: boolean;
  hideKeyInfo: boolean;
  onOpen: () => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const missingLeader = song.leaderId == null;
  const missingKey = !missingLeader && song.assignedKey == null;
  const keyLabel = song.assignedKey ?? song.originalKey;
  const keyColor = missingKey ? colors.textMuted : colors.accent;
  const keyBg = missingKey ? colors.surfaceMuted : colors.accentSoft;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        hideKeyInfo
          ? `${song.title} by ${song.artist || 'Unknown artist'}. Open lyrics.`
          : `${song.title} by ${song.artist || 'Unknown artist'}. ${
              missingLeader ? 'No singer.' : `Key ${keyLabel}.`
            } Open chords.`
      }
      onPress={onOpen}
      style={({ pressed }) => [
        styles.songRow,
        {
          paddingHorizontal: spacing.lg,
          paddingVertical: 10,
          gap: spacing.sm,
          borderTopColor: colors.border,
          backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
        },
      ]}>
      <Text
        style={[
          typography.caption,
          { color: colors.textSubtle, width: 17, textAlign: 'center', paddingTop: 2 },
        ]}>
        {index + 1}
      </Text>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.smallStrong, { color: colors.text }]}>{song.title}</Text>
        <Text numberOfLines={1} style={[typography.small, { color: colors.textMuted }]}>
          {song.artist || 'Unknown artist'}
          {hideKeyInfo && !song.hasLyrics ? ' · No lyrics yet' : ''}
        </Text>
        {showLeader ? (
          <View style={[styles.songLeaderLine, { gap: 5 }]}>
            {song.leaderId != null ? (
              <SingerAvatar
                singer={{ name: song.leaderName ?? 'Singer', photoPath: song.leaderPhotoPath }}
                size={17}
              />
            ) : (
              <Ionicons name="person-outline" size={14} color={colors.textMuted} />
            )}
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              {missingLeader ? 'No singer yet' : song.leaderName}
              {!missingLeader && song.leaderArchived ? ' · Archived' : ''}
            </Text>
          </View>
        ) : null}
      </View>
      {hideKeyInfo ? null : missingLeader ? (
        <Text style={[typography.caption, { color: colors.textMuted }]}>—</Text>
      ) : (
        <View
          style={[
            styles.keyPill,
            {
              backgroundColor: keyBg,
              borderColor: missingKey ? colors.border : colors.borderStrong,
              borderRadius: radii.sm,
              paddingHorizontal: spacing.sm,
              paddingVertical: 3,
            },
          ]}>
          <Text style={[typography.caption, { color: keyColor }]}>
            {missingKey ? 'Original ' : ''}
          </Text>
          <Text
            style={[
              typography.smallStrong,
              { color: keyColor, fontVariant: ['tabular-nums'] },
            ]}>
            {keyLabel}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    marginHorizontal: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  header: {},
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  body: {
    paddingBottom: 10,
  },
  songRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  songLeaderLine: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  keyPill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
    borderWidth: 1,
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    paddingBottom: 2,
  },
  textAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
});
