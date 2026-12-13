# Moving from `com.moimori.chordstorage` to `com.pusok3.chordstorage`

The application ID is now `com.pusok3.chordstorage`. This is a **new Android app**, not an in-place
update of the old package.

## Before installing the new APK

1. Open the old app (`com.moimori.chordstorage`, version 3.6.x).
2. Go to **Settings → Export data → Export all data**.
3. Save or share the resulting `chord-storage-export-….zip` somewhere the new app can read, such as
   Downloads.
4. Keep the old app installed until the new app has imported the file.

## Install and import

1. Install `chord-storage-3.8.24-arm64.apk`. Android will install it **alongside** the old app.
2. Open the new app → **Settings → Import data → Choose import data**.
3. Select the ZIP from step 3.
4. Tap **Import data**, then confirm **Import data**. With a fresh package, nothing matches, so all songs and singers are added. If an existing item matches, enable the replacement toggle first.
5. Verify the song, singer, lineup, saved-key, and picture counts. The tested import restored
   **215 songs, 3 singers, 1 lineup, 7 saved keys, 214 old keys, and 1 singer picture**.
6. Close/verify the new app, then uninstall the old `com.moimori.chordstorage` app.

## Auto-update implications

- The old package **cannot** auto-update to the new package. Android requires the same application
  ID and signing certificate.
- The new package can auto-update itself normally once the Drive folder contains a release built
  with `com.pusok3.chordstorage`.
- Do **not** upload a new-package APK to the shared folder while any old-package installs remain:
  their updater would download it and Android would reject the install.
- The Google Drive API key does **not** need to change. Its application restriction is None.
- If the key is later restricted to Android apps, add `com.pusok3.chordstorage` and the signing
  certificate SHA-1 `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`.
