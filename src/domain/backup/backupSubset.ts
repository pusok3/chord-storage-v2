import { validateBackupData, type BackupDocument } from '@/domain/backup/backupFormat';

/**
 * Builds a portable export for only the chosen songs. It keeps the singers
 * and key assignments used by those songs (plus any legacy rows and import
 * batches they refer to), but deliberately omits lineups and unrelated songs.
 */
export function subsetBackupForSongs(
  document: BackupDocument,
  songIds: number[],
  singerIds: number[] = [],
): BackupDocument {
  const selectedSongIds = new Set(songIds);
  const selectedSingerIds = new Set(singerIds);
  if (selectedSongIds.size === 0 && selectedSingerIds.size === 0) {
    throw new Error('Choose at least one song or singer to export.');
  }

  const data = document.data;
  // Selecting a singer pulls in every song that has a saved key for them,
  // so the singer's picture and song/keys data travel together.
  for (const assignment of data.assignments) {
    if (selectedSingerIds.has(assignment.singerId)) {
      selectedSongIds.add(assignment.songId);
    }
  }

  const songs = data.songs.filter((song) => selectedSongIds.has(song.id));
  if (selectedSongIds.size > 0 && songs.length === 0) {
    throw new Error('None of the chosen songs were found.');
  }
  const assignments = data.assignments.filter((row) =>
    selectedSongIds.has(row.songId),
  );
  const legacyCurrentKeys = data.legacyCurrentKeys.filter((row) =>
    selectedSongIds.has(row.songId),
  );
  const batchIds = new Set(legacyCurrentKeys.map((row) => row.batchId));
  const importBatches = data.importBatches.filter((row) => batchIds.has(row.id));
  const singerIdsOnSongs = new Set(assignments.map((row) => row.singerId));
  const singers = data.singers.filter(
    (singer) =>
      selectedSingerIds.has(singer.id) || singerIdsOnSongs.has(singer.id),
  );

  const subset = {
    ...data,
    songs,
    singers,
    assignments,
    importBatches,
    legacyCurrentKeys,
    lineups: [],
    lineupSongs: [],
  };
  validateBackupData(subset);
  return { ...document, exportScope: 'songs', data: subset };
}
