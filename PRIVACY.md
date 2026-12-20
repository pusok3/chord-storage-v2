# Chord Storage V2 Privacy Policy

**Effective date:** December 20, 2026

Chord Storage V2 (Android package `com.pusok3.chordstorage`) is an offline-first chord
library, lyric library, lineup planner, singer manager, and tuner for a worship team. This
policy explains what information the app stores, when information leaves the device, and
how you can remove it.

## Summary

- The app stores your library and preferences locally on your device.
- The developer does not run an account system, analytics, advertising, or crash-reporting
  service for this app.
- Information leaves the device only when you choose to export/share it, when you use the
  opt-in Creator Mode, or as part of Google Drive requests needed for app updates and
  creator patches.
- Creator patches are published to a Google Drive folder that other app users can read.
  Do not put anything in a creator patch that you do not want shared with the team.

## Information stored on your device

The app keeps its data in Android app-private storage. Depending on which features you
use, this includes:

- songs: title, artist, BPM, time signature, original key, chord sections, and lyrics;
- saved singer keys and lineup records (dates, leadership choices, and song order);
- singer profiles: names, saved keys, archive state, and optional profile pictures;
- app settings, the selected mode (Musician or Singer), update settings, creator
  settings, and import history;
- imported files and copies of your exported backups that you choose to keep.

Profile pictures can be chosen from the gallery/camera or may be one of the bundled default
starter-singer pictures. They stay in the app's private storage unless you export them or
share them yourself. Singer pictures are not included in creator patches.

Android may include app data in a device-level system backup according to your own device
and Google account settings. The app does not operate that backup service.

## When information leaves the device

### Export and import

You can export the library, selected songs, or selected singers. An export can include
songs, lyrics, keys, singer names, profile pictures, lineups, and settings. The app creates
the export file on your device and hands it to Android's share sheet; you choose where it
goes. Importing reads a file you select. The app does not automatically upload exports to
the developer.

### Creator Mode and creator patches

Creator Mode is an opt-in feature unlocked with a role-specific creator code. When it is
enabled, saving a song (or, in Singer mode, a lyric update) uploads one numbered creator
patch to a Google Drive folder configured for the app. A patch can include the song's
title, artist, BPM, time signature, key/transpose data, chord sections, lyrics, timestamps,
creator song id, singer names, and singer key assignments. It does not include singer
profile pictures.

The app uses build-time Google OAuth credentials for the creator folder; you do not sign
in to a personal Google account to use it. Normal users do not upload patches.

The creator patch folder is readable by other app users through Google Drive (the app uses
a public API key to read it). Treat a creator patch as shared within the team: anyone who
can access the folder can read its contents. Creator Mode does not make a patch private.

“Pull Latest Song Patches” reads the latest pointer and pending patch files from that same
Google Drive folder. The app applies them to your local library. It does not send your
local library to the creator when you pull.

Creator patches remain in the Google Drive folder until the maintainer removes them.
Creator-mode flags and settings, including whether you last pulled, are local app settings.

### App updates

“App Updates” reads a `latest.json` manifest and, only after you choose Update Now,
downloads the APK from the configured Google Drive update folder. The installed version
and version code are compared locally. The app does not upload your library or personal
details as part of an update check. As with any internet request, Google receives ordinary
connection information such as your IP address and request headers.

### Google services

Creator patches and app updates use Google Drive APIs. Google processes those requests
under its own privacy policy. The app does not use Google Sign-In, advertising
identifiers, analytics, or any other tracking service.

## Permissions and how they are used

- **Camera and photos:** to take or choose an optional singer profile picture.
- **Microphone:** the guitar tuner listens to live pitch while the Tuner screen is in use.
  The audio is used only to calculate a pitch reading; the app does not save or upload
  tuner audio.
- **Internet:** app update checks/downloads and creator patch sync.
- **Install unknown apps:** used only when you start an in-app APK update, so Android's
  package installer can show its normal confirmation screen.
- **File access / Android photo picker:** to read a file you choose to import and to save
  or share an export you create.

The app does not request location or contacts access.

## Sharing

The developer does not sell, rent, or share personal information for advertising. The app
only sends information to Google Drive as described above (creator patches, update
downloads), to the app you pick through Android's share sheet for exports, or to a file
you choose to import. Singer names, keys, and pictures can be present in exports you
share; share them only with people you intend to.

## Retention and deletion

- Local data remains on your device until you edit or delete individual items, use
  **Settings → Backup → Reset Data**, clear the app's storage, or uninstall the app.
  Reset Data requires two `CONFIRM` entries and leaves the eight default starter singers
  with their default pictures.
- Exports and other copies you created are outside the app's control; delete them from
  whichever app or storage location you used.
- Creator patches are stored in the Google Drive creator folder. To request that a
  published creator patch be removed, contact the project maintainer through the
  repository issues page: <https://github.com/pusok3/chord-storage-v2/issues>.
- You can switch off Creator Mode at any time in Settings. Switching modes and Reset Data
  also sign you out of Creator Mode.

## Security

App data is kept in the app's private storage on your device, and network requests to
Google use HTTPS. No method of storage or transmission is perfectly secure. Creator
patches are shared with readers of the creator folder, so do not include sensitive
information in them.

## Changes to this policy

If this policy changes, the effective date above will be updated and the change will be
visible in the project repository. Continued use of the app after a change means you
accept the updated policy.

## Contact

Questions or requests about this policy can be sent through the project repository's
issues page: <https://github.com/pusok3/chord-storage-v2/issues>.
