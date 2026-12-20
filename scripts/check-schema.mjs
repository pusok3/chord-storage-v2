import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const source = fs.readFileSync(new URL('../src/db/schema.ts', import.meta.url), 'utf8');
const match = source.match(/export const CREATE_SCHEMA_SQL = `([\s\S]*?)`;/);
if (!match) throw new Error('Could not locate CREATE_SCHEMA_SQL');
const sql = match[1].replaceAll('${SHARP_KEY_SQL_LIST}', "'C','C#','D','D#','E','F','F#','G','G#','A','A#','B'");

const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(sql);

const fail = (message) => { throw new Error(message); };
const count = (sqlText) => db.prepare(sqlText).get().count;

db.prepare("INSERT INTO singers(name, created_at, updated_at) VALUES (?, ?, ?)").run('Singer A', '2026-01-01', '2026-01-01');
db.prepare("INSERT INTO songs(title, artist, bpm, time_signature, original_key, intro, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run('Song', 'Artist', 120, '4/4', 'D', 'D-G', '2026-01-01', '2026-01-01');
db.prepare('INSERT INTO song_lyrics(song_id, lyrics) VALUES (1, ?)').run('Amazing grace\nHow sweet the sound');
if (db.prepare('SELECT lyrics FROM song_lyrics WHERE song_id = 1').get().lyrics !== 'Amazing grace\nHow sweet the sound') {
  fail('song_lyrics did not store the lyric text');
}
let duplicateLyricsBlocked = false;
try {
  db.prepare('INSERT INTO song_lyrics(song_id, lyrics) VALUES (1, ?)').run('Duplicate');
} catch {
  duplicateLyricsBlocked = true;
}
if (!duplicateLyricsBlocked) fail('song_lyrics did not enforce one row per song');

db.prepare(
  "INSERT INTO creator_sync_tags(song_id, role, patch_number, synced_at, locally_edited) VALUES (1, 'musician', 1, '2026-01-01', 0)",
).run();
db.prepare(
  "INSERT INTO creator_sync_tags(song_id, role, patch_number, synced_at, locally_edited) VALUES (1, 'singer', 2, '2026-01-01', 0)",
).run();
let duplicateRoleTagBlocked = false;
try {
  db.prepare(
    "INSERT INTO creator_sync_tags(song_id, role, patch_number, synced_at, locally_edited) VALUES (1, 'musician', 2, '2026-01-01', 0)",
  ).run();
} catch {
  duplicateRoleTagBlocked = true;
}
if (!duplicateRoleTagBlocked) fail('creator_sync_tags allowed two tags for the same song and role');

let rows = db.prepare(`SELECT sg.id, ssk.assigned_key FROM singers sg LEFT JOIN song_singer_keys ssk ON ssk.singer_id = sg.id AND ssk.song_id = ? WHERE sg.archived_at IS NULL`).all(1);
if (rows.length !== 1 || rows[0].assigned_key != null) fail('LEFT JOIN did not return an unassigned active singer slot');
const insertedSong = db.prepare('SELECT transpose_value FROM songs WHERE id = 1').get();
if (insertedSong.transpose_value !== 0) fail('Fresh songs should default to transpose_value = 0');
let transposeBlocked = false;
try {
  db.prepare('UPDATE songs SET transpose_value = 13 WHERE id = 1').run();
} catch {
  transposeBlocked = true;
}
if (!transposeBlocked) fail('transpose_value did not enforce the -12..12 range');
db.prepare('UPDATE songs SET transpose_value = -2 WHERE id = 1').run();
if (db.prepare('SELECT transpose_value FROM songs WHERE id = 1').get().transpose_value !== -2) {
  fail('transpose_value could not store a valid negative value');
}

if (count('SELECT COUNT(*) AS count FROM song_singer_keys') !== 0) fail('Sparse assignment storage created an unnecessary row');

db.prepare("INSERT INTO song_singer_keys(song_id, singer_id, assigned_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").run(1, 1, 'E', '2026-01-01', '2026-01-01');

db.prepare("INSERT INTO singers(name, created_at, updated_at) VALUES (?, ?, ?)").run('Singer B', '2026-01-01', '2026-01-01');
rows = db.prepare(`SELECT sg.id, ssk.assigned_key FROM singers sg LEFT JOIN song_singer_keys ssk ON ssk.singer_id = sg.id AND ssk.song_id = ? WHERE sg.archived_at IS NULL`).all(1);
if (rows.length !== 2) fail('Adding a singer did not automatically expose a slot for every song');

let duplicateBlocked = false;
try {
  db.prepare("INSERT INTO song_singer_keys(song_id, singer_id, assigned_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").run(1, 1, 'F', '2026-01-01', '2026-01-01');
} catch {
  duplicateBlocked = true;
}
if (!duplicateBlocked) fail('UNIQUE(song_id, singer_id) did not block a duplicate assignment');

db.prepare("UPDATE singers SET archived_at = ? WHERE id = ?").run('2026-01-02', 2);
if (db.prepare(`SELECT COUNT(*) AS count FROM singers WHERE archived_at IS NULL`).get().count !== 1) fail('Archive did not remove singer from active roster');

let restrictBlocked = false;
try {
  db.prepare('DELETE FROM singers WHERE id = ?').run(1);
} catch {
  restrictBlocked = true;
}
if (!restrictBlocked) fail('Singer DELETE RESTRICT did not protect assignments');

// Dated lineups: mode rules, date/song uniqueness, and safe lifecycle.
const singleLineup = db.prepare(
  "INSERT INTO lineups(lineup_date, leadership_mode, song_leader_id, created_at, updated_at) VALUES ('2026-12-13', 'single', 1, '2026-01-01', '2026-01-01')",
).run();
db.prepare(
  "INSERT INTO lineup_songs(lineup_id, song_id, song_leader_id, position, created_at, updated_at) VALUES (?, 1, 1, 0, '2026-01-01', '2026-01-01')",
).run(Number(singleLineup.lastInsertRowid));

let duplicateDateBlocked = false;
try {
  db.prepare("INSERT INTO lineups(lineup_date, leadership_mode, song_leader_id, created_at, updated_at) VALUES ('2026-12-13', 'single', 1, '2026-01-01', '2026-01-01')").run();
} catch {
  duplicateDateBlocked = true;
}
if (!duplicateDateBlocked) fail('Lineup date uniqueness was not enforced');

let missingSingleLeaderBlocked = false;
try {
  db.prepare("INSERT INTO lineups(lineup_date, leadership_mode, song_leader_id, created_at, updated_at) VALUES ('2026-12-14', 'single', NULL, '2026-01-01', '2026-01-01')").run();
} catch {
  missingSingleLeaderBlocked = true;
}
if (!missingSingleLeaderBlocked) fail('Single-leader mode accepted a missing leader');

let multipleWithLineupLeaderBlocked = false;
try {
  db.prepare("INSERT INTO lineups(lineup_date, leadership_mode, song_leader_id, created_at, updated_at) VALUES ('2026-12-15', 'multiple', 1, '2026-01-01', '2026-01-01')").run();
} catch {
  multipleWithLineupLeaderBlocked = true;
}
if (!multipleWithLineupLeaderBlocked) fail('Multiple-leader mode accepted a lineup-level leader');

let duplicateSongBlocked = false;
try {
  db.prepare("INSERT INTO lineup_songs(lineup_id, song_id, song_leader_id, position, created_at, updated_at) VALUES (?, 1, 1, 1, '2026-01-01', '2026-01-01')").run(Number(singleLineup.lastInsertRowid));
} catch {
  duplicateSongBlocked = true;
}
if (!duplicateSongBlocked) fail('A song could be added twice to one lineup');

const effectiveKey = db.prepare(`
  SELECT CASE WHEN l.leadership_mode = 'single' THEN l.song_leader_id
              ELSE ls.song_leader_id END AS leader_id,
         ssk.assigned_key
  FROM lineups l
  JOIN lineup_songs ls ON ls.lineup_id = l.id
  LEFT JOIN song_singer_keys ssk
    ON ssk.song_id = ls.song_id
   AND ssk.singer_id = CASE WHEN l.leadership_mode = 'single' THEN l.song_leader_id
                            ELSE ls.song_leader_id END
  WHERE l.id = ?
`).get(Number(singleLineup.lastInsertRowid));
if (!effectiveKey || effectiveKey.leader_id !== 1 || effectiveKey.assigned_key !== 'E') {
  fail('Single-leader effective key did not resolve through song_singer_keys');
}

db.prepare('DELETE FROM lineups WHERE id = ?').run(Number(singleLineup.lastInsertRowid));
if (count('SELECT COUNT(*) AS count FROM lineup_songs') !== 0) fail('Deleting a lineup did not cascade its song associations');
if (count('SELECT COUNT(*) AS count FROM songs WHERE id = 1') !== 1) fail('Deleting a lineup deleted a permanent song');
if (count('SELECT COUNT(*) AS count FROM song_singer_keys') !== 1) fail('Deleting a lineup changed singer keys');

const cascadeLineup = db.prepare(
  "INSERT INTO lineups(lineup_date, leadership_mode, song_leader_id, created_at, updated_at) VALUES ('2026-12-20', 'single', 1, '2026-01-01', '2026-01-01')",
).run();
db.prepare(
  "INSERT INTO lineup_songs(lineup_id, song_id, song_leader_id, position, created_at, updated_at) VALUES (?, 1, 1, 0, '2026-01-01', '2026-01-01')",
).run(Number(cascadeLineup.lastInsertRowid));

db.exec("INSERT INTO import_batches(file_name, file_sha256, imported_at, source_row_count) VALUES ('legacy.csv','abc','2026-01-01',1)");
db.exec(`INSERT INTO legacy_current_keys(batch_id, song_id, source_row_number, legacy_current_key, legacy_original_key, conversion_source_key, source_key_corrected, target_original_key, confidence, review_state, created_at, updated_at) VALUES (1, 1, 1, 'E', 'D', 'E', 0, 'D', 'normal', 'not_required', '2026-01-01', '2026-01-01')`);

db.prepare('DELETE FROM songs WHERE id = ?').run(1);
if (count('SELECT COUNT(*) AS count FROM song_singer_keys') !== 0) fail('Song delete did not cascade assignments');
if (count('SELECT COUNT(*) AS count FROM legacy_current_keys') !== 0) fail('Song delete did not cascade legacy staging');
if (count('SELECT COUNT(*) AS count FROM lineup_songs') !== 0) fail('Song delete did not cascade lineup associations');
if (count('SELECT COUNT(*) AS count FROM song_lyrics') !== 0) fail('Song delete did not cascade lyrics');
if (count('SELECT COUNT(*) AS count FROM creator_sync_tags') !== 0) {
  fail('Song delete did not cascade creator verification tags');
}

const singerColumns = db.prepare('PRAGMA table_info(singers)').all();
if (!singerColumns.some((column) => column.name === 'photo_path')) {
  fail('Fresh schema is missing singers.photo_path');
}
db.prepare("UPDATE singers SET photo_path = 'singer-photos/1-test.webp' WHERE id = 1").run();
if (db.prepare('SELECT photo_path FROM singers WHERE id = 1').get().photo_path !== 'singer-photos/1-test.webp') {
  fail('Singer photo_path could not store a relative path');
}

console.log('SCHEMA CHECK PASSED');
console.log('- sparse LEFT JOIN slots');
console.log('- one key per singer/song');
console.log('- transpose_value defaults to 0 and enforces -12..12');
console.log('- archive removes active slot only');
console.log('- singer DELETE RESTRICT');
console.log('- song delete cascades assignments and staging');
console.log('- one-to-one lyrics table stores text and cascades with its song');
console.log('- creator verification tags are scoped per song and role');
console.log('- singer photo_path is nullable and stores relative paths');
console.log('- lineup mode rules, date/song uniqueness, and effective-key resolution');
console.log('- deleting lineups or songs preserves permanent data');
