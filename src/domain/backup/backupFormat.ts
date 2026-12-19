import { SHARP_KEYS } from '@/domain/music/notes';
import { isSafeSingerPhotoPath } from '@/domain/singerPhotos/paths';

export const BACKUP_FORMAT = 'chord-storage-backup';
export const BACKUP_VERSION = 4;

export type BackupSong = {
  id: number;
  title: string;
  artist: string;
  bpm: number | null;
  timeSignature: string | null;
  originalKey: string;
  transposeValue: number;
  intro: string;
  verse: string;
  preChorus: string;
  chorus: string;
  instrumental: string;
  bridge: string;
  outro: string;
  /** Optional one-to-one lyrics. Older exports do not contain this field. */
  lyrics?: string;
  /** Legacy export-only fields; no longer stored in the database. */
  isHome?: boolean;
  homeAddedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BackupSinger = {
  id: number;
  name: string;
  archivedAt: string | null;
  photoPath: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BackupAssignment = {
  id: number;
  songId: number;
  singerId: number;
  assignedKey: string;
  legacyCurrentKeyId: number | null;
  createdAt: string;
  updatedAt: string;
};

export type BackupImportBatch = {
  id: number;
  fileName: string;
  fileSha256: string;
  importedAt: string;
  sourceRowCount: number;
};

export type BackupLegacyCurrentKey = {
  id: number;
  batchId: number;
  songId: number;
  sourceRowNumber: number;
  legacyCurrentKey: string;
  legacyOriginalKey: string;
  conversionSourceKey: string;
  sourceKeyCorrected: boolean;
  targetOriginalKey: string;
  confidence: string;
  reviewState: string;
  createdAt: string;
  updatedAt: string;
};

export type BackupLineup = {
  id: number;
  date: string;
  mode: 'single' | 'multiple';
  songLeaderId: number | null;
  createdAt: string;
  updatedAt: string;
};

export type BackupLineupSong = {
  id: number;
  lineupId: number;
  songId: number;
  songLeaderId: number | null;
  position: number;
  createdAt: string;
  updatedAt: string;
};

export type BackupData = {
  songs: BackupSong[];
  singers: BackupSinger[];
  assignments: BackupAssignment[];
  importBatches: BackupImportBatch[];
  legacyCurrentKeys: BackupLegacyCurrentKey[];
  settings: Record<string, string>;
  lineups: BackupLineup[];
  lineupSongs: BackupLineupSong[];
};

export type BackupScope = 'full' | 'songs';

export type BackupDocument = {
  format: typeof BACKUP_FORMAT;
  version: number;
  schemaVersion: number;
  createdAt: string;
  appVersion: string;
  /** Absent in older exports; those are full-library replacements. */
  exportScope?: BackupScope;
  data: BackupData;
};

export function createBackupDocument(
  data: BackupData,
  appVersion: string,
  exportScope: BackupScope = 'full',
): BackupDocument {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: 4,
    createdAt: new Date().toISOString(),
    appVersion,
    exportScope,
    data,
  };
}

export function parseBackupDocument(text: string): BackupDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid export file.');
  const document = parsed as Partial<BackupDocument>;
  if (document.format !== BACKUP_FORMAT) {
    throw new Error('This is not a Chord Storage V2 export file.');
  }
  if (![1, 2, 3, BACKUP_VERSION].includes(document.version ?? 0)) {
    throw new Error(`Unsupported export version ${String(document.version)}.`);
  }
  if (!document.data || typeof document.data !== 'object') {
    throw new Error('The export file is missing its data section.');
  }
  if (
    document.exportScope != null &&
    document.exportScope !== 'full' &&
    document.exportScope !== 'songs'
  ) {
    throw new Error('The export file has an invalid scope.');
  }
  const data = document.data as BackupData;
  // Backups before v4 predate the per-song transpose value.
  for (const song of data.songs ?? []) {
    const candidate = song as BackupData['songs'][number] & { transposeValue?: number };
    candidate.transposeValue = candidate.transposeValue ?? 0;
  }
  // Version 1 JSON backups predate singer pictures.
  for (const singer of data.singers ?? []) {
    const candidate = singer as BackupData['singers'][number] & {
      photoPath?: string | null;
    };
    candidate.photoPath = candidate.photoPath ?? null;
  }
  // Version 1 and 2 backups predate dated lineups.
  const withLineups = data as BackupData & {
    lineups?: BackupLineup[];
    lineupSongs?: BackupLineupSong[];
  };
  withLineups.lineups = withLineups.lineups ?? [];
  withLineups.lineupSongs = withLineups.lineupSongs ?? [];
  validateBackupData(withLineups);
  return { ...document, data } as BackupDocument;
}

