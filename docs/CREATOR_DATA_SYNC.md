# Creator mode and data sync

## How it works

Creator mode is gated by `EXPO_PUBLIC_CREATOR_MODE_KEY`. Once enabled, every song save (create
or edit) builds a **full** library ZIP backup and uploads it to the public Drive folder configured
by `EXPO_PUBLIC_DATA_SYNC_FOLDER_URL`.

Files in the folder:

- `data-backup.zip` — latest full backup, replaced on each creator save.
- `data-latest.json` — revision metadata, uploaded after the backup:
  ```json
  {
    "revision": 2,
    "backupFileName": "data-backup.zip",
    "sha256": "...",
    "updatedAt": "...",
    "songId": 2,
    "songTitle": "Praise",
    "appVersion": "3.8.5"
  }
  ```

The revision increments by one for each save.

Normal users open **Settings → Pull Latest Data**. The screen reads `data-latest.json` with the
public Drive API key and enables Pull only when the remote revision is newer than the locally
tagged `data_sync_last_pulled_revision`. Pulling verifies the ZIP checksum, merges matching songs
and singers from the creator backup, preserves unrelated local data, and then stores the new local
revision.

## Credentials

This build intentionally embeds the Google OAuth client ID, client secret, and refresh token as
`EXPO_PUBLIC_DATA_SYNC_*` values so the creator can upload without a separate backend. Those values
are extractable from the APK. This was an explicit tradeoff for a private/niche app: do not
redistribute this APK publicly or treat the creator keyword as a security boundary.

The creator keyword is only a UI gate and is also extractable. To revoke/rotate, invalidate the
refresh token or replace the `EXPO_PUBLIC_DATA_SYNC_*` values and rebuild.

Because the Drive folder is public so normal users can pull, **the creator backup is publicly
readable by anyone who has the folder link or the embedded API key**. Do not use creator mode for
private data unless the folder/access model is changed.
