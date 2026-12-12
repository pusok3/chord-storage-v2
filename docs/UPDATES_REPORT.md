# Update system implementation report

## Files created

- `src/domain/updates/updateManifest.ts`
- `src/domain/updates/__tests__/updateManifest.test.ts`
- `src/lib/googleDriveUpdates.ts`
- `src/lib/apkUpdater.ts`
- `src/components/AppUpdatesSection.tsx`
- `scripts/release-android.mjs`
- `release.config.json`
- `.env.release.example`
- `docs/UPDATES.md`
- `docs/UPDATES_REPORT.md`

## Files modified

- `src/app/(tabs)/settings.tsx` — new App Updates section.
- `app.json` — version 3.5.0 / versionCode 18 / REQUEST_INSTALL_PACKAGES.
- `package.json` and `package-lock.json` — `expo-application`, `expo-intent-launcher`,
  `release:android`, `release:android:dry`.
- `.gitignore` — local release credentials.
- `README.md`, `HANDOVER.md`, `docs/SCREENSHOTS.md`.

## Dependencies

- **expo-application** — native installed versionName/versionCode.
- **expo-intent-launcher** — package-installer intent and unknown-source settings intent.
- **expo-clipboard** — Copy URL with a confirmation toast.
- **expo-file-system** (existing) — resumable download, native SHA-256 digest, FileProvider content URI.
- **expo-crypto** (existing) was not needed for APK hashing because File.digest supports SHA-256.

No Google SDK was added to the mobile app. The Drive API is called with standard HTTPS `fetch` and a
build-time public API key. No publishing credential is bundled.

## Architecture

The Settings component holds UI state only. Domain validation is pure and unit-tested. The Drive
client handles API listing, manifest read, and media URL construction. The updater service handles
native version lookup, download, checksum, and installer handoff. The release script is standalone
Node.js and uses Drive REST with OAuth/service-account auth.

## Test matrix

| Requirement | Result |
| --- | --- |
| Default/save/validate/persist folder URL | App test: saved an equivalent URL, restarted, persisted; invalid URL parser unit-tested |
| Check reads latest.json in memory | Passed folder listing against new public folder; folder is empty so latest.json reports missing |
| Detect newer/same/older version | Unit-tested |
| Strict manifest validation / no apkUrl | Unit-tested |
| Locate APK only on Update Now | Implemented and code-inspected |
| Download/progress/SHA-256/installer | Implemented; not exercised (no newer version/install test) |
| Installer permission settings | Android intent verified to open correct screen |
| Production build/version extraction/hash/JSON | Dry run passed with actual APK |
| API key included in production APK | Passed: key found in `assets/index.android.bundle` (value not logged) |
| Public folder listing / latest.json | Passed live via Drive API; new folder is empty |
| Actual APK download, progress, SHA-256, installer | Implemented; not yet exercised with a newer release |
| Drive upload APK/JSON order and duplicate handling | Implemented; not exercised (no publishing credentials) |
| Release summary/failure guards | Dry build and no-credential guard tested |
| Existing data preserved | 3.5.0 installed over 3.4.0; 215 songs/3 singers present |

## Current folder state

The updated official folder `1mF5QCPMw6D9D268604xhsR2fuC46P2-J` is currently empty. Upload
`app-release.apk` and `latest.json` with `npm run release:android` (requires publishing OAuth
credentials) before testing Update Now.

## Required manual configuration

1. Create a Google Cloud project and enable Google Drive API.
2. Create a public API key restricted to Drive API; add it to `.env.release.local` as
   `EXPO_PUBLIC_GOOGLE_DRIVE_API_KEY`.
3. Share the release folder as Anyone with the link → Viewer.
4. Give the publishing Google account Editor access.
5. Create an OAuth Desktop client and refresh token (or service-account JSON) in
   `.env.release.local`.
6. Run `npm run release:android` for a real publish.
7. Test an actual update with a device build signed by the same certificate.

The detailed setup is in `docs/UPDATES.md`.
