import { Directory, File, Paths } from 'expo-file-system';

import { getDatabase } from '@/db/client';
import {
  BackupAssignment,
  BackupData,
  BackupDocument,
  BackupImportBatch,
  BackupLegacyCurrentKey,
  BackupLineup,
  BackupLineupSong,
  BackupSinger,
  BackupSong,
  createBackupDocument,
  parseBackupDocument,
} from '@/domain/backup/backupFormat';
import { subsetBackupForSongs } from '@/domain/backup/backupSubset';
import {
  buildBackupZip,
  type BackupPackage,
  type BackupPhotoFile,
} from '@/domain/backup/backupPackage';
import {
  isSafeSingerPhotoPath,
  isSupportedImageBytes,
  SINGER_PHOTOS_DIR,
} from '@/domain/singerPhotos/paths';
import {
  cleanupOrphanedSingerPhotos,
  deleteSingerPhotoFile,
} from '@/lib/singerPhotos';

type SongRow = {
  id: number;
  title: string;
  artist: string;
  bpm: number | null;
  time_signature: string | null;
  original_key: string;
  transpose_value: number;
  intro: string;
  verse: string;
  pre_chorus: string;
  chorus: string;
  instrumental: string;
  bridge: string;
  outro: string;
  created_at: string;
  updated_at: string;
};

export async function createFullBackup(appVersion: string): Promise<BackupDocument> {
  const db = await getDatabase();
  const [
    songs,
    singers,
    assignments,
    importBatches,
    legacyCurrentKeys,
    lineups,
    lineupSongs,
    settingsRows,
  ] = await Promise.all([
      db.getAllAsync<SongRow>('SELECT * FROM songs ORDER BY id'),
      db.getAllAsync<{
        id: number;
        name: string;
        archived_at: string | null;
        photo_path: string | null;
        created_at: string;
        updated_at: string;
      }>('SELECT * FROM singers ORDER BY id'),
      db.getAllAsync<{
        id: number;
        song_id: number;
        singer_id: number;
        assigned_key: string;
        legacy_current_key_id: number | null;
        created_at: string;
        updated_at: string;
      }>('SELECT * FROM song_singer_keys ORDER BY id'),
      db.getAllAsync<{
        id: number;
        file_name: string;
        file_sha256: string;
        imported_at: string;
        source_row_count: number;
      }>('SELECT * FROM import_batches ORDER BY id'),
      db.getAllAsync<{
        id: number;
        batch_id: number;
        song_id: number;
        source_row_number: number;
        legacy_current_key: string;
        legacy_original_key: string;
        conversion_source_key: string;
        source_key_corrected: number;
        target_original_key: string;
        confidence: string;
        review_state: string;
        created_at: string;
        updated_at: string;
      }>('SELECT * FROM legacy_current_keys ORDER BY id'),
      db.getAllAsync<{
        id: number;
        lineup_date: string;
        leadership_mode: 'single' | 'multiple';
        song_leader_id: number | null;
        created_at: string;
        updated_at: string;
      }>('SELECT * FROM lineups ORDER BY id'),
      db.getAllAsync<{
        id: number;
        lineup_id: number;
        song_id: number;
        song_leader_id: number | null;
        position: number;
        created_at: string;
        updated_at: string;
      }>('SELECT * FROM lineup_songs ORDER BY lineup_id, position, id'),
      db.getAllAsync<{ key: string; value: string | null }>(
        'SELECT * FROM app_settings ORDER BY key',
      ),
    ]);

  const lyricRows = await db.getAllAsync<{ song_id: number; lyrics: string }>(
    'SELECT song_id, lyrics FROM song_lyrics',
  );
  const lyricsBySong = new Map(lyricRows.map((row) => [row.song_id, row.lyrics]));

  const data: BackupData = {
    songs: songs.map(
      (row): BackupSong => ({
        id: row.id,
        title: row.title,
        artist: row.artist,
        bpm: row.bpm,
        timeSignature: row.time_signature,
        originalKey: row.original_key,
        transposeValue: row.transpose_value,
        intro: row.intro,
        verse: row.verse,
        preChorus: row.pre_chorus,
        chorus: row.chorus,
        instrumental: row.instrumental,
        bridge: row.bridge,
        outro: row.outro,
        lyrics: lyricsBySong.get(row.id) ?? '',
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }),
    ),
    singers: singers.map(
      (row): BackupSinger => ({
        id: row.id,
        name: row.name,
        archivedAt: row.archived_at,
        photoPath: row.photo_path,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }),
    ),
    assignments: assignments.map(
      (row): BackupAssignment => ({
        id: row.id,
        songId: row.song_id,
        singerId: row.singer_id,
        assignedKey: row.assigned_key,
        legacyCurrentKeyId: row.legacy_current_key_id,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }),
    ),
    importBatches: importBatches.map(
      (row): BackupImportBatch => ({
        id: row.id,
        fileName: row.file_name,
        fileSha256: row.file_sha256,
        importedAt: row.imported_at,
        sourceRowCount: row.source_row_count,
      }),
    ),
    legacyCurrentKeys: legacyCurrentKeys.map(
      (row): BackupLegacyCurrentKey => ({
        id: row.id,
        batchId: row.batch_id,
        songId: row.song_id,
        sourceRowNumber: row.source_row_number,
        legacyCurrentKey: row.legacy_current_key,
        legacyOriginalKey: row.legacy_original_key,
        conversionSourceKey: row.conversion_source_key,
        sourceKeyCorrected: row.source_key_corrected === 1,
        targetOriginalKey: row.target_original_key,
        confidence: row.confidence,
        reviewState: row.review_state,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }),
    ),
    lineups: lineups.map(
      (row): BackupLineup => ({
        id: row.id,
        date: row.lineup_date,
        mode: row.leadership_mode,
        songLeaderId: row.song_leader_id,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }),
    ),
    lineupSongs: lineupSongs.map(
      (row): BackupLineupSong => ({
        id: row.id,
        lineupId: row.lineup_id,
        songId: row.song_id,
        songLeaderId: row.song_leader_id,
        position: row.position,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }),
    ),
    settings: Object.fromEntries(settingsRows.map((row) => [row.key, row.value ?? ''])),
  };

  return createBackupDocument(data, appVersion);
}

