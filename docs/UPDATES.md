# APK updates and Google Drive releases

## Overview

Chord Storage V2 can check a public Google Drive folder for `latest.json`, compare its
`versionCode`, download the referenced APK only after **Update Now**, verify the SHA-256 checksum,
and hand the verified file to Android's normal package installer.

The release command builds the production APK, reads version information from the completed APK
with `aapt2`, calculates SHA-256, uploads the APK, verifies the upload, then uploads `latest.json`
last.

Default production folder:

<https://drive.google.com/drive/folders/1mF5QCPMw6D9D268604xhsR2fuC46P2-J?usp=sharing>

Folder ID: `1mF5QCPMw6D9D268604xhsR2fuC46P2-J`

This is **not yet populated** by this workspace because Google credentials were not available. See
“Current status” at the bottom.

## How it works

### Mobile read path

1. Settings stores the chosen folder URL in the existing SQLite `app_settings` table under
   `update_folder_url`.
2. Check for Updates validates the HTTPS Drive folder URL and extracts the folder ID.
3. The app calls Google Drive API v3 `files.list` for `latest.json` in that folder using a
   build-time public API key.
4. `latest.json` is read directly into memory with `alt=media`; it is never saved.
5. The manifest is strictly validated. Extra fields—including `apkUrl`—are rejected.
6. The remote `versionCode` is compared with the installed native `versionCode`.
7. Only after Update Now does the app list the APK by its manifest filename and call Drive API media
   download.

### Download and install

- APK is saved to app-private cache: `cacheDirectory/updates/chord-storage-update.apk`.
- Free space is checked before download.
- `expo-file-system`'s resumable download task reports percentage progress.
- SHA-256 is computed on the completed file with the native file digest API and compared to the
  manifest.
- On mismatch, the APK is deleted and installation is blocked.
- On match, the file's FileProvider content URI is opened with
  `Intent.ACTION_VIEW` / `application/vnd.android.package-archive`.
- Android displays its normal confirmation dialog. There is no silent install.
- Unknown-app installs are controlled by Android. The app includes a link to the per-app “Install
  unknown apps” settings screen.

### Version metadata

Version information is read from the built APK, not hardcoded in the release script. The native
Gradle version is the source of truth. Bump `expo.android.versionCode` and `expo.version`, run
`npx expo prebuild --platform android`, then run the release command.

## Google Cloud setup — mobile read key

The mobile app needs a **public Google Drive API key**; it must not use your personal Google account
or OAuth secrets.

1. Open Google Cloud Console and create/select a project.
2. Enable **Google Drive API**.
3. Create an API key under **APIs & Services → Credentials**.
4. Restrict the key under **API restrictions** to **Google Drive API**.
5. Put the key in `.env.release.local`:

   ```ini
   EXPO_PUBLIC_GOOGLE_DRIVE_API_KEY=your_public_drive_api_key
   ```

6. Build/release with that environment loaded. The release command loads
   `.env.release.local` automatically and passes it to Gradle/Expo.

Application restrictions for Android API keys normally require clients to send
`X-Android-Package`/`X-Android-Cert`; this React Native client does not add those automatically.
Therefore:
- keep the key restricted to the Drive API,
- monitor/adjust quotas,
- do not reuse this key for privileged operations.

The key can only read public Drive content and its scope is controlled by Google Cloud restrictions;
it cannot upload. Never put OAuth client secrets or refresh tokens in the app.

## Public folder setup

- Share the release folder as **Anyone with the link → Viewer**.
- Keep exactly one `app-release.apk` and one `latest.json` in the folder.
- Users must not need a Google account to check or download.

## Google Cloud setup — publishing account

The publishing account must have **Editor** access to the destination folder. Its credentials stay
on the release machine/CI; they are never bundled into the APK.

### Recommended: OAuth refresh token

1. Create an OAuth client of type **Desktop app** in Google Cloud.
2. Use the Google OAuth 2.0 Playground (or your own OAuth helper) with your own OAuth credentials and
   the scope:

   `https://www.googleapis.com/auth/drive`

3. Exchange the authorization code for tokens and copy the refresh token.
4. Set in `.env.release.local`:

   ```ini
   GOOGLE_OAUTH_CLIENT_ID=...
   GOOGLE_OAUTH_CLIENT_SECRET=...
   GOOGLE_OAUTH_REFRESH_TOKEN=...
   ```

### Alternative: service account

- Create a service account, enable Drive API, share the release folder with its email as Editor.
- Put the JSON outside the repository and set:

  ```ini
  GOOGLE_SERVICE_ACCOUNT_FILE=/absolute/path/outside/repo/service-account.json
  ```

- Service accounts can hit Drive storage quota limits when uploading into My Drive; OAuth refresh
  token is the recommended path for this folder.

### CI shortcut

