# Worship Team — 3.9.3 handover

## Deliverable

- **Project:** `/Volumes/External SSD - 2TB/git projects/chord-storage-rebuild`
- **Display name:** Worship Team
- **App ID:** `com.pusok3.chordstorage`
- **Signing certificate SHA-1:** `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`
- **Signing certificate SHA-256:** `FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`
- **Version:** **3.9.3** (versionCode **62**)
- **APK:** `dist/chord-storage-3.9.3-arm64.apk`
- **SHA-256:** `6e1bcc8cfd19f9cf0e6fc8e63ef1ff0561151c7b96c021ece6a1c3ef0f745bf2`
- **Schema:** v8 (singer archiving retired)
- **Tests:** 89 / 20 suites

```bash
adb install -r dist/chord-storage-3.9.3-arm64.apk
```

## 3.9.3 Singer tab, plain roster, shared settings order, and Worship Team rename

- Both roles now use the same Settings order: **Appearance** (Theme); **Chord View** (Musician
  only: Bass Mode, Hide Bass Notes); **Updates** (Pull Latest Song Patches, App Updates);
  **Creator Mode**; **Role** (Change My Role); **Backup** (Import Data, Export Data, Import
  Legacy CSV for Musician only, Reset Data); **Reference** (Musician only: Music Theory);
  **About**. Change My Role is now its own ROLE section after CREATOR MODE.
- Singer tabs are now Lineups, Library, **Singers** (third tab), and Settings. The Tuner remains
  Musician-only. Singer Singers shows the simple total (`N singers total`) and no per-singer
  “song keys” counts. The Settings summary shows **Current Library** and **Total Singers** for
  both roles. Musician Singers retains its per-singer key-count line.
- Singer archiving is removed for both roles. Singers is a plain list: the Roster/Archived
  segmented control, archived badges, Archive button, Restore action, and archive confirmation
  dialog are removed. Adding, renaming, and changing pictures remain. Schema v8 clears existing
  `singers.archived_at` values (profiles, keys, pictures, and history are preserved); the legacy
  column stays for backup compatibility.
- The app display name is now **Worship Team** everywhere user-facing: app.json/Android launcher
  label, permission prompts, About, exit/onboarding dialogs, export/share text, updater messages,
  Music Theory copy, database/export validation messages, README, and PRIVACY.md. App ID
  `com.pusok3.chordstorage` and internal file/format names stay unchanged.
- 89 tests / 20 suites, TypeScript, ESLint, schema check, and v1→v8 migration check pass.
- Emulator validation: `aapt2` reports application label **Worship Team** and version 3.9.3 (62);
  Singer shows 4 tabs with Singers third, “8 singers total”, no key counts, and Settings shows
  Current Library + Total Singers 8; singer section order matched Appearance → Updates → Creator
  Mode → Role → Backup → About; Musician settings matched Appearance → Chord View → Updates →
  Creator Mode → Role → Backup (incl. Import Legacy CSV, Reset) → Reference → About; Musician
  Singers kept key counts and had no archive controls.

## 3.9.2 lyric readiness, role verification, default pictures, and Singer settings

- A Singer lineup is Ready only when every lineup song has non-empty lyrics. Missing lyrics are
  included in the “to finish” count. LineupForm shows how many songs still need lyrics, and
  lineup/song picker rows show “No lyrics yet” for songs missing them.
- Changing songs in the focused lyrics view now swaps the keyed reader inside an
  `Animated.View` and fades the whole reader from 0 to 1 over 220 ms — the same transition used by
  the focused chord reader. It no longer remounts the modal shell.
- Singer Settings sections are now: APPEARANCE (Theme), UPDATES (Pull Latest Song Patches,
  App Updates), CREATOR MODE (Enable/Disable Creator Mode), BACKUP (Import Data, Export Data,
  Reset Data), ABOUT (about card plus the existing Change my role row).
- Creator verification is role-scoped in schema v7. `creator_sync_tags` now uses
  `PRIMARY KEY (song_id, role)` with `role IN ('musician','singer')`. New patches include
  `creatorRole`; old patches without it are musician patches. Library summaries, song details,
  and edit warnings read only the active role's tag. Local edits mark only that role's tag.
  Existing pre-v7 tags migrate to the musician role.
