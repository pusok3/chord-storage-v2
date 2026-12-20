export const DATABASE_NAME = 'chord-storage.db';
export const SCHEMA_VERSION = 8;

// Added in schema v2 for optional singer profile pictures.
export const MIGRATION_1_TO_2_SQL = `
ALTER TABLE singers ADD COLUMN photo_path TEXT;
`;

// Added in schema v3 for dated lineups. Existing songs, singers, singer keys,
// settings, and the legacy Home flags are intentionally untouched.
export const MIGRATION_2_TO_3_SQL = `
CREATE TABLE IF NOT EXISTS lineups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lineup_date TEXT NOT NULL UNIQUE CHECK (length(lineup_date) = 10),
  leadership_mode TEXT NOT NULL CHECK (leadership_mode IN ('single','multiple')),
  song_leader_id INTEGER REFERENCES singers(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    (leadership_mode = 'single' AND song_leader_id IS NOT NULL) OR
    (leadership_mode = 'multiple' AND song_leader_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_lineups_date
  ON lineups(lineup_date);
CREATE INDEX IF NOT EXISTS idx_lineups_song_leader
  ON lineups(song_leader_id);

CREATE TABLE IF NOT EXISTS lineup_songs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lineup_id INTEGER NOT NULL REFERENCES lineups(id) ON DELETE CASCADE,
  song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  song_leader_id INTEGER REFERENCES singers(id) ON DELETE RESTRICT,
  position INTEGER NOT NULL CHECK (position >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (lineup_id, song_id)
);

CREATE INDEX IF NOT EXISTS idx_lineup_songs_lineup
  ON lineup_songs(lineup_id, position);
CREATE INDEX IF NOT EXISTS idx_lineup_songs_song
  ON lineup_songs(song_id);
CREATE INDEX IF NOT EXISTS idx_lineup_songs_leader
  ON lineup_songs(song_leader_id);
`;

// Added in schema v4: permanent per-song transpose value for the focused chord reader.
export const MIGRATION_3_TO_4_SQL = `
ALTER TABLE songs ADD COLUMN transpose_value INTEGER NOT NULL DEFAULT 0
  CHECK (transpose_value BETWEEN -12 AND 12);
`;


// Schema v5 removes the unused legacy Home columns and adds creator-sync
// provenance/mapping tables.
export const MIGRATION_4_TO_5_SQL = `
DROP INDEX IF EXISTS idx_songs_home;
ALTER TABLE songs DROP COLUMN is_home;
ALTER TABLE songs DROP COLUMN home_added_at;

CREATE TABLE IF NOT EXISTS creator_sync_tags (
  song_id INTEGER PRIMARY KEY REFERENCES songs(id) ON DELETE CASCADE,
  patch_number INTEGER NOT NULL CHECK (patch_number >= 1),
  synced_at TEXT NOT NULL,
  locally_edited INTEGER NOT NULL DEFAULT 0 CHECK (locally_edited IN (0,1))
);

CREATE TABLE IF NOT EXISTS creator_song_map (
  creator_song_id INTEGER PRIMARY KEY,
  local_song_id INTEGER NOT NULL UNIQUE REFERENCES songs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS creator_singer_map (
  creator_singer_id INTEGER PRIMARY KEY,
  local_singer_id INTEGER NOT NULL UNIQUE REFERENCES singers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_creator_tags_local
  ON creator_sync_tags(locally_edited);
`;

// Schema v6 adds a one-to-one lyrics table. Lyrics are kept out of the songs
// table so chord/list screens never read the large text they do not need.
export const MIGRATION_5_TO_6_SQL = `
CREATE TABLE IF NOT EXISTS song_lyrics (
  song_id INTEGER PRIMARY KEY REFERENCES songs(id) ON DELETE CASCADE,
  lyrics TEXT NOT NULL
);
`;

// Schema v7 scopes creator verification to a role and gives the eight starter
// singers their bundled default profile picture. Existing creator tags came
// from the original (musician) creator stream, so they become musician-scoped.
export const MIGRATION_6_TO_7_SQL = `
CREATE TABLE creator_sync_tags_v7 (
  song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('musician','singer')),
  patch_number INTEGER NOT NULL CHECK (patch_number >= 1),
  synced_at TEXT NOT NULL,
  locally_edited INTEGER NOT NULL DEFAULT 0 CHECK (locally_edited IN (0,1)),
  PRIMARY KEY (song_id, role)
);

INSERT INTO creator_sync_tags_v7 (song_id, role, patch_number, synced_at, locally_edited)
SELECT song_id, 'musician', patch_number, synced_at, locally_edited
FROM creator_sync_tags;

DROP TABLE creator_sync_tags;
ALTER TABLE creator_sync_tags_v7 RENAME TO creator_sync_tags;
CREATE INDEX IF NOT EXISTS idx_creator_tags_local
  ON creator_sync_tags(locally_edited);

UPDATE singers
SET photo_path = 'singer-photos/default-' || replace(lower(trim(name)), ' ', '-') || '.jpg'
WHERE photo_path IS NULL
  AND lower(trim(name)) IN ('ate pam','chin','jhoanah','princess','jun','jonathan','nicole','godwin');
`;

// Schema v8 retires singer archiving. Existing archived profiles return to the
// plain roster; their assignments and other data are untouched.
export const MIGRATION_7_TO_8_SQL = `
UPDATE singers SET archived_at = NULL WHERE archived_at IS NOT NULL;
`;

export const SHARP_KEY_SQL_LIST = `'C','C#','D','D#','E','F','F#','G','G#','A','A#','B'`;

