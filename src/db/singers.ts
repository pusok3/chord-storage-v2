import { getDatabase } from '@/db/client';
import type { Singer } from '@/db/types';
import { nowIso } from '@/lib/time';

type SingerRow = {
  id: number;
  name: string;
  archived_at: string | null;
  photo_path: string | null;
  created_at: string;
  updated_at: string;
};

function mapSinger(row: SingerRow): Singer {
  return {
    id: row.id,
    name: row.name,
    archivedAt: row.archived_at,
    photoPath: row.photo_path,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listSingers(includeArchived = false): Promise<Singer[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<SingerRow>(
    `SELECT * FROM singers
     ${includeArchived ? '' : 'WHERE archived_at IS NULL'}
     ORDER BY name COLLATE NOCASE, id`,
  );
  return rows.map(mapSinger);
}

export async function countSingers(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM singers');
  return row?.count ?? 0;
}

export async function listActiveSingers(): Promise<Singer[]> {
  return listSingers(false);
}

export async function getSinger(id: number): Promise<Singer | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<SingerRow>(
    'SELECT * FROM singers WHERE id = ?',
    id,
  );
  return row ? mapSinger(row) : null;
}

export async function createSinger(name: string): Promise<Singer> {
  const cleaned = name.trim();
  if (!cleaned) throw new Error('Singer name cannot be empty.');
  const db = await getDatabase();
  const now = nowIso();
  try {
    const result = await db.runAsync(
      'INSERT INTO singers(name, created_at, updated_at) VALUES (?, ?, ?)',
      cleaned,
      now,
      now,
    );
    return {
      id: Number(result.lastInsertRowId),
      name: cleaned,
      archivedAt: null,
      photoPath: null,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    if (String(error).toLowerCase().includes('unique')) {
      throw new Error('A singer with that name already exists.');
    }
    throw error;
  }
}

export async function renameSinger(id: number, name: string): Promise<void> {
  const cleaned = name.trim();
  if (!cleaned) throw new Error('Singer name cannot be empty.');
  const db = await getDatabase();
  try {
    const result = await db.runAsync(
      'UPDATE singers SET name = ?, updated_at = ? WHERE id = ?',
      cleaned,
      nowIso(),
      id,
    );
    if (result.changes === 0) throw new Error('Singer not found.');
  } catch (error) {
    if (String(error).toLowerCase().includes('unique')) {
      throw new Error('A singer with that name already exists.');
    }
    throw error;
  }
}

/**
 * Archiving only changes the roster state. It never touches assignments.
 */
export async function archiveSinger(id: number): Promise<void> {
  const db = await getDatabase();
  const result = await db.runAsync(
    'UPDATE singers SET archived_at = ?, updated_at = ? WHERE id = ? AND archived_at IS NULL',
    nowIso(),
    nowIso(),
    id,
  );
  if (result.changes === 0) throw new Error('Singer not found or already archived.');
}

/**
 * Restoring clears the archive marker. Existing assignments are already intact.
 */
export async function restoreSinger(id: number): Promise<void> {
  const db = await getDatabase();
  const result = await db.runAsync(
    'UPDATE singers SET archived_at = NULL, updated_at = ? WHERE id = ? AND archived_at IS NOT NULL',
    nowIso(),
    id,
  );
  if (result.changes === 0) throw new Error('Singer not found or not archived.');
}

export async function updateSingerPhotoPath(
  id: number,
  photoPath: string | null,
): Promise<void> {
  const db = await getDatabase();
  const result = await db.runAsync(
    'UPDATE singers SET photo_path = ?, updated_at = ? WHERE id = ?',
    photoPath,
    nowIso(),
    id,
  );
  if (result.changes === 0) throw new Error('Singer not found.');
}

export async function listReferencedSingerPhotoPaths(): Promise<string[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ photo_path: string }>(
    'SELECT photo_path FROM singers WHERE photo_path IS NOT NULL',
  );
  return rows.map((row) => row.photo_path);
}

export async function countAssignmentsForSinger(id: number): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM song_singer_keys WHERE singer_id = ?',
    id,
  );
  return row?.count ?? 0;
}

export async function countSingerAssignments(): Promise<Record<number, number>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ singer_id: number; count: number }>(
    `SELECT k.singer_id, COUNT(*) AS count
     FROM song_singer_keys k
     INNER JOIN songs s ON s.id = k.song_id
     GROUP BY k.singer_id`,
  );
  return Object.fromEntries(rows.map((row) => [row.singer_id, row.count]));
}