- The built-in check proved separation: after seeding a musician-scoped tag via sqlite on the
  emulator, Singer Library showed no check for that song; switching to Musician showed the teal
  check. A Singer lyric edit left the musician tag's `locally_edited = 0` in SQLite.
- The eight starter singers now have bundled default pictures from the supplied
  `Desktop/singer dps` set (1024 px originals resized to 512 px JPEGs). Schema v7 sets default
  photo paths for starter singers updating from an older v6 database; a fresh install and reset
  insert those paths directly. The bundled image is decoded with expo-image, written through
  ImageManipulator, and copied to `singer-photos/default-*.jpg`; this avoids the release-Android
  drawable-name URI problem found during validation. Reset Data restores all eight pictures.
- 89 tests / 20 suites, TypeScript, ESLint, schema check, and v1→v7 migration check pass.
- Emulator validation: upgraded the existing v6 app to v7 with data intact; all eight default
  photos appeared; Singers roster rendered the supplied photos; Reset Data (both CONFIRM steps)
  recreated eight starters with photos; after reset the role chooser appeared. Screen recording
  confirmed the 220 ms fade on Next. Singer Settings order and headings matched the requested
  list. Lineup Ready state with lyrics was verified before reset.

## 3.9.1 Singer lyrics reader and role-specific Creator Mode

- Singer lyrics auto-scroll now resumes from the current scroll position after Auto is stopped and
  started again. Only a lyric already at the very bottom starts over from the top. Auto's cycle
  remains Auto → Slow → Medium → Stop.
- While auto-scrolling, dragging the lyrics pauses the automatic movement. After the drag and any
  momentum finish, auto-scroll immediately continues from the reader's new position.
- `[bracketed]` text in the focused lyrics view is drawn in the muted grey used by bass mode chords;
  the rest of the line keeps the normal or active-line accent colour. The reading-line highlight is
  retained, including for bracket-only lines where only the background marks the active line.
- The focused lyrics view now has Previous / `N of M songs` / Next controls pinned to the bottom.
  Changing songs stops auto-scroll, resets to the top of the new lyric, and remounts the reader.
- Tapping a song in the Singer Library now opens the singer edit screen directly.
- Creator Mode is split by role: `creator_mode_enabled` (musician, original code via
  `EXPO_PUBLIC_CREATOR_MODE_KEY` unchanged) and `creator_mode_enabled_singer` (new code via
  `EXPO_PUBLIC_SINGER_CREATOR_MODE_KEY`, format `creator-si` + four chars + `ng`). The sheet title,
  copy, and success toast follow the active role.
- Changing roles clears both Creator Mode flags. The user must enter the new role's creator code to
  enable Creator Mode again; the success toast notes when Creator Mode was turned off.
- Singer Creator Mode lyric saves auto-upload a creator patch (with lyrics), mark that song
  Creator verified locally, and advance the applied patch locally, so Pull reports up to date.
  Normal users never upload and never gain a verified state from their own add/update.
- Emulator validation: Singer role switch; library tap opened Edit lyrics; `[VERSE]` and `[CHORUS]`
  grey inside the active line; bottom `1 of 2 songs` → Next loaded `2 of 2 songs` → Previous
  returned; Auto resumed mid-lyric without jumping top; swipe during Slow auto-scroll moved earlier
  and continued from there; the original musician creator code was rejected in Singer's gate, the
  new Singer code enabled, switching roles showed Creator Mode turned off, the original musician
  code still enabled Musician Creator Mode, and switching back to Singer cleared it again.
- 88 tests / 20 suites, TypeScript, ESLint, schema check, v1→v6 migration check pass.

## 3.9.0 Musician & Singer roles, lyrics, creator self-verification

- First launch (when `app_settings.app_mode` is unset) shows a role chooser with two cards:
  **Musician** and **Singer**, then Continue. **Settings → Your role → Change my role** opens the
  same chooser in an animated sheet, with the current role preselected and a disabled
  “Keep current role” button. Switching updates the tabs immediately and survives restart.
- **Musician** keeps the existing five-tab chord/key/lineup/tuner experience.
- **Singer** shows only Lineups, Library, and Settings.
- Singer lineups hide key columns/pills, key prompts, missing-key status, and the key picker in
  new/edit lineup and song picker. Leader selection and lineup editing still work.