export const CREATE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS songs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  artist TEXT NOT NULL DEFAULT '',
  bpm INTEGER,
  time_signature TEXT,
  original_key TEXT NOT NULL CHECK (original_key IN (${SHARP_KEY_SQL_LIST})),
  transpose_value INTEGER NOT NULL DEFAULT 0 CHECK (transpose_value BETWEEN -12 AND 12),
  intro TEXT NOT NULL DEFAULT '',
  verse TEXT NOT NULL DEFAULT '',
  pre_chorus TEXT NOT NULL DEFAULT '',
  chorus TEXT NOT NULL DEFAULT '',
  instrumental TEXT NOT NULL DEFAULT '',
  bridge TEXT NOT NULL DEFAULT '',
  outro TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_songs_title
  ON songs(title COLLATE NOCASE, artist COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_songs_updated
  ON songs(updated_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS song_lyrics (
  song_id INTEGER PRIMARY KEY REFERENCES songs(id) ON DELETE CASCADE,
  lyrics TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS singers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  archived_at TEXT,
  photo_path TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_singers_active
  ON singers(archived_at, name COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS song_singer_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  singer_id INTEGER NOT NULL REFERENCES singers(id) ON DELETE RESTRICT,
  assigned_key TEXT NOT NULL CHECK (assigned_key IN (${SHARP_KEY_SQL_LIST})),
  legacy_current_key_id INTEGER UNIQUE REFERENCES legacy_current_keys(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (song_id, singer_id)
);

CREATE INDEX IF NOT EXISTS idx_song_singer_keys_singer
  ON song_singer_keys(singer_id);
CREATE INDEX IF NOT EXISTS idx_song_singer_keys_song
  ON song_singer_keys(song_id);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS import_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_name TEXT NOT NULL,
  file_sha256 TEXT NOT NULL,
  imported_at TEXT NOT NULL,
  source_row_count INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS legacy_current_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id INTEGER NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
  song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  source_row_number INTEGER NOT NULL,
  legacy_current_key TEXT NOT NULL CHECK (legacy_current_key IN (${SHARP_KEY_SQL_LIST})),
  legacy_original_key TEXT NOT NULL CHECK (legacy_original_key IN (${SHARP_KEY_SQL_LIST})),
  conversion_source_key TEXT NOT NULL CHECK (conversion_source_key IN (${SHARP_KEY_SQL_LIST})),
  source_key_corrected INTEGER NOT NULL DEFAULT 0 CHECK (source_key_corrected IN (0,1)),
  target_original_key TEXT NOT NULL CHECK (target_original_key IN (${SHARP_KEY_SQL_LIST})),
  confidence TEXT NOT NULL CHECK (confidence IN ('normal','advisory','needs_review','no_content')),
  review_state TEXT NOT NULL CHECK (review_state IN ('not_required','pending','confirmed')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (batch_id, source_row_number)
);

CREATE INDEX IF NOT EXISTS idx_legacy_current_keys_song
  ON legacy_current_keys(song_id);
CREATE INDEX IF NOT EXISTS idx_legacy_current_keys_batch
  ON legacy_current_keys(batch_id);

CREATE TABLE IF NOT EXISTS lineups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lineup_date TEXT NOT NULL UNIQUE CHECK (length(lineup_date) = 10),
  leadership_mode TEXT NOT NULL CHECK (leadership_mode IN ('single','multiple')),
  song_leader_id INTEGER REFERENCES singers(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    (leadership_mode = 'single' AND song_leader_id IS NOT NULL) OR
    (leadership_mode = 'multiple' AND song_leader_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_lineups_date
  ON lineups(lineup_date);
CREATE INDEX IF NOT EXISTS idx_lineups_song_leader
  ON lineups(song_leader_id);

CREATE TABLE IF NOT EXISTS lineup_songs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lineup_id INTEGER NOT NULL REFERENCES lineups(id) ON DELETE CASCADE,
  song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  song_leader_id INTEGER REFERENCES singers(id) ON DELETE RESTRICT,
  position INTEGER NOT NULL CHECK (position >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (lineup_id, song_id)
);

CREATE INDEX IF NOT EXISTS idx_lineup_songs_lineup
  ON lineup_songs(lineup_id, position);
CREATE INDEX IF NOT EXISTS idx_lineup_songs_song
  ON lineup_songs(song_id);
CREATE INDEX IF NOT EXISTS idx_lineup_songs_leader
  ON lineup_songs(song_leader_id);


CREATE TABLE IF NOT EXISTS creator_sync_tags (
  song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('musician','singer')),
  patch_number INTEGER NOT NULL CHECK (patch_number >= 1),
  synced_at TEXT NOT NULL,
  locally_edited INTEGER NOT NULL DEFAULT 0 CHECK (locally_edited IN (0,1)),
  PRIMARY KEY (song_id, role)
);

CREATE TABLE IF NOT EXISTS creator_song_map (
  creator_song_id INTEGER PRIMARY KEY,
  local_song_id INTEGER NOT NULL UNIQUE REFERENCES songs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS creator_singer_map (
  creator_singer_id INTEGER PRIMARY KEY,
  local_singer_id INTEGER NOT NULL UNIQUE REFERENCES singers(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_creator_tags_local
  ON creator_sync_tags(locally_edited);

INSERT OR IGNORE INTO app_settings(key, value) VALUES ('theme_mode', 'system');
INSERT OR IGNORE INTO app_settings(key, value) VALUES ('active_singer_id', '');
`;
