import { DatabaseSync } from 'node:sqlite';

const schema = await import('../src/db/schema.ts');
if (schema.SCHEMA_VERSION !== 8) {
  throw new Error(`Expected schema version 8, got ${schema.SCHEMA_VERSION}`);
}

const allKeys = "'C','C#','D','D#','E','F','F#','G','G#','A','A#','B'";
// Reconstruct the v1 schema from the current fresh-install schema by removing
// the v2 column and the v3 lineup tables. This exercises both real migrations.
let v1Sql = schema.CREATE_SCHEMA_SQL
  .replaceAll('${SHARP_KEY_SQL_LIST}', allKeys)
  .replace('  photo_path TEXT,\n', '')
  .replace('  transpose_value INTEGER NOT NULL DEFAULT 0 CHECK (transpose_value BETWEEN -12 AND 12),\n', '');
v1Sql = v1Sql.replace(
  /CREATE TABLE IF NOT EXISTS lineups \([\s\S]*?CREATE INDEX IF NOT EXISTS idx_lineup_songs_leader\s+ON lineup_songs\(song_leader_id\);\n/,
  '',
);
v1Sql = v1Sql.replace(
  /\nCREATE TABLE IF NOT EXISTS song_lyrics \([\s\S]*?\);\n/,
  '\n',
);
v1Sql = v1Sql.replace(
  /\nCREATE TABLE IF NOT EXISTS creator_sync_tags \([\s\S]*?ON creator_sync_tags\(locally_edited\);\n/,
  '\n',
);
if (
  v1Sql.includes('photo_path') ||
  v1Sql.includes('lineup_songs') ||
  v1Sql.includes('song_lyrics') ||
  v1Sql.includes('creator_sync_tags')
) {
  throw new Error('Could not construct a v1 schema');
}

const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(v1Sql);
db.exec('PRAGMA user_version = 1;');
db.exec('ALTER TABLE songs ADD COLUMN is_home INTEGER NOT NULL DEFAULT 0 CHECK (is_home IN (0,1));');
db.exec('ALTER TABLE songs ADD COLUMN home_added_at TEXT;');

db.prepare("INSERT INTO singers(id, name, archived_at, created_at, updated_at) VALUES (1, 'Grace', NULL, '2026-01-01', '2026-01-01')").run();
db.prepare("INSERT INTO singers(id, name, archived_at, created_at, updated_at) VALUES (2, 'Archived', '2026-02-01', '2026-01-01', '2026-02-01')").run();
db.prepare("INSERT INTO singers(id, name, archived_at, created_at, updated_at) VALUES (3, 'Ate Pam', NULL, '2026-01-01', '2026-01-01')").run();
db.prepare("INSERT INTO songs(id, title, artist, bpm, time_signature, original_key, intro, is_home, home_added_at, created_at, updated_at) VALUES (1, 'Song', 'Artist', 120, '4/4', 'D', 'D-G', 1, '2026-01-05', '2026-01-01', '2026-01-01')").run();
db.prepare("INSERT INTO song_singer_keys(song_id, singer_id, assigned_key, created_at, updated_at) VALUES (1, 1, 'E', '2026-01-01', '2026-01-01')").run();
db.prepare("UPDATE app_settings SET value = '1' WHERE key = 'active_singer_id'").run();
db.prepare("UPDATE app_settings SET value = 'dark' WHERE key = 'theme_mode'").run();

db.exec(schema.MIGRATION_1_TO_2_SQL);
db.exec(schema.MIGRATION_2_TO_3_SQL);
db.exec(schema.MIGRATION_3_TO_4_SQL);
db.exec('PRAGMA user_version = 4;');
db.exec(schema.MIGRATION_4_TO_5_SQL);
db.exec('PRAGMA user_version = 5;');
if (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'song_lyrics'").get()) {
  throw new Error('song_lyrics existed before schema v6 migration');
}
db.exec(schema.MIGRATION_5_TO_6_SQL);
db.exec('PRAGMA user_version = 6;');
db.prepare(
  "INSERT INTO creator_sync_tags(song_id, patch_number, synced_at, locally_edited) VALUES (1, 4, '2026-01-04T00:00:00.000Z', 1)",
).run();
if (
  db.prepare('PRAGMA table_info(creator_sync_tags)').all().some((column) => column.name === 'role')
) {
  throw new Error('creator_sync_tags had a role column before schema v7 migration');
}
db.exec(schema.MIGRATION_6_TO_7_SQL);
db.exec('PRAGMA user_version = 7;');

const version = db.prepare('PRAGMA user_version').get().user_version;
if (version !== 7) throw new Error('Migration did not set schema version 7');

const columns = db.prepare('PRAGMA table_info(singers)').all();
if (!columns.some((column) => column.name === 'photo_path')) {
  throw new Error('Migration did not add singers.photo_path');
}

const songColumns = db.prepare('PRAGMA table_info(songs)').all();
if (!songColumns.some((column) => column.name === 'transpose_value')) {
  throw new Error('Migration did not add songs.transpose_value');
}
const migratedSong = db.prepare('SELECT transpose_value FROM songs WHERE id = 1').get();
if (migratedSong.transpose_value !== 0) {
  throw new Error('Existing songs should start with transpose_value = 0');
}

const singers = db.prepare('SELECT id, name, archived_at, photo_path FROM singers ORDER BY id').all();
if (singers.length !== 3) throw new Error('Singer rows changed during migration');
if (singers[0].name !== 'Grace' || singers[0].archived_at !== null) {
  throw new Error('Active singer data changed during migration');
}
if (singers[1].archived_at !== '2026-02-01') {
  throw new Error('Archive state changed during migration');
}
if (singers.filter((singer) => singer.id !== 3).some((singer) => singer.photo_path !== null)) {
  throw new Error('Existing singers should start with a null photo_path');
}
if (singers[2].name !== 'Ate Pam' || singers[2].photo_path !== 'singer-photos/default-ate-pam.jpg') {
  throw new Error('Starter singer did not receive the bundled default profile picture');
}
db.exec(schema.MIGRATION_7_TO_8_SQL);
db.exec('PRAGMA user_version = 8;');
if (db.prepare('PRAGMA user_version').get().user_version !== 8) {
  throw new Error('Migration did not set schema version 8');
}
const activeAfterV8 = db
  .prepare('SELECT id, archived_at FROM singers ORDER BY id')
  .all();
if (activeAfterV8.some((singer) => singer.archived_at !== null)) {
  throw new Error('Schema v8 should clear singer archive state');
}
if (activeAfterV8.length !== 3) throw new Error('Schema v8 removed a singer row');
const migratedTag = db.prepare(
  'SELECT song_id, role, patch_number, locally_edited FROM creator_sync_tags WHERE song_id = 1',
).get();
if (
  !migratedTag ||
  migratedTag.role !== 'musician' ||
  migratedTag.patch_number !== 4 ||
  migratedTag.locally_edited !== 1
) {
  throw new Error('Existing creator verification tag was not preserved as musician-scoped');
}
let roleTagConflict = false;
try {
  db.prepare(
    "INSERT INTO creator_sync_tags(song_id, role, patch_number, synced_at, locally_edited) VALUES (1, 'musician', 5, '2026-01-05', 0)",
  ).run();
} catch {
  roleTagConflict = true;
}
if (!roleTagConflict) throw new Error('creator_sync_tags role-dependent primary key was not enforced');
db.prepare(
  "INSERT INTO creator_sync_tags(song_id, role, patch_number, synced_at, locally_edited) VALUES (1, 'singer', 5, '2026-01-05', 0)",
).run();
db.prepare("DELETE FROM creator_sync_tags WHERE song_id = 1 AND role = 'singer'").run();

const assignment = db.prepare(
  'SELECT song_id, singer_id, assigned_key FROM song_singer_keys',
).get();
if (!assignment || assignment.assigned_key !== 'E' || assignment.singer_id !== 1) {
  throw new Error('Singer-key assignment changed during migration');
}

const settings = Object.fromEntries(
  db.prepare('SELECT key, value FROM app_settings').all().map((row) => [row.key, row.value]),
);
if (settings.active_singer_id !== '1' || settings.theme_mode !== 'dark') {
  throw new Error('App settings changed during migration');
}

db.prepare("UPDATE singers SET photo_path = 'singer-photos/1-test.webp' WHERE id = 1").run();
if (
  db.prepare('SELECT photo_path FROM singers WHERE id = 1').get().photo_path !==
  'singer-photos/1-test.webp'
) {
  throw new Error('Migrated column does not accept a relative picture path');
}

// Schema v5 drops the unused legacy Home columns.
const finalSongColumns = db.prepare('PRAGMA table_info(songs)').all();
if (finalSongColumns.some((column) => column.name === 'is_home' || column.name === 'home_added_at')) {
  throw new Error('Legacy Home columns still exist after migration');
}
for (const table of ['creator_sync_tags', 'creator_song_map', 'creator_singer_map']) {
  if (!db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(table)) {
    throw new Error(`Migration did not create ${table}`);
  }
}
if (!db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'song_lyrics'").get()) {
  throw new Error('Migration did not create song_lyrics');
}
db.prepare('INSERT INTO song_lyrics(song_id, lyrics) VALUES (1, ?)').run('Line one\nLine two');
if (db.prepare('SELECT lyrics FROM song_lyrics WHERE song_id = 1').get().lyrics !== 'Line one\nLine two') {
  throw new Error('Migrated song_lyrics could not store lyrics');
}
db.prepare('DELETE FROM song_lyrics WHERE song_id = 1').run();

// A dated lineup can now be created against the migrated data.
const lineup = db.prepare(
  "INSERT INTO lineups(lineup_date, leadership_mode, song_leader_id, created_at, updated_at) VALUES ('2026-12-13', 'single', 1, '2026-01-01', '2026-01-01')",
).run();
db.prepare(
  "INSERT INTO lineup_songs(lineup_id, song_id, song_leader_id, position, created_at, updated_at) VALUES (?, 1, 1, 0, '2026-01-01', '2026-01-01')",
).run(Number(lineup.lastInsertRowid));
if (db.prepare('SELECT COUNT(*) AS count FROM lineup_songs').get().count !== 1) {
  throw new Error('Lineup songs table is not usable after migration');
}
if (db.prepare('SELECT COUNT(*) AS count FROM songs').get().count !== 1) {
  throw new Error('Lineup migration changed permanent songs');
}

console.log('MIGRATION CHECK PASSED');
console.log('- v1 database upgrades through v2, v3, v4, v5, v6, v7, and v8 in place');
console.log('- singers, assignments, and settings preserved; archived singers become active');
console.log('- photo_path nullable and accepts a relative path');
console.log('- dated lineups can be created safely');
console.log('- permanent songs and creator-sync tables survive migration');
console.log('- transpose_value is added and legacy Home columns are removed');
console.log('- song_lyrics is created and stores text');
console.log('- creator tags are role-scoped and old tags become musician-scoped');
console.log('- starter singers receive their default photo path');
console.log('- schema v8 clears singer archive state without removing profiles');