- Singer lineups open `LineupLyricsView`: a full-screen lyrics reader with a fixed teal reading
  line, the line crossing it highlighted, and Auto → Slow → Medium → Stop scrolling. (The bottom
  Previous/Next controls were added in 3.9.1.)
- Singer Library uses the normal search/sort/add flow but song cards have no key badge. The song
  screen shows lyrics only, and the add/edit forms accept title, artist, and lyrics (no BPM,
  time signature, original key, chord sections, or singer keys).
- Singer Settings: Appearance, Creator & Data, App Updates, Your role, Library data (Import data,
  Export data, Reset Data — no Import legacy CSV), About. Focused Chord View and Reference are
  hidden. About copy is role-specific.
- Schema v6 adds `song_lyrics(song_id INTEGER PRIMARY KEY REFERENCES songs(id) ON DELETE CASCADE,
  lyrics TEXT NOT NULL)`. It is a one-to-one side table, so chord/list queries never load lyrics.
  Lyrics save with song, title and artist only; song `updated_at` advances.
- Backup documents carry an optional `lyrics` field on each song (old exports accepted). Full
  restore, merge import, selected-song restore, export subset, and reset all handle lyrics.
- Creator patches carry optional `lyrics` (older patches leave existing lyrics untouched).
- After a creator's own patch upload succeeds, `markCreatorPatchUploaded` writes the
  `creator_sync_tags` row with `locally_edited = 0` and sets `creator_patch_last_applied` to that
  patch. The creator sees the live teal verified check straight away and the Pull screen reports
  up to date without downloading their own patch. Failed uploads keep the existing amber state.
- 87 tests / 20 suites, TypeScript, ESLint, schema check, v1→v6 migration check pass.
- The creator upload/self-verification path was not exercised against the live patch folder, to
  avoid publishing test data to the shared creator patch stream. The unchanged upload path now
  calls `markCreatorPatchUploaded` only after both uploads succeed.
- Emulator validation: role chooser card selection; Singer 3-tab layout; add lyrics song
  (Amazing Grace); singer library hides keys; create lineup with no key UI and “Everything is set”;
  lineup song opens lyric reader with reading line/highlight; Auto/Slow scroll moved the text and
  advanced the highlight; switch role modal changed settings and restored 5 tabs for Musician;
  restart kept the Singer role and showed 3 tabs; Musician song detail still reads normally.

## New: in-app APK updates

Settings now has an **App Updates** section:

- Google Drive folder URL input with validation and Save URL.
- Persisted in the existing SQLite `app_settings` table (`update_folder_url`); survives restart.
- Default folder:
  `https://drive.google.com/drive/folders/1mF5QCPMw6D9D268604xhsR2fuC46P2-J?usp=sharing`
- Shows installed version name and versionCode.
- Check for Updates reads `latest.json` from the configured folder via Google Drive API v3.
- The JSON is fetched directly into memory and is never written to disk.
- APK is never downloaded during a check.
- Compares versionCode; no downgrade is offered.
- New version displays version, build, release notes, and Update Now.
- Update Now downloads the APK from Drive API (not the folder webpage), shows progress, verifies
  SHA-256 with the native file digest, and launches the Android package installer.
- REQUEST_INSTALL_PACKAGES is declared; a settings link opens Android’s per-app unknown-source page.
- Download is app-private cache; no silent installation; Android confirmation is always shown.
- Partial downloads are removed on error. Previous cached update APKs are cleaned before the next
  download.

Architecture:
- `src/domain/updates/updateManifest.ts` — folder URL/manifest validation, version comparison.
- `src/lib/googleDriveUpdates.ts` — public Drive API read/list/media calls.
- `src/lib/apkUpdater.ts` — native version, download, SHA-256, installer intent, permission settings.
- `src/components/AppUpdatesSection.tsx` — Settings UI/status/progress.
- `ModalFormShell` now supports a centered placement. Add/Rename Singer keyboard forms use the
  prior centered layout with backdrop-click close; non-keyboard sheets remain bottom sheets.
- `expo-application` and `expo-intent-launcher`; `expo-file-system` FileProvider is reused.

## New: production release publishing

`npm run release:android` performs:

**release APK build → aapt2 version extraction → SHA-256 → auth → published-version guard →
resumable APK upload → APK verification → latest.json generation → JSON upload last → JSON
read-back verification → single-file check.**

