# Creator patches and data sync

## Model

Creator mode uploads **one small JSON patch per creator song save**. It no longer uploads the
entire library.

- Patch file: `creator-patch-000001.json`
- Latest pointer: `creator-latest.json`
- Folder: `EXPO_PUBLIC_CREATOR_PATCH_FOLDER_URL`

Each patch is a complete song record plus the singer/key assignments attached to that song. The
patch does not contain unrelated songs, settings, lineups, or photos. The latest pointer is
uploaded only after the immutable patch file succeeds.

The creator's save confirmation reads “Creator patch #1 uploaded.”

## Pull flow

Normal users open **Settings → Pull Latest Data**:

1. The user taps **Check for Patches**; the app reads `creator-latest.json` and compares it with the locally applied patch number.
2. It downloads the pending patches in numeric order.
3. It lists every song in the pending patches before asking for confirmation.
4. If patches exist, the same button becomes **Update Patch**. The user confirms once; no per-song selection is offered.
5. The app applies the patches automatically and sequentially, showing “Creator patch #N · x of y”.
6. After each successful patch, the local applied-patch number advances.

For each patch:

- If the song already exists, it is updated.
- If not, it is added.
- Only that song's singer-key assignments are replaced.
- A singer referenced by a key that does not exist locally is added to the roster and assigned.
- No creator deletion is published, so local songs are never removed by pull.
- Settings and lineups are never changed.

Song matching uses a creator-to-local ID map first, then the creator song ID, then normalized
title/artist.

## Tags

Songs received through creator patches get a small teal verified check in the lower-right of the
Library card. The lineup membership dot has been removed.

If the normal user later edits the song or its keys, the check remains but turns amber; the song
detail says “Creator patch #N · edited locally.” The next creator patch for that
song clears the local-edited state. The tag is provenance, not a guarantee that the local text is
byte-identical to the creator's.

## Creator's own saves

A successful creator save now tags that song as **Creator verified** locally and sets the local
applied patch to the new patch number. The creator does not need to Pull their own upload to see
the teal check, and their data version will not report the patch as pending.

Patches also carry an optional `lyrics` string (new in 3.9.0). Older patches without the field
leave existing lyrics untouched. Pulling a patch with lyrics writes them to `song_lyrics`; the
creator's own lyrics-only edits are uploaded the same way when Creator mode is on.

## Scope and limitations

- Patches are generated on creator song create/edit and song-detail key changes.
- No patch is generated for deletes, singer profile edits, lineup edits, or app settings.
- Existing libraries receive only the changed songs.
- A fresh/reset install needs an initial full baseline. That baseline path is not part of this
  patch stream yet.
- The Drive patch folder is public so normal users can read it with the app's API key. The embedded
  OAuth credentials remain an accepted risk for this private app.
