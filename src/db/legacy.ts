import { getDatabase } from '@/db/client';
import type { KeyName } from '@/domain/music/notes';
import type { MigrationRowPlan } from '@/domain/migration/plan';
import { canImportPlans, reviewStateOf } from '@/domain/migration/plan';
import { nowIso } from '@/lib/time';

export type LegacyImportResult = {
  batchId: number;
  songsImported: number;
  assignmentsCreated: number;
  pendingKeys: number;
};

export type PendingLegacyKeyRow = {
  id: number;
  songId: number;
  songTitle: string;
  songArtist: string;
  legacyCurrentKey: KeyName;
  conversionSourceKey: KeyName;
  targetOriginalKey: KeyName;
  sourceKeyCorrected: boolean;
  confidence: string;
  createdAt: string;
  assignedSingerId: number | null;
  assignedKey: KeyName | null;
};

export async function importLegacyPlans(
  plans: MigrationRowPlan[],
  meta: { fileName: string; fileSha256: string },
  onProgress?: (done: number, total: number) => void,
): Promise<LegacyImportResult> {
  if (!canImportPlans(plans)) {
    throw new Error('Some uncertain songs still require review before import.');
  }

  const db = await getDatabase();
  const now = nowIso();
  let batchId = 0;
  let assignmentsCreated = 0;
  let pendingKeys = 0;

  const activeSingerRows = await db.getAllAsync<{ id: number }>(
    'SELECT id FROM singers WHERE archived_at IS NULL',
  );
  const activeSingers = new Set(activeSingerRows.map((row) => row.id));
  for (const plan of plans) {
    if (plan.assignmentSingerId != null && !activeSingers.has(plan.assignmentSingerId)) {
      throw new Error(
        `The selected singer is no longer active for "${plan.title}". Restore or choose another singer.`,
      );
    }
  }

  await db.withTransactionAsync(async () => {
    const batch = await db.runAsync(
      `INSERT INTO import_batches(file_name, file_sha256, imported_at, source_row_count)
       VALUES (?, ?, ?, ?)`,
      meta.fileName,
      meta.fileSha256,
      now,
      plans.length,
    );
    batchId = Number(batch.lastInsertRowId);

    let done = 0;
    for (const plan of plans) {
      const song = await db.runAsync(
        `INSERT INTO songs (
          title, artist, bpm, time_signature, original_key,
          intro, verse, pre_chorus, chorus, instrumental, bridge, outro,
          is_home, home_added_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        plan.title,
        plan.artist,
        plan.bpm,
        plan.timeSignature,
        plan.targetOriginalKey,
        plan.sectionsAfter.intro,
        plan.sectionsAfter.verse,
        plan.sectionsAfter.preChorus,
        plan.sectionsAfter.chorus,
        plan.sectionsAfter.instrumental,
        plan.sectionsAfter.bridge,
        plan.sectionsAfter.outro,
        plan.isHome ? 1 : 0,
        plan.isHome ? plan.createdAt : null,
        plan.createdAt,
        now,
      );
      const songId = Number(song.lastInsertRowId);

      const staging = await db.runAsync(
        `INSERT INTO legacy_current_keys (
          batch_id, song_id, source_row_number,
          legacy_current_key, legacy_original_key,
          conversion_source_key, source_key_corrected, target_original_key,
          confidence, review_state, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        batchId,
        songId,
        plan.rowNumber,
        plan.legacyCurrentKey,
        plan.legacyOriginalKey,
        plan.sourceKey,
        plan.sourceKeyCorrected ? 1 : 0,
        plan.targetOriginalKey,
        plan.confidence,
        reviewStateOf(plan),
        now,
        now,
      );
      const legacyId = Number(staging.lastInsertRowId);

      if (plan.assignmentSingerId != null && plan.assignmentKey != null) {
        await db.runAsync(
          `INSERT INTO song_singer_keys
            (song_id, singer_id, assigned_key, legacy_current_key_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          songId,
          plan.assignmentSingerId,
          plan.assignmentKey,
          legacyId,
          now,
          now,
        );
        assignmentsCreated += 1;
      } else {
        pendingKeys += 1;
      }

      done += 1;
      if (onProgress && (done % 10 === 0 || done === plans.length)) {
        onProgress(done, plans.length);
      }
    }
  });

  return {
    batchId,
    songsImported: plans.length,
    assignmentsCreated,
    pendingKeys,
  };
}

export async function listPendingLegacyKeys(): Promise<PendingLegacyKeyRow[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: number;
    song_id: number;
    title: string;
    artist: string;
    legacy_current_key: KeyName;
    conversion_source_key: KeyName;
    target_original_key: KeyName;
    source_key_corrected: number;
    confidence: string;
    created_at: string;
    assigned_singer_id: number | null;
    assigned_key: KeyName | null;
  }>(
    `SELECT lck.id, lck.song_id, s.title, s.artist,
            lck.legacy_current_key, lck.conversion_source_key,
            lck.target_original_key, lck.source_key_corrected,
            lck.confidence, lck.created_at,
            ssk.singer_id AS assigned_singer_id,
            ssk.assigned_key
     FROM legacy_current_keys lck
     JOIN songs s ON s.id = lck.song_id
     LEFT JOIN song_singer_keys ssk ON ssk.legacy_current_key_id = lck.id
     WHERE ssk.id IS NULL
     ORDER BY s.created_at ASC, s.id ASC`,
  );
  return rows.map((row) => ({
    id: row.id,
    songId: row.song_id,
    songTitle: row.title,
    songArtist: row.artist,
    legacyCurrentKey: row.legacy_current_key,
    conversionSourceKey: row.conversion_source_key,
    targetOriginalKey: row.target_original_key,
    sourceKeyCorrected: row.source_key_corrected === 1,
    confidence: row.confidence,
    createdAt: row.created_at,
    assignedSingerId: row.assigned_singer_id,
    assignedKey: row.assigned_key,
  }));
}

export async function countPendingLegacyKeys(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count
     FROM legacy_current_keys lck
     LEFT JOIN song_singer_keys ssk ON ssk.legacy_current_key_id = lck.id
     WHERE ssk.id IS NULL`,
  );
  return row?.count ?? 0;
}

export async function assignPendingLegacyKey(
  legacyId: number,
  singerId: number,
  key: KeyName,
): Promise<void> {
  const db = await getDatabase();
  const active = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM singers WHERE id = ? AND archived_at IS NULL',
    singerId,
  );
  if (!active) throw new Error('Restore this singer before assigning a key.');

  const staging = await db.getFirstAsync<{ song_id: number }>(
    'SELECT song_id FROM legacy_current_keys WHERE id = ?',
    legacyId,
  );
  if (!staging) throw new Error('Legacy key not found.');

  const now = nowIso();
  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ id: number }>(
      'SELECT id FROM song_singer_keys WHERE song_id = ? AND singer_id = ?',
      staging.song_id,
      singerId,
    );
    if (existing) {
      await db.runAsync(
        `UPDATE song_singer_keys
         SET assigned_key = ?, legacy_current_key_id = ?, updated_at = ?
         WHERE id = ?`,
        key,
        legacyId,
        now,
        existing.id,
      );
    } else {
      await db.runAsync(
        `INSERT INTO song_singer_keys
          (song_id, singer_id, assigned_key, legacy_current_key_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        staging.song_id,
        singerId,
        key,
        legacyId,
        now,
        now,
      );
    }
  });
}

export async function listLegacyBatches() {
  const db = await getDatabase();
  return db.getAllAsync<{
    id: number;
    file_name: string;
    file_sha256: string;
    imported_at: string;
    source_row_count: number;
  }>('SELECT * FROM import_batches ORDER BY imported_at DESC');
}

export async function listAllLegacyCurrentKeys() {
  const db = await getDatabase();
  return db.getAllAsync<{
    id: number;
    batch_id: number;
    song_id: number;
    source_row_number: number;
    legacy_current_key: KeyName;
    legacy_original_key: KeyName;
    conversion_source_key: KeyName;
    source_key_corrected: number;
    target_original_key: KeyName;
    confidence: string;
    review_state: string;
    created_at: string;
    updated_at: string;
  }>(
    `SELECT * FROM legacy_current_keys
     ORDER BY batch_id, source_row_number`,
  );
}
