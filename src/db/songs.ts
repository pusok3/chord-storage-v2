import { getDatabase } from '@/db/client';
import type {
  Song,
  SongChartFields,
  SongInput,
  SongSummary,
  SingerKeyRow,
} from '@/db/types';
import type { KeyName } from '@/domain/music/notes';
import type { AppMode } from '@/domain/appMode';
import { nowIso } from '@/lib/time';

type SongRow = {
  id: number;
  title: string;
  artist: string;
  bpm: number | null;
  time_signature: string | null;
  original_key: KeyName;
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

type SongSummaryRow = Pick<
  SongRow,
  | 'id'
  | 'title'
  | 'artist'
  | 'original_key'
  | 'updated_at'
> & {
  active_key: KeyName | null;
  on_lineup: number;
  creator_patch_number: number | null;
  creator_locally_edited: number;
  has_lyrics: number;
};

export type SongSort = 'recent' | 'title' | 'artist' | 'lineup';
export type SingerKeyChoice = {
  singerId: number;
  key: KeyName | null;
};

function mapSong(row: SongRow): Song {
  return {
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
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSummary(row: SongSummaryRow): SongSummary {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    originalKey: row.original_key,
    updatedAt: row.updated_at,
    assignmentKey: row.active_key,
    onLineup: row.on_lineup === 1,
    creatorPatchNumber: row.creator_patch_number,
    creatorLocallyEdited: row.creator_locally_edited === 1,
    hasLyrics: row.has_lyrics === 1,
  };
}

function escapeLike(value: string): string {
  return value.replace(/[!%_]/g, '!$&');
}

export async function listSongSummaries(options: {
  query?: string;
  sort?: SongSort;
  activeSingerId?: number | null;
  creatorRole?: AppMode;
}): Promise<SongSummary[]> {
  const db = await getDatabase();
  const query = options.query?.trim() ?? '';
  const escaped = escapeLike(query);
  const orderBy =
    options.sort === 'title'
      ? 's.title COLLATE NOCASE ASC, s.artist COLLATE NOCASE ASC, s.id ASC'
      : options.sort === 'artist'
        ? 's.artist COLLATE NOCASE ASC, s.title COLLATE NOCASE ASC, s.id ASC'
        : options.sort === 'lineup'
          ? `(
               SELECT MIN(l.lineup_date)
               FROM lineup_songs ls
               JOIN lineups l ON l.id = ls.lineup_id
               WHERE ls.song_id = s.id
                 AND l.lineup_date >= date('now','localtime')
             ) ASC,
             (
               SELECT MIN(ls.position)
               FROM lineup_songs ls
               JOIN lineups l ON l.id = ls.lineup_id
               WHERE ls.song_id = s.id
                 AND l.lineup_date >= date('now','localtime')
             ) ASC,
             s.title COLLATE NOCASE ASC, s.id ASC`
          : 's.updated_at DESC, s.id DESC';

  const conditions: string[] = [];
  const args: (string | number)[] = [
    options.activeSingerId ?? 0,
    options.creatorRole ?? 'musician',
  ];
  if (query) {
    conditions.push(`(s.title LIKE ? ESCAPE '!' OR s.artist LIKE ? ESCAPE '!')`);
    args.push(`%${escaped}%`, `%${escaped}%`);
  }
  if (options.sort === 'lineup') {
    conditions.push(`EXISTS (
      SELECT 1 FROM lineup_songs ls
      JOIN lineups l ON l.id = ls.lineup_id
      WHERE ls.song_id = s.id
        AND l.lineup_date >= date('now','localtime')
    )`);
  }

  const rows = await db.getAllAsync<SongSummaryRow>(
    `SELECT s.id, s.title, s.artist, s.original_key, s.updated_at,
            ssk.assigned_key AS active_key,
            cst.patch_number AS creator_patch_number,
            COALESCE(cst.locally_edited, 0) AS creator_locally_edited,
            EXISTS (
              SELECT 1 FROM song_lyrics sl
              WHERE sl.song_id = s.id AND length(trim(sl.lyrics)) > 0
            ) AS has_lyrics,
            EXISTS (
              SELECT 1 FROM lineup_songs ls
              JOIN lineups l ON l.id = ls.lineup_id
              WHERE ls.song_id = s.id
                AND l.lineup_date >= date('now','localtime')
            ) AS on_lineup
     FROM songs s
     LEFT JOIN song_singer_keys ssk
       ON ssk.song_id = s.id AND ssk.singer_id = ?
     LEFT JOIN creator_sync_tags cst ON cst.song_id = s.id AND cst.role = ?
     ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
     ORDER BY ${orderBy}`,
    ...args,
  );
  return rows.map(mapSummary);
}

export async function listAllSongs(): Promise<Song[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<SongRow>(
    'SELECT * FROM songs ORDER BY created_at ASC, id ASC',
  );
  return rows.map(mapSong);
}

export async function getSong(id: number): Promise<Song | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<SongRow>('SELECT * FROM songs WHERE id = ?', id);
  return row ? mapSong(row) : null;
}

export async function countSongs(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM songs');
  return row?.count ?? 0;
}

export async function listSongSingerRows(songId: number): Promise<{
  active: SingerKeyRow[];
  archived: SingerKeyRow[];
}> {
  const db = await getDatabase();
  const activeRows = await db.getAllAsync<{
    singer_id: number;
    name: string;
    photo_path: string | null;
    archived_at: string | null;
    assigned_key: KeyName | null;
  }>(
    `SELECT sg.id AS singer_id, sg.name, sg.photo_path, sg.archived_at, ssk.assigned_key
     FROM singers sg
     LEFT JOIN song_singer_keys ssk
       ON ssk.singer_id = sg.id AND ssk.song_id = ?
     WHERE sg.archived_at IS NULL
     ORDER BY sg.name COLLATE NOCASE, sg.id`,
    songId,
  );

  const archivedRows = await db.getAllAsync<{
    singer_id: number;
    name: string;
    photo_path: string | null;
    archived_at: string | null;
    assigned_key: KeyName | null;
  }>(
    `SELECT sg.id AS singer_id, sg.name, sg.photo_path, sg.archived_at, ssk.assigned_key
     FROM singers sg
     JOIN song_singer_keys ssk
       ON ssk.singer_id = sg.id AND ssk.song_id = ?
     WHERE sg.archived_at IS NOT NULL
     ORDER BY sg.name COLLATE NOCASE, sg.id`,
    songId,
  );

  const mapRow = (row: (typeof activeRows)[number]): SingerKeyRow => ({
    singerId: row.singer_id,
    singerName: row.name,
    singerPhotoPath: row.photo_path,
    archived: row.archived_at != null,
    archivedAt: row.archived_at,
    assignedKey: row.assigned_key,
  });

  return {
    active: activeRows.map(mapRow),
    archived: archivedRows.map(mapRow),
  };
}

async function getActiveSingerIds(db: Awaited<ReturnType<typeof getDatabase>>) {
  const rows = await db.getAllAsync<{ id: number }>(
    'SELECT id FROM singers WHERE archived_at IS NULL',
  );
  return new Set(rows.map((row) => row.id));
}

async function applyActiveSingerAssignments(
  db: Awaited<ReturnType<typeof getDatabase>>,
  songId: number,
  choices: SingerKeyChoice[],
) {
  const activeIds = await getActiveSingerIds(db);
  for (const choice of choices) {
    if (!activeIds.has(choice.singerId)) {
      throw new Error('The singer roster changed. Reopen this song and try again.');
    }
  }

  const existingRows = await db.getAllAsync<{
    singer_id: number;
    assigned_key: KeyName;
  }>(
    `SELECT ssk.singer_id, ssk.assigned_key
     FROM song_singer_keys ssk
     JOIN singers sg ON sg.id = ssk.singer_id
     WHERE ssk.song_id = ? AND sg.archived_at IS NULL`,
    songId,
  );
  const existing = new Map(existingRows.map((row) => [row.singer_id, row.assigned_key]));
  const selected = new Map(
    choices
      .filter((choice): choice is { singerId: number; key: KeyName } => choice.key != null)
      .map((choice) => [choice.singerId, choice.key]),
  );
  const now = nowIso();

  for (const singerId of activeIds) {
    const chosen = selected.get(singerId) ?? null;
    const current = existing.get(singerId) ?? null;
    if (chosen === current) continue;

    if (chosen == null) {
      await db.runAsync(
        'DELETE FROM song_singer_keys WHERE song_id = ? AND singer_id = ?',
        songId,
        singerId,
      );
    } else {
      await db.runAsync(
        `INSERT INTO song_singer_keys
          (song_id, singer_id, assigned_key, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(song_id, singer_id) DO UPDATE SET
           assigned_key = excluded.assigned_key,
           updated_at = excluded.updated_at`,
        songId,
        singerId,
        chosen,
        now,
        now,
      );
    }
  }
}

export async function createSong(
  input: SongInput,
  assignments: SingerKeyChoice[] = [],
): Promise<number> {
  if (!input.title.trim()) throw new Error('Title is required.');
  const db = await getDatabase();
  const now = nowIso();
  let songId = 0;

  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      `INSERT INTO songs (
        title, artist, bpm, time_signature, original_key,
        intro, verse, pre_chorus, chorus, instrumental, bridge, outro,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      input.title.trim(),
      input.artist,
      input.bpm,
      input.timeSignature,
      input.originalKey,
      input.intro,
      input.verse,
      input.preChorus,
      input.chorus,
      input.instrumental,
      input.bridge,
      input.outro,
      now,
      now,
    );
    songId = Number(result.lastInsertRowId);

    if (assignments.length > 0) {
      await applyActiveSingerAssignments(db, songId, assignments);
    }
  });
  return songId;
}

export async function updateSong(
  id: number,
  input: SongInput,
  assignments: SingerKeyChoice[] = [],
): Promise<void> {
  if (!input.title.trim()) throw new Error('Title is required.');
  const db = await getDatabase();
  const now = nowIso();

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ id: number }>(
      'SELECT id FROM songs WHERE id = ?',
      id,
    );
    if (!existing) throw new Error('Song not found.');

    await db.runAsync(
      `UPDATE songs SET
        title = ?, artist = ?, bpm = ?, time_signature = ?, original_key = ?,
        intro = ?, verse = ?, pre_chorus = ?, chorus = ?, instrumental = ?,
        bridge = ?, outro = ?, updated_at = ?
       WHERE id = ?`,
      input.title.trim(),
      input.artist,
      input.bpm,
      input.timeSignature,
      input.originalKey,
      input.intro,
      input.verse,
      input.preChorus,
      input.chorus,
      input.instrumental,
      input.bridge,
      input.outro,
      now,
      id,
    );

    await applyActiveSingerAssignments(db, id, assignments);
    await db.runAsync(
      "UPDATE creator_sync_tags SET locally_edited = 1 WHERE song_id = ? AND role = 'musician'",
      id,
    );
  });
}

export async function assignSingerKey(
  songId: number,
  singerId: number,
  key: KeyName,
): Promise<void> {
  const db = await getDatabase();
  const active = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM singers WHERE id = ? AND archived_at IS NULL',
    singerId,
  );
  if (!active) throw new Error('Restore this singer before editing their key.');
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO song_singer_keys
      (song_id, singer_id, assigned_key, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(song_id, singer_id) DO UPDATE SET
       assigned_key = excluded.assigned_key,
       updated_at = excluded.updated_at`,
    songId,
    singerId,
    key,
    now,
    now,
  );
  await db.runAsync(
    "UPDATE creator_sync_tags SET locally_edited = 1 WHERE song_id = ? AND role = 'musician'",
    songId,
  );
}

