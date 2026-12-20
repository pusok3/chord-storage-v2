import { getDatabase } from '@/db/client';
import { getSetting, setSetting } from '@/db/settings';
import type { CreatorPatch } from '@/domain/creatorPatch';
import { CREATOR_PATCH_LOCAL_KEY } from '@/domain/creatorPatch';
import type { KeyName } from '@/domain/music/notes';
import type { AppMode } from '@/domain/appMode';
import { nowIso } from '@/lib/time';

export type CreatorTag = {
  patchNumber: number;
  locallyEdited: boolean;
  syncedAt: string;
};

export async function getAppliedCreatorPatch(): Promise<number> {
  const value = Number(await getSetting(CREATOR_PATCH_LOCAL_KEY));
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

export async function setAppliedCreatorPatch(patch: number): Promise<void> {
  await setSetting(CREATOR_PATCH_LOCAL_KEY, String(patch));
}

/**
 * Called only after the creator patch upload has fully succeeded. The local
 * song becomes creator-verified immediately and the local data version moves
 * to that patch, so the creator never has to pull their own upload.
 */
export async function markCreatorPatchUploaded(
  songId: number,
  patchNumber: number,
  role: AppMode,
): Promise<void> {
  const db = await getDatabase();
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO creator_sync_tags(song_id, role, patch_number, synced_at, locally_edited)
     VALUES (?, ?, ?, ?, 0)
     ON CONFLICT(song_id, role) DO UPDATE SET
       patch_number = excluded.patch_number,
       synced_at = excluded.synced_at,
       locally_edited = 0`,
    songId,
    role,
    patchNumber,
    now,
  );
  await setAppliedCreatorPatch(patchNumber);
}

export async function getCreatorTag(
  songId: number,
  role: AppMode,
): Promise<CreatorTag | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{
    patch_number: number;
    locally_edited: number;
    synced_at: string;
  }>(
    'SELECT patch_number, locally_edited, synced_at FROM creator_sync_tags WHERE song_id = ? AND role = ?',
    songId,
    role,
  );
  if (!row) return null;
  return {
    patchNumber: row.patch_number,
    locallyEdited: row.locally_edited === 1,
    syncedAt: row.synced_at,
  };
}

export async function markCreatorTagLocallyEdited(
  songId: number,
  role: AppMode,
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE creator_sync_tags SET locally_edited = 1 WHERE song_id = ? AND role = ?',
    songId,
    role,
  );
}

export type ApplyCreatorPatchResult = {
  action: 'added' | 'updated';
  localSongId: number;
  singersAdded: string[];
};

/**
 * Applies one creator upsert. This intentionally does not use the normal
 * updateSong path: a creator patch must overwrite the song and its assignments,
 * while ordinary local edits only mark the song as locally edited.
 */
export async function applyCreatorPatch(
  patch: CreatorPatch,
): Promise<ApplyCreatorPatchResult> {
  const db = await getDatabase();
  const now = nowIso();
  const creatorSongId = patch.song.id;
  let localSongId = 0;
  let action: 'added' | 'updated' = 'updated';
  const singersAdded: string[] = [];

  await db.withTransactionAsync(async () => {
    const mapping = await db.getFirstAsync<{ local_song_id: number }>(
      'SELECT local_song_id FROM creator_song_map WHERE creator_song_id = ?',
      creatorSongId,
    );
    let candidate: {
      id: number;
      title: string;
      artist: string;
      created_at: string;
    } | null = null;

    if (mapping) {
      candidate = await db.getFirstAsync(
        'SELECT id, title, artist, created_at FROM songs WHERE id = ?',
        mapping.local_song_id,
      );
    }
    if (!candidate) {
      const byId = await db.getFirstAsync<{
        id: number;
        title: string;
        artist: string;
        created_at: string;
      }>('SELECT id, title, artist, created_at FROM songs WHERE id = ?', creatorSongId);
      const acceptable = [patch.previousTitle, patch.song.title]
        .filter((value): value is string => Boolean(value))
        .map((value) => value.trim().toLowerCase());
      if (
        byId &&
        acceptable.includes(byId.title.trim().toLowerCase()) &&
        (!patch.previousArtist ||
          byId.artist.trim().toLowerCase() === patch.previousArtist.trim().toLowerCase() ||
          byId.artist.trim().toLowerCase() === patch.song.artist.trim().toLowerCase())
      ) {
        candidate = byId;
      }
    }
    if (!candidate) {
      const titles = [patch.previousTitle, patch.song.title]
        .filter((value): value is string => Boolean(value))
        .map((value) => value.trim().toLowerCase());
      const placeholders = titles.map(() => '?').join(', ');
      const artists = [patch.previousArtist, patch.song.artist]
        .filter((value): value is string => value != null)
        .map((value) => value.trim().toLowerCase());
      const artistPlaceholders = artists.map(() => '?').join(', ');
      candidate = await db.getFirstAsync(
        `SELECT id, title, artist, created_at FROM songs
         WHERE lower(trim(title)) IN (${placeholders})
           AND lower(trim(artist)) IN (${artistPlaceholders})
         ORDER BY id ASC LIMIT 1`,
        ...titles,
        ...artists,
      );
    }

    if (candidate) {
      localSongId = candidate.id;
      await db.runAsync(
        `UPDATE songs SET
          title = ?, artist = ?, bpm = ?, time_signature = ?, original_key = ?,
          transpose_value = ?, intro = ?, verse = ?, pre_chorus = ?, chorus = ?,
          instrumental = ?, bridge = ?, outro = ?, updated_at = ?
         WHERE id = ?`,
        patch.song.title,
        patch.song.artist,
        patch.song.bpm,
        patch.song.timeSignature,
        patch.song.originalKey,
        patch.song.transposeValue,
        patch.song.intro,
        patch.song.verse,
        patch.song.preChorus,
        patch.song.chorus,
        patch.song.instrumental,
        patch.song.bridge,
        patch.song.outro,
        patch.song.updatedAt || now,
        localSongId,
      );
      action = 'updated';
    } else {
      const result = await db.runAsync(
        `INSERT INTO songs(
          title, artist, bpm, time_signature, original_key, transpose_value,
          intro, verse, pre_chorus, chorus, instrumental, bridge, outro,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        patch.song.title,
        patch.song.artist,
        patch.song.bpm,
        patch.song.timeSignature,
        patch.song.originalKey,
        patch.song.transposeValue,
        patch.song.intro,
        patch.song.verse,
        patch.song.preChorus,
        patch.song.chorus,
        patch.song.instrumental,
        patch.song.bridge,
        patch.song.outro,
        patch.song.createdAt || now,
        patch.song.updatedAt || now,
      );
      localSongId = Number(result.lastInsertRowId);
      action = 'added';
    }

    await db.runAsync(
      `INSERT INTO creator_song_map(creator_song_id, local_song_id)
       VALUES (?, ?)
       ON CONFLICT(creator_song_id) DO UPDATE SET local_song_id = excluded.local_song_id`,
      creatorSongId,
      localSongId,
    );

    if (typeof patch.song.lyrics === 'string') {
      await db.runAsync(
        `INSERT INTO song_lyrics(song_id, lyrics) VALUES (?, ?)
         ON CONFLICT(song_id) DO UPDATE SET lyrics = excluded.lyrics`,
        localSongId,
        patch.song.lyrics,
      );
    }

    const singerIdByCreator = new Map<number, number>();
    for (const singer of patch.singers) {
      let localSingerId: number | null = null;
      const mapped = await db.getFirstAsync<{ local_singer_id: number }>(
        'SELECT local_singer_id FROM creator_singer_map WHERE creator_singer_id = ?',
        singer.singerId,
      );
      if (mapped) localSingerId = mapped.local_singer_id;
      if (localSingerId == null) {
        const byName = await db.getFirstAsync<{ id: number }>(
          'SELECT id FROM singers WHERE lower(trim(name)) = lower(trim(?))',
          singer.name,
        );
        localSingerId = byName?.id ?? null;
      }
      if (localSingerId == null) {
        const inserted = await db.runAsync(
          `INSERT INTO singers(name, archived_at, photo_path, created_at, updated_at)
           VALUES (?, ?, NULL, ?, ?)`,
          singer.name,
          singer.archivedAt,
          now,
          now,
        );
        localSingerId = Number(inserted.lastInsertRowId);
        singersAdded.push(singer.name);
      }
      singerIdByCreator.set(singer.singerId, localSingerId);
      await db.runAsync(
        `INSERT INTO creator_singer_map(creator_singer_id, local_singer_id)
         VALUES (?, ?)
         ON CONFLICT(creator_singer_id) DO UPDATE SET local_singer_id = excluded.local_singer_id`,
        singer.singerId,
        localSingerId,
      );
    }

    await db.runAsync('DELETE FROM song_singer_keys WHERE song_id = ?', localSongId);
    for (const assignment of patch.assignments) {
      const localSingerId =
        singerIdByCreator.get(assignment.singerId) ??
        (
          await db.getFirstAsync<{ local_singer_id: number }>(
            'SELECT local_singer_id FROM creator_singer_map WHERE creator_singer_id = ?',
            assignment.singerId,
          )
        )?.local_singer_id;
      if (localSingerId == null) continue;
      await db.runAsync(
        `INSERT OR REPLACE INTO song_singer_keys(
          song_id, singer_id, assigned_key, legacy_current_key_id, created_at, updated_at
        ) VALUES (?, ?, ?, NULL, ?, ?)`,
        localSongId,
        localSingerId,
        assignment.key as KeyName,
        now,
        now,
      );
    }

    await db.runAsync(
      `INSERT INTO creator_sync_tags(song_id, role, patch_number, synced_at, locally_edited)
       VALUES (?, ?, ?, ?, 0)
       ON CONFLICT(song_id, role) DO UPDATE SET
         patch_number = excluded.patch_number,
         synced_at = excluded.synced_at,
         locally_edited = 0`,
      localSongId,
      patch.creatorRole,
      patch.patch,
      now,
    );
  });

  return { action, localSongId, singersAdded };
}
