import { getDatabase } from '@/db/client';
import type { KeyName } from '@/domain/music/notes';
import { nowIso } from '@/lib/time';

export type LeadershipMode = 'single' | 'multiple';

export type LineupLeader = {
  id: number;
  name: string;
  photoPath: string | null;
  archived: boolean;
};

export type LineupSong = {
  lineupSongId: number;
  lineupId: number;
  songId: number;
  title: string;
  artist: string;
  originalKey: KeyName;
  transposeValue: number;
  bpm: number | null;
  timeSignature: string | null;
  intro: string;
  verse: string;
  preChorus: string;
  chorus: string;
  instrumental: string;
  bridge: string;
  outro: string;
  hasLyrics: boolean;
  position: number;
  /** Per-song suggestion/history. In single mode the effective leader is lineup-level. */
  storedLeaderId: number | null;
  leaderId: number | null;
  leaderName: string | null;
  leaderPhotoPath: string | null;
  leaderArchived: boolean;
  assignedKey: KeyName | null;
};

export type Lineup = {
  id: number;
  date: string;
  mode: LeadershipMode;
  singleLeader: LineupLeader | null;
  songs: LineupSong[];
  leaders: LineupLeader[];
  missingLeaderCount: number;
  missingKeyCount: number;
  missingLyricsCount: number;
  ready: boolean;
};

type LineupRow = {
  id: number;
  lineup_date: string;
  leadership_mode: LeadershipMode;
  song_leader_id: number | null;
  leader_name: string | null;
  leader_photo_path: string | null;
  leader_archived_at: string | null;
};

type LineupSongRow = {
  lineup_song_id: number;
  lineup_id: number;
  song_id: number;
  stored_leader_id: number | null;
  position: number;
  title: string;
  artist: string;
  original_key: KeyName;
  transpose_value: number;
  bpm: number | null;
  time_signature: string | null;
  intro: string;
  verse: string;
  pre_chorus: string;
  chorus: string;
  instrumental: string;
  bridge: string;
  outro: string;
  has_lyrics: number;
  effective_leader_id: number | null;
  leader_name: string | null;
  leader_photo_path: string | null;
  leader_archived_at: string | null;
  assigned_key: KeyName | null;
};

export type LineupSongInput = {
  songId: number;
  leaderId: number | null;
};

export type LineupInput = {
  date: string;
  mode: LeadershipMode;
  leaderId: number | null;
  songs: LineupSongInput[];
};

const LINEUP_SELECT = `
  SELECT l.id, l.lineup_date, l.leadership_mode, l.song_leader_id,
         sl.name AS leader_name, sl.photo_path AS leader_photo_path,
         sl.archived_at AS leader_archived_at
  FROM lineups l
  LEFT JOIN singers sl ON sl.id = l.song_leader_id
`;

const LINEUP_SONG_SELECT = `
  SELECT ls.id AS lineup_song_id, ls.lineup_id, ls.song_id,
         ls.song_leader_id AS stored_leader_id, ls.position,
         s.title, s.artist, s.original_key, s.transpose_value, s.bpm, s.time_signature,
         s.intro, s.verse, s.pre_chorus, s.chorus, s.instrumental, s.bridge, s.outro,
         EXISTS (
           SELECT 1 FROM song_lyrics sl
           WHERE sl.song_id = s.id AND length(trim(sl.lyrics)) > 0
         ) AS has_lyrics,
         CASE WHEN l.leadership_mode = 'single' THEN l.song_leader_id
              ELSE ls.song_leader_id END AS effective_leader_id,
         eff.name AS leader_name, eff.photo_path AS leader_photo_path,
         eff.archived_at AS leader_archived_at,
         ssk.assigned_key
  FROM lineup_songs ls
  JOIN lineups l ON l.id = ls.lineup_id
  JOIN songs s ON s.id = ls.song_id
  LEFT JOIN singers eff
    ON eff.id = CASE WHEN l.leadership_mode = 'single' THEN l.song_leader_id
                     ELSE ls.song_leader_id END
  LEFT JOIN song_singer_keys ssk
    ON ssk.song_id = ls.song_id AND ssk.singer_id = eff.id
`;

