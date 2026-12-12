# Singer profile pictures

Singer pictures are an optional, single-image field on the global singer profile. The feature is
archive-safe and does not create a media gallery.

## Storage model

- SQLite stores only one relative path in `singers.photo_path`:
  `singer-photos/<singer-id>-<uuid>.<webp|jpg>`.
- Files live in the app's private document directory (`Paths.document`), under `singer-photos/`.
- The runtime resolves the relative path against the current installation's document directory.
- No image bytes are stored in SQLite, JSON, or Base64.
- A replacement always uses a new UUID filename, so image cache entries cannot point at stale
  content.
- Max stored dimensions: **512 × 512**, WebP at quality **0.8**, JPEG quality **0.8** fallback.

## Selection and processing

1. Android system photo picker (`expo-image-picker`), images only, single selection,
   `allowsEditing` with 1:1 crop.
2. `expo-image-manipulator` loads at a bounded `1024 × 1024` decode size so a camera original is
   not decoded at full resolution.
3. Any residual non-square edges are centre-cropped; the result is resized to at most 512 px.
4. The result is saved to a temporary cache file, then moved to persistent private storage.
5. The database row is updated before the previous image is deleted.
6. If the database update fails, the new file is deleted and the old picture/path stays intact.
7. Temporary picker/manipulator files are deleted best-effort.

## Replace / remove / cleanup

- Replace uses a new filename, updates SQLite, then deletes the old file.
- Remove clears `photo_path` first, then deletes the file; the singer and assignment are untouched.
- At app startup, files in `singer-photos/` that are not referenced by any singer (including
  archived singers) are removed best-effort. Referenced files are never deleted by cleanup.
- If a file is missing or corrupt, `SingerAvatar` catches the load error and shows initials. The
  screen continues working.

## Display integration

`SingerAvatar` uses `expo-image` with `contentFit="cover"`, a circular container,
`cachePolicy="memory"`, and a unique `recyclingKey` derived from the relative path. It is used on:

- Lineup cards and individual lineup song leader rows
- Singer selector sheet
- Singers main tab (active and archived)
- Song Details active and archived singer-key rows
- Add/Edit Song singer key list
- Import singer choice sheet
- Settings no longer shows an active-singer avatar; active counts are derived from lineups.

Initials are rendered under the image as a progressive, non-blocking fallback. Image loading does
not block navigation or chord transposition. A singer’s ACTIVE badge is now lineup-derived; there
is no manual active-singer selection.

A fresh empty database gets the starter roster **Ate Pam, Chin, Jhoanah, Princess, Jun, Jonathan,
Nicole, and Godwin**, all without pictures; the usual add/replace flow applies from there.

Singer photo changes can use the gallery picker or the built-in camera. Camera permission is
requested at the point of use; both paths share the same square crop, MAX_AVATAR_EDGE=512 resize,
compression, and atomic database/file replacement flow.

## Backup and restore

Full backups are now ZIP packages (`chord-storage-backup-YYYYMMDD-HHMMSS.zip`) containing:

- `manifest.json` — version 3, schema version 3, with all existing backup data, dated lineups,
  and singer `photoPath` values
- `singer-photos/...` — the compressed images

The ZIP is created with fflate after yielding to the UI; pictures are already compressed and are
stored without a second compression pass. No Base64 is used. Restore validates the manifest, checks
image signatures and size limits, extracts the pictures, restores the SQLite transaction, writes
the files into the current document directory, and falls back to initials for missing/corrupt
files. Older version 1 JSON and version 2 ZIP backups remain restorable; they contain no dated
lineups and legacy JSON contains no pictures.

## Observed measurements (headless Android arm64 emulator)

- 3,000 × 2,000 source JPEG: 359 KB → **512 × 512 WebP: 16,096 bytes (15.7 KiB)**.
- A replacement of that image produced a **14.4 KiB** WebP; the old file was gone from
  `singer-photos/` after the operation.
- Ten additional seeded WebP avatars were **7.5–11.2 KiB** each.
- A 60-singer roster with 11 pictures rendered in the virtualized management list. A scroll sample
  reported 169 frames, **8 janky frames (4.73%)**, median 25 ms, 90th percentile 28 ms under the
  emulator's software renderer. Total process PSS was about **103 MB**.
- Before virtualizing the selector/management lists, the same class of 60-singer scroll measured
  17.93% janky frames on the same emulator. The virtualization change materially reduced jank.
- A 60-singer/11-picture ZIP was **138,313 bytes** total; its manifest was 155,135 bytes
  (compressed to 20,566) and its pictures totaled 115,692 bytes.
- Backup restore on a cleared installation restored the **215-song library with its singer and
  picture**. A **60-singer/11-picture** package restored all 60 singers and all 11 pictures over
  an existing installation. A version 2 backup restored the library and pictures with zero dated
  lineups; an older version 1 JSON backup restored the 215-song library without pictures.

These are emulator/software-rendering measurements, not physical-device claims.
