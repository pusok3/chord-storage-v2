# Database schema

SQLite database: `chord-storage.db` (WAL, foreign keys ON, synchronous NORMAL).

Schema version: **8**. Schema v8 clears singer archive state (archiving is removed). Schema v7
scopes creator verification tags by role (`creator_sync_tags.role`) and seeds default photo paths
for starter singers. Schema v6 adds one-to-one lyrics storage (`song_lyrics`); v5 adds
creator-sync tags and ID maps; v4 adds the permanent per-song transpose value.

## Permanent data

### songs

Title, artist, BPM, time signature, Original Key, chord sections, a permanent `transpose_value`
(integer −12…+12, default 0), legacy Home flags/timestamps, and timestamps. `is_home` is retained
for compatibility but is no longer used to build a lineup screen.

`transpose_value` is edited only from the focused chord reader. It shifts the displayed key/chords
in that reader; the stored singer key and lineup key badges remain the base key. Schema migration
v3→v4 adds the column with a 0 default without touching existing values.

### singers

Globally unique names and optional relative `photo_path`. Singer archiving was removed in 3.9.3;
the legacy `archived_at` column remains in the table for backup compatibility and is cleared by
the v7→v8 migration. All singers are available for key assignments and lineups.

**Starter singers:** when the database has no singer rows, the app creates **Ate Pam, Chin,
Jhoanah, Princess, Jun, Jonathan, Nicole, and Godwin** on open. It does not overwrite or add to an
existing roster.

### song_singer_keys

One permanent assignment per `(song_id, singer_id)`. Sparse: absence means unassigned. This table is
the only source of a lineup's effective key.

### app_settings

Theme mode, the chosen role (`app_mode`: `musician` or `singer`; absent until first chosen), and
legacy active-singer ID. The legacy `active_singer_id` value is retained for backup
compatibility but is no longer exposed as a manual selection. Derived active status comes from
lineups.

### song_lyrics

`song_id INTEGER PRIMARY KEY REFERENCES songs(id) ON DELETE CASCADE` and `lyrics TEXT NOT NULL`.
One optional row per song; absence means no lyrics. Lyrics are intentionally kept out of `songs`
so chord/list queries never load large lyric text. Export writes `lyrics` onto each song in the
backup document; older exports without it are accepted.

### creator_sync_tags

Per-song verification provenance, one row per `(song_id, role)` with `role` in
`'musician' | 'singer'`. A role only sees its own role's tag, so a creator patch pulled in one
role is not shown as verified after switching roles. `locally_edited` is likewise marked per role.
Existing pre-v7 tags migrate to the `musician` role (the original creator stream).

## Dated lineups

### lineups

- `lineup_date` — unique local `YYYY-MM-DD`
- `leadership_mode` — `single` or `multiple`
- `song_leader_id` — required for single mode, NULL for multiple
- timestamps

```sql
CHECK (leadership_mode IN ('single','multiple'))
CHECK (
  (leadership_mode = 'single' AND song_leader_id IS NOT NULL) OR
  (leadership_mode = 'multiple' AND song_leader_id IS NULL)
)
```

Singer foreign key: `ON DELETE RESTRICT`.

### lineup_songs

- `lineup_id` → lineups, `ON DELETE CASCADE`
- `song_id` → songs, `ON DELETE CASCADE`
- `song_leader_id` — per-song singer/history suggestion; nullable for drafts
- `position` — 0-based order
- timestamps

`UNIQUE(lineup_id, song_id)`. Singer foreign key `ON DELETE RESTRICT`.

Single mode uses the lineup-level leader for all songs; the per-song value is retained history.
Multiple mode uses each per-song leader.

## Derived “active” singers

A singer is **active** only while referenced by at least one saved lineup:

- single mode: `lineups.song_leader_id`;
- multiple mode: any `lineup_songs.song_leader_id` in that lineup.

There is no manual active-singer write path in the UI. Settings shows the **total number of singer
profiles**; lineup-derived active status only controls the ACTIVE tags.

For a single song, the ACTIVE badge in Song Details/Edit Song comes from:
`lineup_songs` for that song, using the lineup leader in single mode or the per-song leader in
multiple mode. A singer can therefore be active for one song and not another.

## Migrations

- v1 → v2: `ALTER TABLE singers ADD COLUMN photo_path TEXT;`
- v2 → v3: create `lineups` and `lineup_songs`.
- v3 → v4: add `songs.transpose_value`.
- v4 → v5: drop the legacy Home columns and create the creator-sync tag/map tables.
- v5 → v6: create `song_lyrics`.
- v6 → v7: rebuild `creator_sync_tags` with role-scoped keys and seed default photo paths for the
  eight starter singers.
- v7 → v8: clear all `singers.archived_at` values (singer archiving removed).

Both steps run in one transaction when an old database is opened; old Home rows are preserved and
no dates are invented. Version 2.2 does not alter these tables.

## Backup

Backup format version **3** / schema version **3** includes lineups and lineupSongs. Older version
1 JSON and version 2 ZIP backups normalize missing lineup arrays to empty. The legacy
`active_singer_id` setting is preserved for compatibility but is not a manual UI state.

## Related docs

- [Lineup model](LINEUPS.md)
- [Backup format](IMPORT_EXPORT.md)
- [Singer pictures](SINGER_PHOTOS.md)