function mapLeader(
  id: number | null,
  name: string | null,
  photoPath: string | null,
  archivedAt: string | null,
): LineupLeader | null {
  if (id == null || name == null) return null;
  return { id, name, photoPath, archived: archivedAt != null };
}

function assembleLineups(
  lineupRows: LineupRow[],
  songRows: LineupSongRow[],
): Lineup[] {
  const songsByLineup = new Map<number, LineupSong[]>();
  for (const row of songRows) {
    const songs = songsByLineup.get(row.lineup_id) ?? [];
    songs.push({
      lineupSongId: row.lineup_song_id,
      lineupId: row.lineup_id,
      songId: row.song_id,
      title: row.title,
      artist: row.artist,
      originalKey: row.original_key,
      transposeValue: row.transpose_value,
      bpm: row.bpm,
      timeSignature: row.time_signature,
      intro: row.intro,
      verse: row.verse,
      preChorus: row.pre_chorus,
      chorus: row.chorus,
      instrumental: row.instrumental,
      bridge: row.bridge,
      outro: row.outro,
      hasLyrics: row.has_lyrics === 1,
      position: row.position,
      storedLeaderId: row.stored_leader_id,
      leaderId: row.effective_leader_id,
      leaderName: row.leader_name,
      leaderPhotoPath: row.leader_photo_path,
      leaderArchived: row.leader_archived_at != null,
      assignedKey: row.assigned_key,
    });
    songsByLineup.set(row.lineup_id, songs);
  }

  return lineupRows.map((row) => {
    const songs = (songsByLineup.get(row.id) ?? []).sort(
      (a, b) => a.position - b.position || a.lineupSongId - b.lineupSongId,
    );
    const singleLeader = mapLeader(
      row.song_leader_id,
      row.leader_name,
      row.leader_photo_path,
      row.leader_archived_at,
    );
    const leaderMap = new Map<number, LineupLeader>();
    let missingLeaderCount = 0;
    let missingKeyCount = 0;
    let missingLyricsCount = 0;
    for (const song of songs) {
      if (!song.hasLyrics) missingLyricsCount += 1;
      if (song.leaderId == null || song.leaderName == null) {
        missingLeaderCount += 1;
        continue;
      }
      if (!leaderMap.has(song.leaderId)) {
        leaderMap.set(song.leaderId, {
          id: song.leaderId,
          name: song.leaderName,
          photoPath: song.leaderPhotoPath,
          archived: song.leaderArchived,
        });
      }
      if (song.assignedKey == null) missingKeyCount += 1;
    }
    const leaders = [...leaderMap.values()].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
    );
    return {
      id: row.id,
      date: row.lineup_date,
      mode: row.leadership_mode,
      singleLeader,
      songs,
      leaders,
      missingLeaderCount,
      missingKeyCount,
      missingLyricsCount,
      ready:
        songs.length > 0 &&
        missingLeaderCount === 0 &&
        missingKeyCount === 0,
    };
  });
}

export async function listLineupDates(): Promise<string[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ lineup_date: string }>(
    'SELECT lineup_date FROM lineups ORDER BY lineup_date ASC',
  );
  return rows.map((row) => row.lineup_date);
}

export async function listLineups(): Promise<Lineup[]> {
  const db = await getDatabase();
  const [lineupRows, songRows] = await Promise.all([
    db.getAllAsync<LineupRow>(`${LINEUP_SELECT} ORDER BY l.lineup_date ASC, l.id ASC`),
    db.getAllAsync<LineupSongRow>(
      `${LINEUP_SONG_SELECT} ORDER BY ls.lineup_id ASC, ls.position ASC, ls.id ASC`,
    ),
  ]);
  return assembleLineups(lineupRows, songRows);
}

