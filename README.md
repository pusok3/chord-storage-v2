# Chord Storage V2

A fast, offline-first chord library, dated lineup planner, worship-leader manager, and guitar tuner
for Android. Built with React Native, Expo, TypeScript, Expo Router, and Expo SQLite.

## Current release

- Version **3.8.25** (Android versionCode 58)
- Installable APK: `dist/chord-storage-3.8.25-arm64.apk`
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
- **Singers** — camera or gallery pictures; plain-language profile help.
- **Tuner** — offset/tuning row removed; direction icon beside Tune up/Tune down; “play a note”
  wording.
- **New lineup** — first Sunday after today selected by default; “Single Song Lead” / “Multiple Song Leads”; muted unfinished-info card; assigned keys remain tappable for changes.
- **Settings** — Legacy keys first, then Import data, Export data, and Import legacy CSV last.
- **Navigation** — icon-only tabs. Selected and held tabs use the same soft teal area; no circular
  ripple.

## Data

- **Import data / Export data** replace the old “backup” wording; Export has an Everything / Selected songs toggle with Everything as default.
- Export all data or select specific songs for a smaller export file.
- Importing an export replaces the current library.
- Legacy CSV remains **import-only**.
- Schema v4 and export format v4 are unchanged.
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

`npm run quality` runs TypeScript, ESLint, **70 Jest tests in 15 suites**, schema checks, and the
v1→v2→v3→v4 migration check. Expo Doctor reports 20/20.

- [Visual identity](docs/VISUAL_IDENTITY.md)
- [Schema](docs/DATABASE.md)
- [Import/export](docs/IMPORT_EXPORT.md)
- [Copy review](docs/COPY_REVIEW.md)
- [Screenshots](docs/SCREENSHOTS.md)
- [App updates and release automation](docs/UPDATES.md)
- [Handover and test report](HANDOVER.md)
