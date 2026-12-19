import { getDatabase, STARTER_SINGERS } from '@/db/client';
import { cleanupUnreferencedSingerPhotos } from '@/db/backup';

const TABLES = [
  'lineup_songs',
  'lineups',
  'song_singer_keys',
  'legacy_current_keys',
  'import_batches',
  'song_lyrics',
  'songs',
  'singers',
  'app_settings',
] as const;

/** Erase all library progress and leave only the eight starter singers. */
export async function resetLibraryData(): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    for (const table of TABLES) {
      await db.execAsync(`DELETE FROM ${table}`);
    }
    await db.execAsync(
      `DELETE FROM sqlite_sequence WHERE name IN (${TABLES.map((table) => `'${table}'`).join(', ')})`,
    );
    for (const name of STARTER_SINGERS) {
      await db.runAsync(
        'INSERT INTO singers(name, created_at, updated_at) VALUES (?, ?, ?)',
        name,
        now,
        now,
      );
    }
    const foreignKeyIssues = await db.getAllAsync('PRAGMA foreign_key_check');
    if (foreignKeyIssues.length > 0) {
      throw new Error('Reset referential integrity check failed.');
    }
  });

  await cleanupUnreferencedSingerPhotos();
}