export async function getLineup(id: number): Promise<Lineup | null> {
  const db = await getDatabase();
  const [lineupRows, songRows] = await Promise.all([
    db.getAllAsync<LineupRow>(`${LINEUP_SELECT} WHERE l.id = ?`, id),
    db.getAllAsync<LineupSongRow>(
      `${LINEUP_SONG_SELECT} WHERE ls.lineup_id = ?
       ORDER BY ls.position ASC, ls.id ASC`,
      id,
    ),
  ]);
  return assembleLineups(lineupRows, songRows)[0] ?? null;
}

function assertDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('Choose a valid lineup date.');
  }
  const [year, month, day] = date.split('-').map(Number);
  const value = new Date(Date.UTC(year, month - 1, day));
  if (
    value.getUTCFullYear() !== year ||
    value.getUTCMonth() !== month - 1 ||
    value.getUTCDate() !== day
  ) {
    throw new Error('Choose a valid lineup date.');
  }
}

function validateShape(input: LineupInput) {
  assertDate(input.date);
  if (input.mode !== 'single' && input.mode !== 'multiple') {
    throw new Error('Choose a leadership mode.');
  }
  if (input.mode === 'single' && input.leaderId == null) {
    throw new Error('Choose the singer who leads this lineup.');
  }
  if (input.mode === 'multiple' && input.leaderId != null) {
    throw new Error('Multiple-leader lineups use a leader on each song.');
  }
  const seen = new Set<number>();
  for (const song of input.songs) {
    if (seen.has(song.songId)) {
      throw new Error('A song can appear only once in a lineup.');
    }
    seen.add(song.songId);
  }
}

async function activeSingerIds() {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ id: number }>(
    'SELECT id FROM singers WHERE archived_at IS NULL',
  );
  return new Set(rows.map((row) => row.id));
}

function validateLeaderChange(
  id: number | null,
  existing: Set<number>,
  active: Set<number>,
) {
  if (id == null) return;
  if (existing.has(id)) return;
  if (!active.has(id)) {
    throw new Error('Choose an available singer for new lineup assignments.');
  }
}

function friendlyUniqueDate(error: unknown): never {
  if (String(error).toLowerCase().includes('unique')) {
    throw new Error('A lineup already exists for that date.');
  }
  throw error;
}

export async function createLineup(input: LineupInput): Promise<number> {
  validateShape(input);
  const db = await getDatabase();
  const active = await activeSingerIds();
  const existing = new Set<number>();
  if (input.leaderId != null) validateLeaderChange(input.leaderId, existing, active);
  for (const song of input.songs) {
    validateLeaderChange(song.leaderId, existing, active);
  }

  const now = nowIso();
  let lineupId = 0;
  try {
    await db.withTransactionAsync(async () => {
      const result = await db.runAsync(
        `INSERT INTO lineups
          (lineup_date, leadership_mode, song_leader_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        input.date,
        input.mode,
        input.mode === 'single' ? input.leaderId : null,
        now,
        now,
      );
      lineupId = Number(result.lastInsertRowId);
      for (let index = 0; index < input.songs.length; index += 1) {
        const song = input.songs[index];
        const storedLeaderId =
          input.mode === 'single' ? song.leaderId ?? input.leaderId : song.leaderId;
        await db.runAsync(
          `INSERT INTO lineup_songs
            (lineup_id, song_id, song_leader_id, position, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          lineupId,
          song.songId,
          storedLeaderId,
          index,
          now,
          now,
        );
      }
    });
    return lineupId;
  } catch (error) {
    return friendlyUniqueDate(error);
  }
}