export function validateBackupData(data: BackupData): void {
  if (!Array.isArray(data.songs) || !Array.isArray(data.singers)) {
    throw new Error('The export file is missing songs or singers.');
  }
  for (const collection of [
    data.assignments,
    data.importBatches,
    data.legacyCurrentKeys,
    data.lineups,
    data.lineupSongs,
  ]) {
    if (!Array.isArray(collection)) throw new Error('The export data is malformed.');
  }
  if (!data.settings || typeof data.settings !== 'object') {
    throw new Error('The export file is missing app settings.');
  }

  const songIds = new Set<number>();
  for (const song of data.songs) {
    assertId(song.id, 'song');
    if (songIds.has(song.id)) throw new Error(`Duplicate song id ${song.id}.`);
    songIds.add(song.id);
    assertText(song.title, `song ${song.id} title`);
    assertText(song.artist, `song ${song.id} artist`, true);
    if (song.bpm != null && (!Number.isInteger(song.bpm) || song.bpm < 0)) {
      throw new Error(`Invalid BPM for song ${song.id}.`);
    }
    assertKey(song.originalKey, `song ${song.id} Original Key`);
    if (
      !Number.isInteger(song.transposeValue) ||
      song.transposeValue < -12 ||
      song.transposeValue > 12
    ) {
      throw new Error(`Invalid transpose value for song ${song.id}.`);
    }
    for (const field of ['intro', 'verse', 'preChorus', 'chorus', 'instrumental', 'bridge', 'outro'] as const) {
      assertText(song[field], `song ${song.id} ${field}`, true);
    }
    if (song.timeSignature != null && typeof song.timeSignature !== 'string') {
      throw new Error(`Invalid time signature for song ${song.id}.`);
    }
    if (song.lyrics != null && typeof song.lyrics !== 'string') {
      throw new Error(`Invalid lyrics for song ${song.id}.`);
    }
    if (song.homeAddedAt != null && typeof song.homeAddedAt !== 'string') {
      throw new Error(`Invalid Lineup timestamp for song ${song.id}.`);
    }
    assertText(song.createdAt, `song ${song.id} createdAt`);
    assertText(song.updatedAt, `song ${song.id} updatedAt`);
  }

  const singerIds = new Set<number>();
  const singerNames = new Set<string>();
  const singerPhotoPaths = new Set<string>();
  for (const singer of data.singers) {
    assertId(singer.id, 'singer');
    if (singerIds.has(singer.id)) throw new Error(`Duplicate singer id ${singer.id}.`);
    singerIds.add(singer.id);
    assertText(singer.name, `singer ${singer.id} name`);
    const normalizedName = singer.name.trim().toLowerCase();
    if (singerNames.has(normalizedName)) throw new Error(`Duplicate singer name "${singer.name}".`);
    singerNames.add(normalizedName);
    if (singer.archivedAt != null && typeof singer.archivedAt !== 'string') {
      throw new Error(`Invalid archive state for singer ${singer.id}.`);
    }
    if (singer.photoPath != null) {
      if (!isSafeSingerPhotoPath(singer.photoPath)) {
        throw new Error(`Invalid picture path for singer ${singer.id}.`);
      }
      if (singerPhotoPaths.has(singer.photoPath)) {
        throw new Error('A singer picture is referenced more than once.');
      }
      singerPhotoPaths.add(singer.photoPath);
    }
    assertText(singer.createdAt, `singer ${singer.id} createdAt`);
    assertText(singer.updatedAt, `singer ${singer.id} updatedAt`);
  }

  const batchIds = new Set<number>();
  for (const batch of data.importBatches) {
    assertId(batch.id, 'import batch');
    if (batchIds.has(batch.id)) throw new Error(`Duplicate import batch id ${batch.id}.`);
    batchIds.add(batch.id);
    assertText(batch.fileName, `import batch ${batch.id} fileName`);
    assertText(batch.fileSha256, `import batch ${batch.id} hash`);
    assertText(batch.importedAt, `import batch ${batch.id} importedAt`);
    if (!Number.isInteger(batch.sourceRowCount) || batch.sourceRowCount < 0) {
      throw new Error(`Invalid import batch row count ${batch.id}.`);
    }
  }

  const legacyIds = new Set<number>();
  for (const legacy of data.legacyCurrentKeys) {
    assertId(legacy.id, 'legacy key');
    if (legacyIds.has(legacy.id)) throw new Error(`Duplicate legacy key id ${legacy.id}.`);
    legacyIds.add(legacy.id);
    if (!songIds.has(legacy.songId)) throw new Error(`Legacy key ${legacy.id} references a missing song.`);
    if (!batchIds.has(legacy.batchId)) throw new Error(`Legacy key ${legacy.id} references a missing import batch.`);
    assertKey(legacy.legacyCurrentKey, `legacy key ${legacy.id}`);
    assertKey(legacy.legacyOriginalKey, `legacy key ${legacy.id} original`);
    assertKey(legacy.conversionSourceKey, `legacy key ${legacy.id} source`);
    assertKey(legacy.targetOriginalKey, `legacy key ${legacy.id} target`);
    if (!Number.isInteger(legacy.sourceRowNumber) || legacy.sourceRowNumber < 1) {
      throw new Error(`Invalid source row for legacy key ${legacy.id}.`);
    }
    if (!['normal', 'advisory', 'needs_review', 'no_content'].includes(legacy.confidence)) {
      throw new Error(`Invalid confidence for legacy key ${legacy.id}.`);
    }
    if (!['not_required', 'pending', 'confirmed'].includes(legacy.reviewState)) {
      throw new Error(`Invalid review state for legacy key ${legacy.id}.`);
    }
    if (typeof legacy.sourceKeyCorrected !== 'boolean') {
      throw new Error(`Invalid correction flag for legacy key ${legacy.id}.`);
    }
  }


  const lineupIds = new Set<number>();
  const lineupDates = new Set<string>();
  for (const lineup of data.lineups) {
    assertId(lineup.id, 'lineup');
    if (lineupIds.has(lineup.id)) throw new Error(`Duplicate lineup id ${lineup.id}.`);
    lineupIds.add(lineup.id);
    if (!isValidDateString(lineup.date)) throw new Error(`Invalid date for lineup ${lineup.id}.`);
    if (lineupDates.has(lineup.date)) throw new Error(`Duplicate lineup date ${lineup.date}.`);
    lineupDates.add(lineup.date);
    if (lineup.mode !== 'single' && lineup.mode !== 'multiple') {
      throw new Error(`Invalid leadership mode for lineup ${lineup.id}.`);
    }
    if (lineup.mode === 'single' && lineup.songLeaderId == null) {
      throw new Error(`Lineup ${lineup.id} needs a song leader.`);
    }
    if (lineup.mode === 'multiple' && lineup.songLeaderId != null) {
      throw new Error(`Lineup ${lineup.id} must not have a lineup-level leader.`);
    }
    if (lineup.songLeaderId != null && !singerIds.has(lineup.songLeaderId)) {
      throw new Error(`Lineup ${lineup.id} references a missing singer.`);
    }
    assertText(lineup.createdAt, `lineup ${lineup.id} createdAt`);
    assertText(lineup.updatedAt, `lineup ${lineup.id} updatedAt`);
  }

  const lineupSongPairs = new Set<string>();
  for (const entry of data.lineupSongs) {
    assertId(entry.id, 'lineup song');
    if (!lineupIds.has(entry.lineupId)) {
      throw new Error(`Lineup song ${entry.id} references a missing lineup.`);
    }
    if (!songIds.has(entry.songId)) {
      throw new Error(`Lineup song ${entry.id} references a missing song.`);
    }
    if (entry.songLeaderId != null && !singerIds.has(entry.songLeaderId)) {
      throw new Error(`Lineup song ${entry.id} references a missing singer.`);
    }
    if (entry.songLeaderId != null && !Number.isInteger(entry.position)) {
      throw new Error(`Invalid position for lineup song ${entry.id}.`);
    }
    if (!Number.isInteger(entry.position) || entry.position < 0) {
      throw new Error(`Invalid position for lineup song ${entry.id}.`);
    }
    const pair = `${entry.lineupId}:${entry.songId}`;
    if (lineupSongPairs.has(pair)) {
      throw new Error('A song appears more than once in a lineup.');
    }
    lineupSongPairs.add(pair);
    assertText(entry.createdAt, `lineup song ${entry.id} createdAt`);
    assertText(entry.updatedAt, `lineup song ${entry.id} updatedAt`);
  }

  const assignmentKeys = new Set<string>();
  const legacyLinks = new Set<number>();
  for (const assignment of data.assignments) {
    assertId(assignment.id, 'assignment');
    if (!songIds.has(assignment.songId)) throw new Error(`Assignment ${assignment.id} references a missing song.`);
    if (!singerIds.has(assignment.singerId)) throw new Error(`Assignment ${assignment.id} references a missing singer.`);
    assertKey(assignment.assignedKey, `assignment ${assignment.id}`);
    const pair = `${assignment.songId}:${assignment.singerId}`;
    if (assignmentKeys.has(pair)) throw new Error('A singer has more than one key on a song.');
    assignmentKeys.add(pair);
    if (assignment.legacyCurrentKeyId != null) {
      if (!legacyIds.has(assignment.legacyCurrentKeyId)) {
        throw new Error(`Assignment ${assignment.id} references a missing legacy key.`);
      }
      if (legacyLinks.has(assignment.legacyCurrentKeyId)) {
        throw new Error('A legacy key is linked to more than one assignment.');
      }
      legacyLinks.add(assignment.legacyCurrentKeyId);
    }
  }
}

function assertId(id: number, label: string) {
  if (!Number.isInteger(id) || id <= 0) throw new Error(`Invalid ${label} id.`);
}

function assertText(value: unknown, label: string, allowEmpty = false): asserts value is string {
  if (typeof value !== 'string' || (!allowEmpty && value.trim() === '')) {
    throw new Error(`Invalid ${label}.`);
  }
}

function isValidDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function assertKey(value: unknown, label: string) {
  if (typeof value !== 'string' || !(SHARP_KEYS as readonly string[]).includes(value)) {
    throw new Error(`Invalid ${label}.`);
  }
}
