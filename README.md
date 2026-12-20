# Worship Team

A fast, offline-first chord library, dated lineup planner, worship-leader manager, and guitar tuner
for Android, formerly named Chord Storage V2. Built with React Native, Expo, TypeScript, Expo
Router, and Expo SQLite.

## Current release

- Version **3.9.3** (Android versionCode 62)
- Installable APK: `dist/chord-storage-3.9.3-arm64.apk`
- Application ID: `com.pusok3.chordstorage`
- New app icon, adaptive icon, splash, and favicon from the supplied asset set.

## Visual identity — Tidal Teal

Cool turquoise-teal on predominantly neutral light and charcoal surfaces. See
[Visual identity](docs/VISUAL_IDENTITY.md).

## Main views

- **Lineups** — SUNDAYS & EVENTS eyebrow, inset cards, no mode labels. The focused chord reader is
  full-screen (tab bar hidden) and shows BPM/time instead of date/leader/position.
- **Focused reader** — saved/original key stays in the top-right button; transpose moves only the
  displayed chords. The key picker highlights the current singer key. Previous/Next sit at the end
  of the chart. Auto-scroll remains.
- **Library** — Lineup-first sort strip; Recent default.
- **Singers** — a plain roster for both roles with add, rename, and profile pictures; no archiving.
- **Tuner** — offset/tuning row removed; direction icon beside Tune up/Tune down; “play a note”
  wording.
- **New lineup** — first Sunday after today selected by default; “Single Song Lead” / “Multiple Song Leads”; muted unfinished-info card; assigned keys remain tappable for changes.
- **Settings** — shared section order for both roles (see Roles and lyrics below).
- **Navigation** — icon-only tabs. Selected and held tabs use the same soft teal area; no circular
  ripple.

## Roles and lyrics

- On first launch, and from **Settings → Your role → Change my role**, the app asks **Musician** or
  **Singer**. The choice is stored in `app_settings.app_mode` and switching it changes the visible
  tabs and tools immediately.
- **Musician** keeps the existing chord, singer-key, lineup, and tuner views.
- **Singer** shows Lineups, Library, Singers, and Settings. The Singers screen for Singer shows
  the simple roster with total singer counts only (no per-singer song-key counts). Settings shows
  Current Library and Total Singers counts. Lineup songs open a lyrics reader with a fixed
  reading line, an active-line highlight, and Slow → Medium → Stop auto-scroll. Previous / `N of M
  songs` / Next controls sit at the bottom, like the musician reader. Auto resumes from the current
  scroll position, and dragging during auto-scroll pauses and then resumes immediately from the
  new position. `[bracketed]` text is greyed out.
- Singer Library adds and edits **lyrics only** — no chord, key, BPM, or time-signature fields.
  Tapping a library song opens its singer edit view. Lineup creation and lineup cards hide key
  controls for singers.
- Lyrics are stored once per song in the new one-to-one `song_lyrics` table (schema v6), exported
  and imported with backups, and included in creator patches when present.
- A creator's own successful song save now marks that song **Creator verified** locally and
  advances the creator patch version, so the creator does not need to Pull their own upload.
- Creator Mode is role-specific: the original musician creator code is unchanged while the
  singer has a different creator code. Changing roles turns Creator Mode off for both roles.
  Normal users never upload patches or gain a verified mark from their own edits.
- A Singer lineup is Ready only when every song in it has lyrics (missing lyrics count as
  unfinished). Switching songs in the focused lyrics reader fades in like the chord reader.
  Bracketed labels use regular-weight grey text.
- Creator verification is scoped per role: a pulled musician creator song is verified only in
  Musician mode, and a singer creator song only in Singer mode.
- The eight starter singers now have bundled default profile pictures. Existing installs receive
  them for starter singers with no photo; Reset Data also restores the eight pictures.
- Settings sections use one order for both roles: **Appearance**, **Chord View** (Musician only:
  Bass Mode, Hide Bass Notes), **Updates** (Pull Latest Song Patches, App Updates), **Creator
  Mode**, **Role** (Change My Role), **Backup** (Import Data, Export Data, Import Legacy CSV for
  Musician only, Reset Data), **Reference** (Musician only: Music Theory), **About**.
- 3.9.3: the Singers tab is the third tab for both roles. Singer mode shows only the total singer
  count (in the Singers header and the Settings summary) with no per-singer song-key counts. The
  roster is a plain list: the Roster/Archived tabs, archive buttons, and restore controls are
  removed; adding and renaming singers and changing pictures remain. Schema v8 clears existing
  archive state so previously archived singers return to the active roster.
- 3.9.3: the app display name is **Worship Team** (launcher label, About, permission prompts,
  dialogs, and export/share text). A few legacy-file and database-format identifiers intentionally
  keep the old chord-storage name.

## Data

- **Import data / Export data** replace the old “backup” wording; Export has an Everything / Selected songs toggle with Everything as default.
- Export all data or select specific songs for a smaller export file.
- Importing an export replaces the current library.
- Legacy CSV remains **import-only**.
- Schema is v8 (singer archiving retired); export format v4 is unchanged apart from the
  additive optional `lyrics` field.
- Numbers mode now converts any diatonic chord root while keeping its quality: `Gsus` → `1sus`,
  `Dm` → `2m`, etc.
- Edit Song opens with Singer Keys collapsed.
- Song Details uses one Song Info tile; Chord Chart wording is consistent.

## App updates and release automation

- Settings → App Updates checks a configurable public Google Drive folder for `latest.json`.
- Downloads only after Update Now, verifies SHA-256, and opens Android's normal package installer.
- `npm run release:android` builds the production APK, extracts its version, hashes it, uploads the
  APK, verifies it, and uploads `latest.json` last.
- `npm run release:android:dry` performs the local build/measure/JSON steps without uploading.
- Configuration and credential setup: [docs/UPDATES.md](docs/UPDATES.md).

## Development

```bash
npm install
npm run quality
npx expo prebuild --platform android
npx expo run:android
```

`npm run quality` runs TypeScript, ESLint, **89 Jest tests in 20 suites**, schema checks, and the
v1→v2→v3→v4→v5→v6→v7→v8 migration check.

- [Privacy policy](PRIVACY.md)
- [Visual identity](docs/VISUAL_IDENTITY.md)
- [Schema](docs/DATABASE.md)
- [Import/export](docs/IMPORT_EXPORT.md)
- [Copy review](docs/COPY_REVIEW.md)
- [Screenshots](docs/SCREENSHOTS.md)
- [App updates and release automation](docs/UPDATES.md)
- [Handover and test report](HANDOVER.md)