export async function parseAndValidateBackupText(text: string): Promise<BackupDocument> {
  return parseBackupDocument(text);
}

export async function createBackupZipFromLibrary(
  appVersion: string,
  songIds?: number[],
  singerIds?: number[],
): Promise<{
  bytes: Uint8Array;
  document: BackupDocument;
  photoCount: number;
  missingPhotoCount: number;
}> {
  const fullDocument = await createFullBackup(appVersion);
  const document =
    (songIds && songIds.length > 0) || (singerIds && singerIds.length > 0)
      ? subsetBackupForSongs(fullDocument, songIds ?? [], singerIds ?? [])
      : fullDocument;
  const photos: BackupPhotoFile[] = [];
  let missingPhotoCount = 0;

  if (document.data.singers.some((singer) => singer.photoPath != null)) {
    const directory = new Directory(Paths.document, SINGER_PHOTOS_DIR);
    if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  }

  for (const singer of document.data.singers) {
    if (!singer.photoPath) continue;
    if (!isSafeSingerPhotoPath(singer.photoPath)) {
      singer.photoPath = null;
      missingPhotoCount += 1;
      continue;
    }
    try {
      const file = new File(Paths.document, singer.photoPath);
      if (!file.exists || file.size === 0) throw new Error('missing');
      const bytes = await file.bytes();
      if (!isSupportedImageBytes(bytes)) throw new Error('invalid');
      photos.push({ path: singer.photoPath, bytes });
    } catch {
      singer.photoPath = null;
      missingPhotoCount += 1;
    }
  }

  const bytes = await buildBackupZip(document, photos);
  return {
    bytes,
    document,
    photoCount: photos.length,
    missingPhotoCount,
  };
}

export async function writePackagePhotos(photos: BackupPhotoFile[]): Promise<Set<string>> {
  const failed = new Set<string>();
  const directory = new Directory(Paths.document, SINGER_PHOTOS_DIR);
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  for (const photo of photos) {
    if (!isSafeSingerPhotoPath(photo.path) || !isSupportedImageBytes(photo.bytes)) {
      failed.add(photo.path);
      continue;
    }
    try {
      const destination = new File(Paths.document, photo.path);
      if (destination.exists) destination.delete();
      destination.create({ intermediates: true, overwrite: true });
      await destination.write(photo.bytes);
    } catch {
      failed.add(photo.path);
      deleteSingerPhotoFile(photo.path);
    }
  }
  return failed;
}

export async function cleanupUnreferencedSingerPhotos(): Promise<number> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ photo_path: string }>(
    'SELECT photo_path FROM singers WHERE photo_path IS NOT NULL',
  );
  return cleanupOrphanedSingerPhotos(rows.map((row) => row.photo_path));
}

