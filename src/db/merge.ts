import { getDatabase } from '@/db/client';
import {
  cleanupUnreferencedSingerPhotos,
  writePackagePhotos,
} from '@/db/backup';
import type { BackupDocument } from '@/domain/backup/backupFormat';
import type { BackupPackage } from '@/domain/backup/backupPackage';

export type BackupMergeOptions = {
  replaceSongs: boolean;
  replaceSingers: boolean;
};

export type BackupImportAnalysis = {
  matchedSongs: { id: number; title: string; artist: string }[];
  newSongCount: number;
  matchedSingers: { id: number; name: string }[];
  newSingerCount: number;
};

export type BackupMergeResult = {
  addedSongs: number;
  updatedSongs: number;
  addedSingers: number;
  updatedSingers: number;
  addedLineups: number;
  restoredPhotos: number;
  failedPhotos: number;
  skippedPhotos: number;
  photoPathsToWrite: string[];
};

type ExistingSinger = { id: number; name: string };

export async function analyzeBackupMatches(
  document: BackupDocument,
): Promise<BackupImportAnalysis> {
  const db = await getDatabase();
  const [existingSongs, existingSingers] = await Promise.all([
    db.getAllAsync<{ id: number }>('SELECT id FROM songs'),
    db.getAllAsync<ExistingSinger>('SELECT id, name FROM singers'),
  ]);
  const songIds = new Set(existingSongs.map((row) => row.id));
  const singerById = new Set(existingSingers.map((row) => row.id));
  const singerByName = new Set(
    existingSingers.map((row) => row.name.trim().toLowerCase()),
  );

  const matchedSongs = document.data.songs
    .filter((song) => songIds.has(song.id))
    .map((song) => ({ id: song.id, title: song.title, artist: song.artist }));
  const matchedSingers = document.data.singers
    .filter(
      (singer) =>
        singerById.has(singer.id) ||
        singerByName.has(singer.name.trim().toLowerCase()),
    )
    .map((singer) => ({ id: singer.id, name: singer.name }));

  return {
    matchedSongs,
    newSongCount: document.data.songs.length - matchedSongs.length,
    matchedSingers,
    newSingerCount: document.data.singers.length - matchedSingers.length,
  };
}

/**
 * Merge-imports a backup. It never deletes the current library or settings:
 * new songs/singers/lineups are added; existing matches are updated only when
 * the corresponding replace toggle is enabled. Existing lineups are kept.
 */