For short-lived CI tokens you may set `GOOGLE_DRIVE_ACCESS_TOKEN`, but do not persist it.

## Configure the publish destination

Edit `release.config.json`:

```json
{
  "packageName": "com.pusok3.chordstorage",
  "folderUrl": "https://drive.google.com/drive/folders/1mF5QCPMw6D9D268604xhsR2fuC46P2-J?usp=sharing",
  "folderId": "1mF5QCPMw6D9D268604xhsR2fuC46P2-J",
  "apkFileName": "app-release.apk",
  "manifestFileName": "latest.json",
  "reactNativeArchitectures": "arm64-v8a"
}
```

This is the publishing destination. It is deliberately separate from the user-editable folder URL
inside Settings. Changing the app's update folder does not change where releases are published.

## Release a new version

1. Bump `expo.version` and `expo.android.versionCode` in `app.json`.
2. Run prebuild so the native Gradle project uses the new version:

   ```bash
   npx expo prebuild --platform android --no-install
   ```

3. Create `.env.release.local` from `.env.release.example` and fill in:
   - `EXPO_PUBLIC_GOOGLE_DRIVE_API_KEY`
   - publishing OAuth credentials or a service account
   - `RELEASE_NOTES` (or pass `--notes`)

4. Run:

   ```bash
   npm run release:android
   ```

5. Optionally build/hash/generate locally without uploading:

   ```bash
   npm run release:android:dry
   ```

The command performs:

**build APK → inspect actual version → SHA-256 → authenticate → compare published version →
upload APK → verify APK size/MD5 → write latest.json → upload JSON → verify JSON read-back → confirm
one active file of each name**.

The summary prints build/version/size/hash/upload status/destination. Any failure exits non-zero.

## latest.json format

```json
{
  "versionCode": 18,
  "versionName": "3.5.0",
  "apkFileName": "app-release.apk",
  "sha256": "ACTUAL_APK_SHA256",
  "releaseNotes": "Release notes here."
}
```

There is no `apkUrl`. The app locates both files inside the configured Drive folder with the Drive
API.

## Android signing and updates

The current `android/app/build.gradle` release build type is signed with the existing debug
keystore. Android will only install an update with:

- the same package ID (`com.pusok3.chordstorage`),
- the same signing certificate,
- a higher versionCode.

Updates therefore work when the APK is built from this project on the same signing setup. Do not
lose or change the signing key after distributing an APK. A proper public release should use a
stable release keystore; changing it later breaks update installation and requires uninstalling
(losing app data unless exported).

## Testing checklist

- Save a folder URL in Settings and restart: URL remains saved.
- Invalid/non-Google/non-HTTPS URL: rejected before saving.
- Missing API key: Check shows a configuration error.
- latest.json missing/invalid/extra field: Check shows a clear error and does not download.
- Remote version lower: no downgrade offered.
- New version: shows version and release notes.
- Update Now: download progress, SHA-256 verification, Android installer.
- Cancel/deny install: app remains intact.
- Successful install: same package/data, new version.
- `npm run release:android:dry`: builds, extracts version/hash, writes `dist/latest.json`.
- Production upload: APK first, JSON last, no duplicates.

## Exact local API key location

The mobile API key is read by `src/lib/googleDriveUpdates.ts` from:

```ini
# .env.release.local
EXPO_PUBLIC_GOOGLE_DRIVE_API_KEY=...
```

`.env.release.local` is gitignored and has mode `600`. The build/release scripts load it with
Node’s `--env-file-if-exists` flag; Expo inlines the public variable into the release bundle. Do not
add it to `app.json`, Gradle files, source, or `release.config.json`.

A safe placeholder lives in `.env.release.example`. Copy it if `.env.release.local` is missing.

## Verify the source

```bash
npm run check:drive-source
```

This uses the configured key and folder ID, lists the public folder, fetches `latest.json`, and
checks whether the APK named by the manifest exists. It never prints the API key.

## Current status in this workspace

- Mobile UI, validation, Drive API client, downloader, SHA-256 check, FileProvider/content URI, and
  installer intent are implemented.
- The app builds with `expo-intent-launcher` and `expo-application`; `REQUEST_INSTALL_PACKAGES` is
  declared.
- **Google Drive API key is configured and verified** in `.env.release.local`; the production
  APK bundle contains the key and the in-app check successfully listed the folder and read
  `latest.json`.
- The official folder serves the uploaded `com.pusok3.chordstorage` 3.9.2 (61) release. The APK
  and matching latest.json were uploaded and verified in order (SHA-256
  `8bfdc852c98b799bf424ac6a537135b6d912dd94a4f4e4a519a3c7cb76a41a04`).
- Publishing OAuth credentials are configured in `.env.release.local` for the release command.
- A production-signing keystore was not added or changed; the existing debug-signing setup is
  preserved.