- `release.config.json` is the single publishing destination/config.
- `scripts/release-android.mjs` is the publisher.
- `.env.release.local` is gitignored; `.env.release.example` documents required variables.
- Supports OAuth refresh-token auth (recommended), service-account JSON, or a CI access token.
- APK and JSON replace existing Drive files; duplicates block the release.
- `npm run release:android:dry` builds/measures/generates local files without credentials/upload.
- Release notes via `RELEASE_NOTES` or `--notes`.
- The publishing destination is separate from the app’s user-configurable update folder.

## 3.6.0 revisions

- All popup modals now use the same slide-up/slide-down animation for the backdrop and sheet.
- Settings has an **App Updates** button; the updater UI lives on its own screen.
- Update URL button is now **Copy URL**, copies to the clipboard, saves the source, and shows a
  confirmation toast.
- Shared primary/secondary/danger buttons and confirm actions enforce one-line labels.
- Export data no longer includes the Import data button or import instructions.
- Import data button renamed **Choose import data**.
- About no longer duplicates version/local-data text.
- App display name is **Worship Team** (renamed from Chord Storage V2 in 3.9.3).
- Fixed Music Theory scrolling by correcting the modal backdrop/panel layering.

## 3.6.1 chord-view revisions

- Lineups tab icon is now a single church glyph, with no musical-note badge.
- Previous/Next are pinned to the bottom safe area; the center shows `N of M songs`.
- Auto-scroll cycles **Slow → Medium → Stop** on successive presses. It starts from the
  top of the chart and uses a requestAnimationFrame, time-based target for even motion.
- The auto toggle stays visible in the header while reading.
- Song changes no longer remount the modal; the new song fades in over 220 ms and the
  scroll position resets invisibly.
- Music Theory scrolling remains fixed.
- 70 tests, TypeScript, ESLint, schema and migration checks pass.

## 3.8.25 verified mark, save guards, and pull flow

- Song details now say **Creator verified** without exposing the patch number.
- Edit view warns that saving changes the creator verified mark to amber.
- Creator-verified songs that are locally edited use an amber check, with no extra dot.
- Save is disabled until a field or key assignment changes, and re-disables when the form is
  reverted to its original state. The header back button and Android back are disabled while saving
  or uploading a creator patch.
- Settings order is Appearance, Focused Chord View, Creator & Data, App Updates, Library data,
  Reference.
- Creator Patches no longer checks automatically. One button starts as **Check for Patches**,
  becomes **Update Patch** when pending patches exist, and is followed by progress.
- 81 tests / 18 suites, schema/migration checks, Expo Doctor 20/20.

## 3.8.10–3.8.24 final chord-display polish

- Removed the lineup dot entirely. Creator tags remain lower-right; locally edited songs show an
  amber check instead of the teal check and no secondary dot.
- Bass mode renders the root plus slash thin/muted while the bass note stays highlighted. Brackets
  retain the chord's color, size, and boldness.
- Triple-tap detection moved off the header/navigation and onto the scrolling chart area only.
- Swipe motion remains finger-following with +1/−1 cues; left raises and right lowers.
- 81 tests / 18 suites, schema/migration checks, Expo Doctor 20/20.

## 3.8.8–3.8.9 focused chord preferences and swipe motion

- Removed the lineup membership dot from Library cards. The creator check remains at the lower
  right.
- Added **Focused Chord View** settings: **Bass mode** and **Hide bass notes**, mutually exclusive,
  applying only to the focused lineup chart (and its comparison view).
- Over chords render root/slash grey and bass highlighted in bass mode; hide mode removes the
  slash bass while keeping the root.
- Comparison-mode horizontal swipes now follow the finger, show a `+1`/`−1` semitone cue, spring
  back, and briefly slide/fade the changed chart.
- Swipe direction swapped: swipe **left** raises one semitone, swipe **right** lowers one.
- 81 tests / 18 suites, TypeScript, ESLint, schema/migration checks, Expo Doctor 20/20.

## 3.8.6–3.8.7 creator patches, tags, and schema v5

- Replaced full-library creator uploads with numbered, per-song creator patches.
- Pull now lists every pending song, asks for one confirmation, then applies patches sequentially
  with progress. Matches update; missing songs are added.
