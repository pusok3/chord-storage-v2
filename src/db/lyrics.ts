import { getDatabase } from '@/db/client';
import { nowIso } from '@/lib/time';

export type LyricsSongInput = {
  title: string;
  artist: string;
  lyrics: string;
};

export function normalizeLyrics(value: string): string {
  return value.replace(/\r\n?/g, '\n');
}

export async function getSongLyrics(songId: number): Promise<string> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ lyrics: string }>(
    'SELECT lyrics FROM song_lyrics WHERE song_id = ?',
    songId,
  );
  return row?.lyrics ?? '';
}

async function upsertLyrics(
  db: Awaited<ReturnType<typeof getDatabase>>,
  songId: number,
  lyrics: string,
) {
  await db.runAsync(
    `INSERT INTO song_lyrics(song_id, lyrics) VALUES (?, ?)
     ON CONFLICT(song_id) DO UPDATE SET lyrics = excluded.lyrics`,
    songId,
    lyrics,
  );
}

/**
 * Saves lyrics only. Chord data, keys, BPM, and time signature are left
 * untouched, so a singer can never overwrite the musician's arrangement.
 */
export async function saveSongLyrics(songId: number, lyrics: string): Promise<void> {
  const db = await getDatabase();
  const now = nowIso();
  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ id: number }>(
      'SELECT id FROM songs WHERE id = ?',
      songId,
    );
    if (!existing) throw new Error('Song not found.');
    await upsertLyrics(db, songId, normalizeLyrics(lyrics));
    await db.runAsync('UPDATE songs SET updated_at = ? WHERE id = ?', now, songId);
    await db.runAsync(
      "UPDATE creator_sync_tags SET locally_edited = 1 WHERE song_id = ? AND role = 'singer'",
      songId,
    );
  });
}

/**
 * Creates a song from the singer library. The required chord fields start
 * empty (C major by default) so the song is also usable in the musician view.
 */
export async function createLyricsSong(input: LyricsSongInput): Promise<number> {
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
      ) VALUES (?, ?, NULL, NULL, 'C', '', '', '', '', '', '', '', ?, ?)`,
      input.title.trim(),
      input.artist,
      now,
      now,
    );
    songId = Number(result.lastInsertRowId);
    await upsertLyrics(db, songId, normalizeLyrics(input.lyrics));
  });
  return songId;
}

export async function updateLyricsSong(
  songId: number,
  input: LyricsSongInput,
): Promise<void> {
  if (!input.title.trim()) throw new Error('Title is required.');
  const db = await getDatabase();
  const now = nowIso();
  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ id: number }>(
      'SELECT id FROM songs WHERE id = ?',
      songId,
    );
    if (!existing) throw new Error('Song not found.');
    await db.runAsync(
      'UPDATE songs SET title = ?, artist = ?, updated_at = ? WHERE id = ?',
      input.title.trim(),
      input.artist,
      now,
      songId,
    );
    await upsertLyrics(db, songId, normalizeLyrics(input.lyrics));
    await db.runAsync(
      "UPDATE creator_sync_tags SET locally_edited = 1 WHERE song_id = ? AND role = 'singer'",
      songId,
    );
  });
}