export async function mergeBackup(
  document: BackupDocument,
  options: BackupMergeOptions,
): Promise<BackupMergeResult> {
  const db = await getDatabase();
  const data = document.data;
  const existingSingers = await db.getAllAsync<ExistingSinger>(
    'SELECT id, name FROM singers',
  );
  const existingSongs = await db.getAllAsync<{ id: number }>('SELECT id FROM songs');
  const existingSongIds = new Set(existingSongs.map((row) => row.id));
  const existingBatches = await db.getAllAsync<{ id: number }>(
    'SELECT id FROM import_batches',
  );
  const existingBatchIds = new Set(existingBatches.map((row) => row.id));
  const existingLineupDates = new Set(
    (
      await db.getAllAsync<{ lineup_date: string }>('SELECT lineup_date FROM lineups')
    ).map((row) => row.lineup_date),
  );

  const singerById = new Map<number, number>(
    existingSingers.map((singer) => [singer.id, singer.id]),
  );
  const singerByName = new Map<string, number>(
    existingSingers.map((singer) => [singer.name.trim().toLowerCase(), singer.id]),
  );
  const singerIdMap = new Map<number, number>();
  const songIdMap = new Map<number, number>();
  const writableSongIds = new Set<number>();
  const batchIdMap = new Map<number, number>();
  const legacyIdMap = new Map<number, number>();
  const grantedPhotoPaths = new Set<string>();
  let addedSongs = 0;
  let updatedSongs = 0;
  let addedSingers = 0;
  let updatedSingers = 0;
  let addedLineups = 0;

  await db.withTransactionAsync(async () => {
    for (const singer of data.singers) {
      let actualId = singerById.get(singer.id);
      if (actualId == null) {
        actualId = singerByName.get(singer.name.trim().toLowerCase());
      }
      if (actualId == null) {
        await db.runAsync(
          `INSERT INTO singers(id, name, archived_at, photo_path, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          singer.id,
          singer.name,
          singer.archivedAt,
          singer.photoPath ?? null,
          singer.createdAt,
          singer.updatedAt,
        );
        actualId = singer.id;
        addedSingers += 1;
        singerById.set(singer.id, singer.id);
        singerByName.set(singer.name.trim().toLowerCase(), singer.id);
        if (singer.photoPath) grantedPhotoPaths.add(singer.photoPath);
      } else if (options.replaceSingers) {
        const nameKey = singer.name.trim().toLowerCase();
        const nameOwner = singerByName.get(nameKey);
        const canRename = nameOwner == null || nameOwner === actualId;
        await db.runAsync(
          `UPDATE singers
           SET name = ?, archived_at = ?, photo_path = ?, updated_at = ?
           WHERE id = ?`,
          canRename ? singer.name : (existingSingers.find((row) => row.id === actualId)?.name ?? singer.name),
          singer.archivedAt,
          singer.photoPath ?? null,
          singer.updatedAt,
          actualId,
        );
        updatedSingers += 1;
        if (canRename) {
          for (const [key, value] of singerByName) {
            if (value === actualId) singerByName.delete(key);
          }
          singerByName.set(nameKey, actualId);
        }
        if (singer.photoPath) grantedPhotoPaths.add(singer.photoPath);
      }
      singerIdMap.set(singer.id, actualId);
    }

    for (const batch of data.importBatches) {
      if (existingBatchIds.has(batch.id)) {
        batchIdMap.set(batch.id, batch.id);
      } else {
        await db.runAsync(
          `INSERT INTO import_batches(
            id, file_name, file_sha256, imported_at, source_row_count
          ) VALUES (?, ?, ?, ?, ?)`,
          batch.id,
          batch.fileName,
          batch.fileSha256,
          batch.importedAt,
          batch.sourceRowCount,
        );
        batchIdMap.set(batch.id, batch.id);
      }
    }

    for (const song of data.songs) {
      songIdMap.set(song.id, song.id);
      if (existingSongIds.has(song.id)) {
        if (!options.replaceSongs) continue;
        await db.runAsync(
          `UPDATE songs SET
            title = ?, artist = ?, bpm = ?, time_signature = ?, original_key = ?,
            transpose_value = ?, intro = ?, verse = ?, pre_chorus = ?, chorus = ?,
            instrumental = ?, bridge = ?, outro = ?,
            created_at = ?, updated_at = ?
           WHERE id = ?`,
          song.title,
          song.artist,
          song.bpm,
          song.timeSignature,
          song.originalKey,
          song.transposeValue ?? 0,
          song.intro,
          song.verse,
          song.preChorus,
          song.chorus,
          song.instrumental,
          song.bridge,
          song.outro,
          song.createdAt,
          song.updatedAt,
          song.id,
        );
        updatedSongs += 1;
        writableSongIds.add(song.id);
        if (typeof song.lyrics === 'string') {
          await db.runAsync(
            `INSERT INTO song_lyrics(song_id, lyrics) VALUES (?, ?)
             ON CONFLICT(song_id) DO UPDATE SET lyrics = excluded.lyrics`,
            song.id,
            song.lyrics,
          );
        }
      } else {
        await db.runAsync(
          `INSERT INTO songs(
            id, title, artist, bpm, time_signature, original_key, transpose_value,
            intro, verse, pre_chorus, chorus, instrumental, bridge, outro,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          song.id,
          song.title,
          song.artist,
          song.bpm,
          song.timeSignature,
          song.originalKey,
          song.transposeValue ?? 0,
          song.intro,
          song.verse,
          song.preChorus,
          song.chorus,
          song.instrumental,
          song.bridge,
          song.outro,
          song.createdAt,
          song.updatedAt,
        );
        addedSongs += 1;
        writableSongIds.add(song.id);
        if (typeof song.lyrics === 'string') {
          await db.runAsync(
            'INSERT INTO song_lyrics(song_id, lyrics) VALUES (?, ?)',
            song.id,
            song.lyrics,
          );
        }
      }
    }

    const writableIds = [...writableSongIds];
    for (let index = 0; index < writableIds.length; index += 400) {
      const ids = writableIds.slice(index, index + 400);
      const placeholders = ids.map(() => '?').join(', ');
      await db.runAsync(
        `DELETE FROM song_singer_keys WHERE song_id IN (${placeholders})`,
        ...ids,
      );
      await db.runAsync(
        `DELETE FROM legacy_current_keys WHERE song_id IN (${placeholders})`,
        ...ids,
      );
    }

    for (const legacy of data.legacyCurrentKeys) {
      if (!writableSongIds.has(legacy.songId)) continue;
      const actualSongId = songIdMap.get(legacy.songId);
      const actualBatchId = batchIdMap.get(legacy.batchId);
      if (actualSongId == null || actualBatchId == null) {
        throw new Error('The export has a broken old-key reference.');
      }
      const result = await db.runAsync(
        `INSERT INTO legacy_current_keys(
          batch_id, song_id, source_row_number,
          legacy_current_key, legacy_original_key,
          conversion_source_key, source_key_corrected, target_original_key,
          confidence, review_state, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        actualBatchId,
        actualSongId,
        legacy.sourceRowNumber,
        legacy.legacyCurrentKey,
        legacy.legacyOriginalKey,
        legacy.conversionSourceKey,
        legacy.sourceKeyCorrected ? 1 : 0,
        legacy.targetOriginalKey,
        legacy.confidence,
        legacy.reviewState,
        legacy.createdAt,
        legacy.updatedAt,
      );
      legacyIdMap.set(legacy.id, result.lastInsertRowId);
    }

    for (const assignment of data.assignments) {
      if (!writableSongIds.has(assignment.songId)) continue;
      const actualSongId = songIdMap.get(assignment.songId);
      const actualSingerId = singerIdMap.get(assignment.singerId);
      if (actualSongId == null || actualSingerId == null) {
        throw new Error('The export has a broken singer reference.');
      }
      const actualLegacyId =
        assignment.legacyCurrentKeyId == null
          ? null
          : (legacyIdMap.get(assignment.legacyCurrentKeyId) ?? null);
      if (assignment.legacyCurrentKeyId != null && actualLegacyId == null) {
        throw new Error('The export has a broken old-key link.');
      }
      await db.runAsync(
        `INSERT INTO song_singer_keys(
          song_id, singer_id, assigned_key, legacy_current_key_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        actualSongId,
        actualSingerId,
        assignment.assignedKey,
        actualLegacyId,
        assignment.createdAt,
        assignment.updatedAt,
      );
    }

    // Add missing lineups only; existing dates are never replaced.
    const lineupIdMap = new Map<number, number>();
    for (const lineup of data.lineups) {
      if (existingLineupDates.has(lineup.date)) continue;
      const leaderId =
        lineup.songLeaderId == null
          ? null
          : (singerIdMap.get(lineup.songLeaderId) ?? null);
      if (lineup.songLeaderId != null && leaderId == null) continue;
      const result = await db.runAsync(
        `INSERT INTO lineups(
          lineup_date, leadership_mode, song_leader_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?)`,
        lineup.date,
        lineup.mode,
        leaderId,
        lineup.createdAt,
        lineup.updatedAt,
      );
      lineupIdMap.set(lineup.id, result.lastInsertRowId);
      existingLineupDates.add(lineup.date);
      addedLineups += 1;
    }

    for (const entry of data.lineupSongs) {
      const actualLineupId = lineupIdMap.get(entry.lineupId);
      if (actualLineupId == null) continue;
      const actualSongId = songIdMap.get(entry.songId);
      if (actualSongId == null) continue;
      const leaderId =
        entry.songLeaderId == null
          ? null
          : (singerIdMap.get(entry.songLeaderId) ?? null);
      if (entry.songLeaderId != null && leaderId == null) continue;
      await db.runAsync(
        `INSERT INTO lineup_songs(
          lineup_id, song_id, song_leader_id, position, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        actualLineupId,
        actualSongId,
        leaderId,
        entry.position,
        entry.createdAt,
        entry.updatedAt,
      );
    }

    const foreignKeyIssues = await db.getAllAsync('PRAGMA foreign_key_check');
    if (foreignKeyIssues.length > 0) {
      throw new Error('Import referential integrity check failed.');
    }
  });

  return {
    addedSongs,
    updatedSongs,
    addedSingers,
    updatedSingers,
    addedLineups,
    restoredPhotos: 0,
    failedPhotos: 0,
    skippedPhotos: 0,
    photoPathsToWrite: [...grantedPhotoPaths],
  };
}

export async function mergeBackupPackage(
  packageData: BackupPackage,
  options: BackupMergeOptions,
): Promise<BackupMergeResult> {
  const result = await mergeBackup(packageData.document, options);
  const granted = new Set(result.photoPathsToWrite);
  const photos = packageData.photos.filter((photo) => granted.has(photo.path));
  let restoredPhotos = 0;
  let failedPhotos = 0;
  if (photos.length > 0) {
    const failed = await writePackagePhotos(photos);
    failedPhotos = failed.size;
    if (failed.size > 0) {
      const db = await getDatabase();
      for (const path of failed) {
        await db.runAsync(
          'UPDATE singers SET photo_path = NULL WHERE photo_path = ?',
          path,
        );
      }
    }
    restoredPhotos = photos.length - failed.size;
  }
  await cleanupUnreferencedSingerPhotos();
  return {
    ...result,
    restoredPhotos,
    failedPhotos,
    skippedPhotos: packageData.skippedPhotoCount,
  };
}