- No creator deletions are published. Lineups and app settings stay local.
- Missing singers referenced by a patch are added to the roster with their key assignment.
- Library cards show the teal creator check in the lower-right, after the lineup dot. Local edits
  keep the check and add a tiny amber dot; detail view shows “Creator patch #N · edited locally.”
- Schema v5 removes the unused `is_home`/`home_added_at` columns and index. The migration runs on
  first launch after an app update; existing songs, singers, lineups, and settings are preserved.
- Patch folder: `EXPO_PUBLIC_CREATOR_PATCH_FOLDER_URL`.
- 81 tests / 18 suites, TypeScript, ESLint, schema/migration checks, and Expo Doctor 20/20 pass.

## 3.8.0–3.8.5 comparison mode and branded loading

- Added the non-blocking triple-tap entry to **Transposition Comparison Mode** in the focused chord
  reader, verified entry/exit and horizontal +1/−1 semitone changes.
- Top half is memoized and isolated from bottom transposition; bottom starts at +2 semitones and is
  recomputed from the original chord text for every offset.
- Two synchronized vertical chart panes; bottom-only horizontal swipe; no polling or animation
  loops; no changes to saved song data.
- Added a branded boot screen with **WISDOM Villa Esmeralda** below the logo. Native splash remains
  the logo; the JS branded screen is held for a short, deterministic beat.
- App Updates hides the Drive folder URL; About italicizes the worship-team phrase.
- 79 tests / 17 suites, TypeScript, ESLint, schema/migration checks, and Expo Doctor 20/20 pass.

## 3.7.8–3.7.9 creator mode and data sync

- App Updates no longer exposes the Drive folder URL or Copy URL; the source comes from
  `EXPO_PUBLIC_UPDATE_FOLDER_URL`.
- About italicizes the WISDOM Villa Esmeralda worship team phrase.
- Added **Enable Creator Mode**, keyword gate, and **Pull Latest Data**.
- Creator saves upload a full `data-backup.zip` and revisioned `data-latest.json`; tested revisions
  1 and 2 in the live folder.
- Normal pull verifies `data-latest.json`, downloads the ZIP, checks its SHA-256, merges creator
  data, and tags the pulled revision locally. Verified revision 2 pull and Up-to-Date state.
- Creator OAuth credentials are embedded via `EXPO_PUBLIC_DATA_SYNC_*`; this is intentionally a
  private/niche-app tradeoff. The keyword is a UI gate only.
- 79 tests / 17 suites, TypeScript, ESLint, schema/migration checks, and Expo Doctor 20/20 pass.

## 3.7.7 library dot placement

- Moved the lineup-membership dot from beside the song title to the lower-right corner of the
  library card, opposite the key badge.
- 77 tests / 16 suites, TypeScript, ESLint, schema/migration checks, and Expo Doctor 20/20 pass.

## 3.7.6 lineup dates, dots, and chord layout

- Add Lineup defaults to the first upcoming Sunday without an existing lineup (Dec 12 test selected Dec 20 because Dec 13 was taken).
- Sunday lineup headers show their monthly occurrence, e.g. **2nd Sunday, December 13, 2026**.
- Library cards show a small dot for songs on an upcoming lineup.
- Singers-tab refresh spinner now uses the accent color, matching the other tabs.
- Transpose range is now **−11 to +11**.
- Chord reader BPM/time/key/transpose row is part of the chart scroll instead of a fixed header; Auto remains top-right.
- Full export success now simply says **“All data exported successfully.”**
- 77 tests / 16 suites, TypeScript, ESLint, schema/migration checks, and Expo Doctor 20/20 pass.

## 3.7.5 popup motion, reference metadata, and keyboard fix

- Popup backgrounds now fade independently; panels slide in/out. Implemented with a shared
  `AnimatedPopup` used by key/date/singer/song pickers, confirmations, forms, reset, legacy-key
  dialog, and transpose sheet.
- Reference song now also copies BPM and time signature, along with chord sections and original key.
- Removed the obsolete **Legacy keys to assign** row from Settings.
- Fixed the Add/Edit Song keyboard overlap: Android keyboard height is observed, added as scroll
  bottom padding, and the Outro field automatically scrolls above the keyboard when focused.
  Verified Outro fully visible above the keyboard.