export async function clearSingerKey(songId: number, singerId: number): Promise<void> {
  const db = await getDatabase();
  const active = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM singers WHERE id = ? AND archived_at IS NULL',
    singerId,
  );
  if (!active) throw new Error('Restore this singer before clearing their key.');
  await db.runAsync(
    'DELETE FROM song_singer_keys WHERE song_id = ? AND singer_id = ?',
    songId,
    singerId,
  );
  await db.runAsync(
    "UPDATE creator_sync_tags SET locally_edited = 1 WHERE song_id = ? AND role = 'musician'",
    songId,
  );
}


export async function updateSongTranspose(songId: number, value: number): Promise<void> {
  if (!Number.isInteger(value) || value < -12 || value > 12) {
    throw new Error('Transpose must be a whole number between -12 and 12.');
  }
  const db = await getDatabase();
  await db.runAsync('UPDATE songs SET transpose_value = ? WHERE id = ?', value, songId);
  await db.runAsync(
    "UPDATE creator_sync_tags SET locally_edited = 1 WHERE song_id = ? AND role = 'musician'",
    songId,
  );
}

export async function deleteSong(id: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM songs WHERE id = ?', id);
}


export async function listAssignmentsForSinger(
  singerId: number,
): Promise<Record<number, KeyName>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ song_id: number; assigned_key: KeyName }>(
    'SELECT song_id, assigned_key FROM song_singer_keys WHERE singer_id = ?',
    singerId,
  );
  return Object.fromEntries(rows.map((row) => [row.song_id, row.assigned_key]));
}

export function chartFields(song: Song): SongChartFields {
  return {
    intro: song.intro,
    verse: song.verse,
    preChorus: song.preChorus,
    chorus: song.chorus,
    instrumental: song.instrumental,
    bridge: song.bridge,
    outro: song.outro,
  };
}