export async function restoreBackupPackage(packageData: BackupPackage): Promise<{
  restoredPhotos: number;
  failedPhotos: number;
  skippedPhotos: number;
}> {
  await restoreFullBackup(packageData.document);
  const failedPaths = await writePackagePhotos(packageData.photos);

  if (failedPaths.size > 0) {
    const db = await getDatabase();
    for (const path of failedPaths) {
      await db.runAsync(
        'UPDATE singers SET photo_path = NULL WHERE photo_path = ?',
        path,
      );
    }
  }

  await cleanupUnreferencedSingerPhotos();
  return {
    restoredPhotos: packageData.photos.length - failedPaths.size,
    failedPhotos: failedPaths.size,
    skippedPhotos: packageData.skippedPhotoCount,
  };
}


type ExistingSinger = { id: number; name: string };

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/**
 * Imports the songs in a selected-song export without touching unrelated
 * library data. Existing songs with the same IDs are overwritten; songs that
 * no longer exist are re-added. Singers are reused by ID or name, and only
 * missing singers are inserted. Lineups and settings are deliberately kept.
 */
export async function restoreSelectedBackup(document: BackupDocument): Promise<{
  addedSongs: number;
  updatedSongs: number;
  addedSingers: number;
  addedPhotoPaths: Set<string>;
}> {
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

  const singerById = new Map<number, number>(
    existingSingers.map((singer) => [singer.id, singer.id]),
  );
  const singerByName = new Map<string, number>(
    existingSingers.map((singer) => [singer.name.trim().toLowerCase(), singer.id]),
  );
  const singerIdMap = new Map<number, number>();
  const batchIdMap = new Map<number, number>();
  const songIdMap = new Map<number, number>();
  const legacyIdMap = new Map<number, number>();
  const addedPhotoPaths = new Set<string>();
  let addedSongs = 0;
  let updatedSongs = 0;
  let addedSingers = 0;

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
        if (singer.photoPath) addedPhotoPaths.add(singer.photoPath);
        singerById.set(singer.id, singer.id);
        singerByName.set(singer.name.trim().toLowerCase(), singer.id);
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
      if (existingSongIds.has(song.id)) {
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
        songIdMap.set(song.id, song.id);
        updatedSongs += 1;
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
        songIdMap.set(song.id, song.id);
        addedSongs += 1;
        if (typeof song.lyrics === 'string') {
          await db.runAsync(
            'INSERT INTO song_lyrics(song_id, lyrics) VALUES (?, ?)',
            song.id,
            song.lyrics,
          );
        }
      }
    }

    const importedSongIds = [...songIdMap.values()];
    for (const songChunk of chunk(importedSongIds, 400)) {
      const placeholders = songChunk.map(() => '?').join(', ');
      await db.runAsync(
        `DELETE FROM song_singer_keys WHERE song_id IN (${placeholders})`,
        ...songChunk,
      );
      await db.runAsync(
        `DELETE FROM legacy_current_keys WHERE song_id IN (${placeholders})`,
        ...songChunk,
      );
    }

    for (const legacy of data.legacyCurrentKeys) {
      const actualSongId = songIdMap.get(legacy.songId);
      const actualBatchId = batchIdMap.get(legacy.batchId);
      if (actualSongId == null || actualBatchId == null) {
        throw new Error('The selected-song export has a broken legacy-key reference.');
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
      const actualSongId = songIdMap.get(assignment.songId);
      const actualSingerId = singerIdMap.get(assignment.singerId);
      if (actualSongId == null || actualSingerId == null) {
        throw new Error('The selected-song export has a broken singer reference.');
      }
      const actualLegacyId =
        assignment.legacyCurrentKeyId == null
          ? null
          : (legacyIdMap.get(assignment.legacyCurrentKeyId) ?? null);
      if (assignment.legacyCurrentKeyId != null && actualLegacyId == null) {
        throw new Error('The selected-song export has a broken legacy-key link.');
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

    const foreignKeyIssues = await db.getAllAsync('PRAGMA foreign_key_check');
    if (foreignKeyIssues.length > 0) {
      throw new Error('Selected-song import referential integrity check failed.');
    }
  });

  return { addedSongs, updatedSongs, addedSingers, addedPhotoPaths };
}

