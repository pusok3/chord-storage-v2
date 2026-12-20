import * as SQLite from 'expo-sqlite';

import {
  CREATE_SCHEMA_SQL,
  DATABASE_NAME,
  MIGRATION_1_TO_2_SQL,
  MIGRATION_2_TO_3_SQL,
  MIGRATION_3_TO_4_SQL,
  MIGRATION_4_TO_5_SQL,
  MIGRATION_5_TO_6_SQL,
  MIGRATION_6_TO_7_SQL,
  MIGRATION_7_TO_8_SQL,
  SCHEMA_VERSION,
} from '@/db/schema';
import { defaultSingerPhotoPath } from '@/domain/singerPhotos/defaults';
import { ensureDefaultSingerPhotoFiles } from '@/lib/defaultSingerPhotos';

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function migrate(db: SQLite.SQLiteDatabase) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;

  if (version === 0) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(CREATE_SCHEMA_SQL);
      await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    });
    return;
  }

  if (version > SCHEMA_VERSION) {
    throw new Error(
      `This app cannot open a newer database schema (${version}). Please update Worship Team.`,
    );
  }

  if (version < SCHEMA_VERSION) {
    await db.withTransactionAsync(async () => {
      let current = version;
      if (current === 1) {
        await db.execAsync(MIGRATION_1_TO_2_SQL);
        current = 2;
      }
      if (current === 2) {
        await db.execAsync(MIGRATION_2_TO_3_SQL);
        current = 3;
      }
      if (current === 3) {
        await db.execAsync(MIGRATION_3_TO_4_SQL);
        current = 4;
      }
      if (current === 4) {
        await db.execAsync(MIGRATION_4_TO_5_SQL);
        current = 5;
      }
      if (current === 5) {
        await db.execAsync(MIGRATION_5_TO_6_SQL);
        current = 6;
      }
      if (current === 6) {
        await db.execAsync(MIGRATION_6_TO_7_SQL);
        current = 7;
      }
      if (current === 7) {
        await db.execAsync(MIGRATION_7_TO_8_SQL);
        current = 8;
      }
      if (current !== SCHEMA_VERSION) {
        throw new Error(`Unsupported database schema version: ${version}`);
      }
      await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    });
  }
}

export const STARTER_SINGERS = [
  'Ate Pam',
  'Chin',
  'Jhoanah',
  'Princess',
  'Jun',
  'Jonathan',
  'Nicole',
  'Godwin',
] as const;

async function ensureStarterSingers(db: SQLite.SQLiteDatabase) {
  const row = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM singers',
  );
  if ((row?.count ?? 0) > 0) return;
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    for (const name of STARTER_SINGERS) {
      await db.runAsync(
        'INSERT INTO singers(name, photo_path, created_at, updated_at) VALUES (?, ?, ?, ?)',
        name,
        defaultSingerPhotoPath(name),
        now,
        now,
      );
    }
  });
}

async function open() {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
  // These pragmas must be set before transactional work begins.
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA synchronous = NORMAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await migrate(db);
  await ensureStarterSingers(db);
  await ensureDefaultSingerPhotoFiles();
  return db;
}

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = open().catch((error) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

/**
 * Only used by local tests and controlled maintenance. There is no UI action
 * that resets the database.
 */
export async function closeDatabaseForTests() {
  if (databasePromise) {
    const db = await databasePromise.catch(() => null);
    await db?.closeAsync();
    databasePromise = null;
  }
}