- The 3.7.5 changes are included in 3.7.6.
- 75 tests / 16 suites, TypeScript, ESLint, schema/migration checks, and Expo Doctor 20/20 pass.

## 3.7.4 add-song reference selector

- Add Song starts with **Singer keys collapsed**.
- Added an optional **Reference song** selector directly below BPM/time signature. It is deliberately
  muted/gray when no song is selected.
- Selecting a saved reference copies only that song's chord sections and original key. Title,
  artist, BPM, and time signature are left as entered.
- Verified with a saved song: original key changed to E and Intro populated with
  `E-A-G#m-[A-G#m-B-A]`; a confirmation toast appeared.
- 3.7.4 (27) uploaded to Drive with matching latest.json.
- 75 tests / 16 suites, TypeScript, ESLint, schema/migration checks, and Expo Doctor 20/20 pass.

## 3.7.3 popup fades and chord copying

- All popup modals now fade in/out instead of sliding; full-screen chord reader remains a full-screen screen.
- Read-only song detail still has no chart editing, but each chord section is long-pressable. Long-pressing Verse/Chorus/etc. copies that section to the clipboard and shows a toast such as **“Verse chords copied.”**
- Added an information notice above the chord chart explaining that this view tests singer keys, editing uses the pencil icon at top right, and long-press copies a section.
- Uploaded 3.7.3 (26) to the Drive folder with matching latest.json.
- 75 tests / 16 suites, TypeScript, ESLint, schema/migration checks, and Expo Doctor 20/20 pass.

## 3.7.2 import controls, export singers, and reset

- Legacy CSV import now names the old app and shows the old orange music-note logo inline.
- Export tab is **Selected**; users can select songs, singers, or both. A selected singer brings
  every song with their saved key and their picture. Singer-only exports are allowed.
- Singer cards count keys via an inner join to current library songs.
- Import is now always a merge, never a full-library replacement. Dynamic toggles appear only
  when the file contains matching songs/singers; new items are added; lineups/settings remain.
  Existing lineups with the same date are kept; missing lineups can be added.
- Settings now has **Reset Data** under Import legacy CSV. Two separate typed `CONFIRM` steps are
  required. Reset leaves only the 8 starter singers, with no songs, keys, lineups, pictures,
  import history, or settings.
- Verified reset on device: 0 songs, 8 starter singers, 0 lineups, 0 settings. Test data was then
  restored from a database snapshot.
- 75 tests / 16 suites, TypeScript, ESLint, schema/migration checks, and Expo Doctor 20/20 pass.

## 3.7.1 selective-song import

- Selected-song exports now carry `exportScope: "songs"`; older selected files are recognized by
  their `-N-songs-` filename.
- Importing a selected export merges only the songs in that file: existing matching songs are
  overwritten, missing songs are added, and the selected songs' keys/old-key rows are replaced.
- Other songs, singers, lineups, settings, and update preferences are preserved.
- Singer profiles are reused by ID/name; only missing singers are added and only those new singers'
  pictures are written.
- Full-library exports still replace the whole library after confirmation.
- Verified on device: a selected export changed only song 1, preserved song 2, and kept 1 lineup,
  3 singers, 7 assignments, 215 legacy rows, and all settings.
- 73 tests / 16 suites pass, including new scope tests.

## 3.7.0 package migration and layout

- Application ID changed from `com.moimori.chordstorage` to `com.pusok3.chordstorage`; display name
  remained Chord Storage V2 at that point (later renamed to **Worship Team**).
- This is a new app identity. Existing data was migrated by exporting from the old package and
  importing into the new package; tested with 215 songs, 3 singers, 1 lineup, 7 saved keys,
  214 old keys, and 1 picture.
- Old-package installs cannot auto-update across the package boundary. New-package installs update
  within the new package normally.
- Music Theory is now a full screen route under Settings instead of a modal.
- Removed the redundant **CONFIGURED SOURCE** block from App Updates.
- Moved transpose/key controls into the BPM/time-signature row; Auto remains top-right in the
  header. Previous/Next and the song counter remain pinned to the bottom.
- 70 tests, TypeScript, ESLint, schema/migration checks pass; Expo Doctor 20/20.

## 3.6.2 Music Theory touch fix