export async function restoreSelectedBackupPackage(
  packageData: BackupPackage,
): Promise<{
  addedSongs: number;
  updatedSongs: number;
  addedSingers: number;
  restoredPhotos: number;
  failedPhotos: number;
  skippedPhotos: number;
}> {
  const result = await restoreSelectedBackup(packageData.document);
  const photos = packageData.photos.filter((photo) => result.addedPhotoPaths.has(photo.path));
  if (photos.length > 0) {
    const failedPaths = await writePackagePhotos(photos);
    if (failedPaths.size > 0) {
      const db = await getDatabase();
      for (const path of failedPaths) {
        await db.runAsync(
          'UPDATE singers SET photo_path = NULL WHERE photo_path = ?',
          path,
        );
      }
    }
    return {
      ...result,
      restoredPhotos: photos.length - failedPaths.size,
      failedPhotos: failedPaths.size,
      skippedPhotos: packageData.skippedPhotoCount,
    };
  }
  return {
    ...result,
    restoredPhotos: 0,
    failedPhotos: 0,
    skippedPhotos: packageData.skippedPhotoCount,
  };
}

export async function restoreFullBackup(document: BackupDocument): Promise<void> {
  const db = await getDatabase();
  const data = document.data;
  const singerIds = new Set(data.singers.map((singer) => singer.id));

  const sanitizedSettings = { ...data.settings };
  const activeSinger = Number(sanitizedSettings.active_singer_id ?? '');
  if (!Number.isInteger(activeSinger) || !singerIds.has(activeSinger)) {
    sanitizedSettings.active_singer_id = '';
  }
  if (!['system', 'light', 'dark'].includes(sanitizedSettings.theme_mode ?? '')) {
    sanitizedSettings.theme_mode = 'system';
  }

  await db.withTransactionAsync(async () => {
    // This is whole-dataset restoration, not singer-management deletion.
    // Every profile in the backup (including archived profiles) is reinserted.
    // Clear temporary lineups before songs/singers because both are referenced.
    await db.execAsync('DELETE FROM lineups');
    await db.execAsync('DELETE FROM song_singer_keys');
    await db.execAsync('DELETE FROM legacy_current_keys');
    await db.execAsync('DELETE FROM import_batches');
    await db.execAsync('DELETE FROM song_lyrics');
    await db.execAsync('DELETE FROM songs');
    await db.execAsync('DELETE FROM singers');
    await db.execAsync('DELETE FROM app_settings');

    for (const singer of data.singers) {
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
    }

    for (const batch of data.importBatches) {
      await db.runAsync(
        `INSERT INTO import_batches(id, file_name, file_sha256, imported_at, source_row_count)
         VALUES (?, ?, ?, ?, ?)`,
        batch.id,
        batch.fileName,
        batch.fileSha256,
        batch.importedAt,
        batch.sourceRowCount,
      );
    }

    for (const song of data.songs) {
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
      if (typeof song.lyrics === 'string') {
        await db.runAsync(
          'INSERT INTO song_lyrics(song_id, lyrics) VALUES (?, ?)',
          song.id,
          song.lyrics,
        );
      }
    }

    for (const legacy of data.legacyCurrentKeys) {
      await db.runAsync(
        `INSERT INTO legacy_current_keys(
          id, batch_id, song_id, source_row_number,
          legacy_current_key, legacy_original_key,
          conversion_source_key, source_key_corrected, target_original_key,
          confidence, review_state, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        legacy.id,
        legacy.batchId,
        legacy.songId,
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
    }

    for (const assignment of data.assignments) {
      await db.runAsync(
        `INSERT INTO song_singer_keys(
          id, song_id, singer_id, assigned_key, legacy_current_key_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        assignment.id,
        assignment.songId,
        assignment.singerId,
        assignment.assignedKey,
        assignment.legacyCurrentKeyId,
        assignment.createdAt,
        assignment.updatedAt,
      );
    }

    for (const lineup of data.lineups) {
      await db.runAsync(
        `INSERT INTO lineups(
          id, lineup_date, leadership_mode, song_leader_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        lineup.id,
        lineup.date,
        lineup.mode,
        lineup.songLeaderId,
        lineup.createdAt,
        lineup.updatedAt,
      );
    }

    for (const entry of data.lineupSongs) {
      await db.runAsync(
        `INSERT INTO lineup_songs(
          id, lineup_id, song_id, song_leader_id, position, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        entry.id,
        entry.lineupId,
        entry.songId,
        entry.songLeaderId,
        entry.position,
        entry.createdAt,
        entry.updatedAt,
      );
    }

    for (const [key, value] of Object.entries(sanitizedSettings)) {
      await db.runAsync(
        'INSERT INTO app_settings(key, value) VALUES (?, ?)',
        key,
        value,
      );
    }

    const foreignKeyIssues = await db.getAllAsync('PRAGMA foreign_key_check');
    if (foreignKeyIssues.length > 0) {
      throw new Error('Backup referential integrity check failed.');
    }
  });
}