export async function updateLineup(id: number, input: LineupInput): Promise<void> {
  validateShape(input);
  const existing = await getLineup(id);
  if (!existing) throw new Error('Lineup not found.');
  const db = await getDatabase();
  const active = await activeSingerIds();
  const existingLeaderIds = new Set<number>();
  if (existing.singleLeader) existingLeaderIds.add(existing.singleLeader.id);
  for (const song of existing.songs) {
    if (song.storedLeaderId != null) existingLeaderIds.add(song.storedLeaderId);
    if (song.leaderId != null) existingLeaderIds.add(song.leaderId);
  }

  validateLeaderChange(input.leaderId, existingLeaderIds, active);
  for (const song of input.songs) {
    validateLeaderChange(song.leaderId, existingLeaderIds, active);
  }

  const now = nowIso();
  try {
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `UPDATE lineups
         SET lineup_date = ?, leadership_mode = ?, song_leader_id = ?, updated_at = ?
         WHERE id = ?`,
        input.date,
        input.mode,
        input.mode === 'single' ? input.leaderId : null,
        now,
        id,
      );
      await db.runAsync('DELETE FROM lineup_songs WHERE lineup_id = ?', id);
      for (let index = 0; index < input.songs.length; index += 1) {
        const song = input.songs[index];
        const storedLeaderId =
          input.mode === 'single' ? song.leaderId ?? input.leaderId : song.leaderId;
        await db.runAsync(
          `INSERT INTO lineup_songs
            (lineup_id, song_id, song_leader_id, position, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          id,
          song.songId,
          storedLeaderId,
          index,
          now,
          now,
        );
      }
    });
  } catch (error) {
    friendlyUniqueDate(error);
  }
}

export async function deleteLineup(id: number): Promise<void> {
  const db = await getDatabase();
  const result = await db.runAsync('DELETE FROM lineups WHERE id = ?', id);
  if (result.changes === 0) throw new Error('Lineup not found.');
}

export async function getLeaderKeyLookup(
  songIds: number[],
  singerIds: number[],
): Promise<Record<number, Record<number, KeyName>>> {
  if (songIds.length === 0 || singerIds.length === 0) return {};
  const db = await getDatabase();
  const songPlaceholders = songIds.map(() => '?').join(',');
  const singerPlaceholders = singerIds.map(() => '?').join(',');
  const rows = await db.getAllAsync<{
    song_id: number;
    singer_id: number;
    assigned_key: KeyName;
  }>(
    `SELECT song_id, singer_id, assigned_key
     FROM song_singer_keys
     WHERE song_id IN (${songPlaceholders})
       AND singer_id IN (${singerPlaceholders})`,
    ...songIds,
    ...singerIds,
  );
  const map: Record<number, Record<number, KeyName>> = {};
  for (const row of rows) {
    map[row.song_id] ??= {};
    map[row.song_id][row.singer_id] = row.assigned_key;
  }
  return map;
}


/**
 * Singers who are actually on at least one dated lineup. Single lineups count
 * their one leader; multiple lineups count each song's assigned leader.
 */
export async function listLineupSingerIds(): Promise<Set<number>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ singer_id: number }>(
    `SELECT song_leader_id AS singer_id
     FROM lineups
     WHERE leadership_mode = 'single' AND song_leader_id IS NOT NULL
     UNION
     SELECT ls.song_leader_id AS singer_id
     FROM lineup_songs ls
     JOIN lineups l ON l.id = ls.lineup_id
     WHERE l.leadership_mode = 'multiple' AND ls.song_leader_id IS NOT NULL`,
  );
  return new Set(rows.map((row) => row.singer_id));
}

/**
 * Singers selected for this particular song in any dated lineup. Used for the
 * per-song ACTIVE labels in singer key lists.
 */
export async function listLineupSingerIdsForSong(songId: number): Promise<Set<number>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ singer_id: number }>(
    `SELECT DISTINCT
       CASE WHEN l.leadership_mode = 'single' THEN l.song_leader_id
            ELSE ls.song_leader_id END AS singer_id
     FROM lineup_songs ls
     JOIN lineups l ON l.id = ls.lineup_id
     WHERE ls.song_id = ?
       AND (CASE WHEN l.leadership_mode = 'single' THEN l.song_leader_id
                 ELSE ls.song_leader_id END) IS NOT NULL`,
    songId,
  );
  return new Set(rows.map((row) => row.singer_id));
}