- Removed the Pressable wrapper around the modal panel. The backdrop is now a sibling Pressable behind a plain panel, so the Music Theory ScrollView owns vertical drag gestures directly.
- Verified on the emulator: scrolled from C major through F major; backdrop still closes the sheet.
- Package ID and signing were intentionally not changed; see the package-rename discussion below.

## Validation performed

- Production APK built and installed successfully over 3.4.0; existing data preserved (215 songs,
  3 singers, lineup, picture).
- Settings App Updates UI inspected; installed version reads **3.8.25 · build 58**.
- The previous official folder URL in SQLite was automatically migrated to the new official folder.
- The official folder serves the uploaded `com.pusok3.chordstorage` 3.7.2 (25) build. The APK
  and matching latest.json were uploaded and verified in order.
- Add Singer keyboard popup verified in the restored centered layout; tapping the dimmed backdrop
  closes it.
- Saved URL changed to an equivalent Drive URL, app restarted, value remained; official URL
  restored afterward.
- Check with no API key produced the expected configuration error and did not download anything.
- Android unknown-source settings action verified to open the correct per-app screen.
- `npm run release:android:dry` passed with the configured Drive key: extracted **3.8.25 (58)**
  from the actual APK, size 34.91 MB, SHA-256 `c702ac9…`, generated `dist/latest.json` with no
  `apkUrl`. The built `assets/index.android.bundle` contains the configured API key (value not
  logged).
- Production command correctly fails before building when the build-time Drive API key is absent.
- Music Theory accepted vertical scrolling through F major after the modal-layering fix.
- Auto-scroll was observed in Slow mode, then Medium, then Off; the header control stays reachable.
- Sticky navigation showed `1 of 3 songs` and stayed above the system gesture bar.
- Copy URL showed its toast and preserved the configured source.
- App Updates opens from the Settings row; Copy URL and Check for Updates are one-line labels.
- 70 tests, TypeScript, ESLint, schema and migration checks pass.
- Expo Doctor 20/20 (see final checks).

## Not validated / required manual work

- **Google Drive API key:** configured in `.env.release.local` and verified in the production APK
  bundle. A live in-app check successfully lists the public folder and reads `latest.json`.
- **Google OAuth publishing credentials are configured.** The 3.7.2 APK and matching latest.json
  were uploaded to the public folder and verified (APK 36,443,821 bytes, SHA-256 `2bfe3c0…`).
- Real APK download/progress, checksum comparison, and installer intent were not exercised on a
  separate 3.7.1 device. Unit validation covers URL/manifest/version handling; the live 3.7.2
  manifest points to the verified APK.

- Current release signing is the existing Android **debug keystore**. Updates from this project work
  only with the same signing certificate. A stable production keystore is recommended and must
  remain unchanged after distribution. Signing was deliberately not changed.
- Camera capture remains untested on the headless emulator.
- No physical-device testing.

## Setup

See [docs/UPDATES.md](docs/UPDATES.md) for Google Cloud API key, folder sharing, OAuth/service-account
setup, release commands, and the test checklist. The implementation/test matrix is in
[docs/UPDATES_REPORT.md](docs/UPDATES_REPORT.md).

## Screenshots

- [Chord reader layout with inline controls](docs/screenshots/3.7/chord-meta-inline.png)
- [Music Theory page](docs/screenshots/3.7/music-theory-page.png)
- [App Updates without duplicate source](docs/screenshots/3.7/app-updates-no-source.png)
- [Church lineups icon](docs/screenshots/3.6.1/lineups-church-icon.png)
- [Chord reader: pinned nav and auto control](docs/screenshots/3.6.1/chord-sticky-nav.png)
- [Settings App Updates button](docs/screenshots/3.6/settings-app-updates-button.png)
- [App Updates screen](docs/screenshots/3.6/app-updates-screen.png)
- [Copy URL toast](docs/screenshots/3.6/copy-url-toast.png)
- [Music Theory scrolling](docs/screenshots/3.6/music-theory-scroll.png)
- [New folder check: latest.json missing](docs/screenshots/3.5/app-updates-empty-folder.png)
- [Older UI screenshot index](docs/SCREENSHOTS.md)

## Original material

Original Flutter project untouched. Original CSV SHA-256 remains
`907085e51fe459b44a01b2bb16ee2fd4436a870bf091a233a3fb4112aab76549`.
