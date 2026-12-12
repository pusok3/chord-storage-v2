# Legacy CSV and data import/export

## Legacy CSV format

Chord Storage V2 imports the legacy Chord Storage CSV format (22 columns, headerless). CSV export
from the app has been removed; use the full ZIP backup for round-tripping current data.

```
title, artist, bpm, timeSignature,
intro, verse, preChorus, chorus, instrumental, bridge, outro,
introNum, verseNum, preChorusNum, chorusNum, instrumentalNum, bridgeNum, outroNum,
currentKey, originalKey, isLineup, time
```

Encoding and conventions:

- UTF-8, no BOM
- CRLF records, no final CRLF in the reference export
- RFC 4180 quoting
- literal `\n` sequences represent line breaks inside song content
- lowercase `true` / `false`
- local wall-clock timestamp `YYYY-MM-DD HH:mm:ss.ffffff`
- blank/absent time signatures are normalized to `4/4`; the app does not offer a "None" meter

### Legacy import

The importer:

1. parses and validates all rows without writing;
2. normalizes keys and recognized chord roots/bass notes to canonical sharp notation;
3. classifies each chart's key fit and preserves the recorded Legacy Current Key in migration
   staging;
4. shows every song for review, with source-key correction for questionable conversions;
5. blocks final import for `needs_review` songs until explicitly confirmed or corrected;
   confirming removes the song from the Needs review filter immediately;
6. optionally assigns the recorded Current Key to a singer;
7. inserts songs, assignments, and staging rows in one transaction.

No singer is inferred or created automatically.

### Selected-song exports

The Export data screen can create a smaller file with only chosen songs. It keeps the singers and
saved keys used by those songs, plus any old-key/import records those rows refer to. Lineups are not
included in a selected-song export.

All imports are merges. Importing never wipes the current library. The app compares the
file with the current database and shows toggles only for matches:

- **Replace existing songs** — updates the matching songs and replaces their singer-key and
  old-key rows. Leave it off to keep the current versions.
- **Replace existing singers** — updates matching singer profiles and pictures. Leave it off to
  keep the current profiles.
- New songs and singers are always added.
- Missing lineups are added; lineups with an existing date are kept, never replaced.
- Existing songs, singers, lineups, and all settings that are not selected for replacement stay.

Selected-song exports are marked with `exportScope: "songs"` and include only the chosen songs
and singers (plus every song attached to a chosen singer). Older selected exports made before the
scope marker are recognized by the generated `chord-storage-export-<count>-songs-....zip`
filename. The import behavior is the same merge-with-toggles flow for full and selected files.

## Export file format

### Version 4 — ZIP export package

The app writes `.zip` export files named `chord-storage-export-YYYYMMDD-HHMMSS.zip` (and a selected-song variant).

```
manifest.json
singer-photos/<singer-id>-<uuid>.webp
```

`manifest.json` contains:

- `format: "chord-storage-backup"`
- `version: 4`
- `schemaVersion: 4`
- `createdAt`, `appVersion`
- `songs`, `singers` (including archived status and relative `photoPath`), `assignments`,
  `importBatches`, `legacyCurrentKeys`, and `settings`
- `lineups` (date, explicit leadership mode, single leader, timestamps)
- `lineupSongs` (song, per-song leader suggestion/reference, position, timestamps)

The pictures are real compressed image bytes inside the ZIP, never Base64 or JSON blobs. The ZIP
uses stored image entries (they are already compressed) and a deflated manifest. fflate is used
after yielding to the UI; the React Native runtime has no Web Worker, so the native-worker async
path is not used.

Restore validation:

- Validates unique lineup dates, unique songs per lineup, valid `single`/`multiple` leader shape,
  and every singer/song reference before writing.
- Limits package size (100 MB), image size (8 MB per picture), and manifest size (16 MB).
- Requires `manifest.json`, validates all existing backup invariants, and rejects unsafe/duplicate
  photo paths.
- Checks JPEG/PNG/WebP signatures. Missing or corrupt pictures are removed from the restored
  singer rows and fall back to initials; they do not abort the library restore.
- Writes database records transactionally before writing the validated image files.
- Cleans unreferenced old picture files after a successful restore.

### Transpose values

Full backup v4 includes each song’s `transposeValue`. Version 3 and older backups do not; they
restore with `transposeValue: 0`. Legacy CSV has no transpose column and does not carry it.

### Older ZIP and JSON backups

- Version 3 ZIP backups (`schemaVersion: 3`) restore songs, singers, keys, pictures, and lineups;
  their songs receive `transposeValue: 0`.
- Version 2 ZIP backups (`schemaVersion: 2`) restore the full library and pictures with **zero
  dated lineups**.
- Version 1 JSON backups remain restorable. They contain no `photoPath` or lineup data; restored
  singers start with initials and lineups begin empty.
- After restoring an older backup, old local singer-photo files not referenced by the restored data
  are cleaned up.

### CSV compatibility

The legacy CSV does not contain singer pictures, dated lineups, or a global active singer. It still
carries the 22-column legacy structure and the `isLineup` Home flag. Full ZIP backups are the only format that carries
dated lineups and singer pictures.
