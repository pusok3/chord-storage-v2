# Dated lineups

Lineups are temporary dated service plans. They never own song content, Original Keys, or singer
key assignments.

## Modes

Every lineup stores an explicit `leadership_mode`; the UI never infers the mode from how many
distinct singers appear.

### Single Leader

- `lineups.song_leader_id` is required.
- Every song uses that singer's permanent key from `song_singer_keys`.
- `lineup_songs.song_leader_id` may retain a previous per-song suggestion, but it is **not active**
  while the lineup is in single mode.
- Changing the single leader immediately changes every effective key, without touching permanent
  data.

### Multiple Leaders

- `lineups.song_leader_id` is stored as NULL.
- Every song uses its own `lineup_songs.song_leader_id`.
- The same singer may lead several songs.
- Different songs may use different singers and therefore different keys.
- A song with no leader is an incomplete draft, not a reason to borrow another singer's key.

## Main-tab presentation

The Lineups tab uses **inset, rounded date cards** rather than edge-to-edge sections. Chords are
viewed in a separate focused reading view.

- One page header: **Lineups** plus the create button. The explanatory copy lives in the empty
  state, not under the page title.
- There is no “Upcoming” label. Each lineup is a rounded surface card with 16 dp side margins and
  24 dp between cards. A closing **“Enjoy worshipping God through music! <3”** message is
  shown after all dates when at least one exists.
- The entire date section can collapse/expand. On first open, the first displayed lineup (next
  upcoming, otherwise nearest past) is open; the others are collapsed.
- A card header shows the date, mode in plain text, leader/avatars, song count, readiness, and a
  chevron. Collapsed cards keep this two-line summary.
- Leadership mode remains explicit in the database but is not printed as a label on the card.
  In single mode the leader appears once in the header; in multiple mode each song row shows the
  assigned singer’s avatar and name.
- Song rows are compact and carry the effective key at the right edge: title, artist, and key.
  Tapping a row opens the focused chord reading view.
- Add song opens the song picker inside Edit lineup; **Edit lineup** owns deletion.
- Back closes the chord reading view, then collapses expanded dates, then reaches the root exit
  prompt.

### Focused chord view

- The picked song replaces the plan list inside the Lineups tab. A **50 pt docked header** shows
  back, song title, and key badge.
- A single compact meta line with a small bright-teal context dot shows date, effective leader, and
  song position. There is
  no duplicate large song heading.
- Chord sections use the earlier shorthand display: chord names separated by ` - `, with brackets
  retained when the source groups a bar. Repeats stay normal-size `(2x)`; there are no bar dividers or
  superscript repeats. Chords use neutral ink/white; section labels use deep/bright teal and the
  context dot stays a small bright-teal accent.
- The chart preserves the source grouping/parentheses and normal-size repeat annotations.
- BPM and time signature sit at the bottom of the chart. Tapping the header key badge or **SET KEY**
  updates the singer's permanent key; archived/missing leaders retain the restore path.
- The header stays docked while a long chart scrolls; the tab bar remains available.
- The reader opens full-screen and hides the app tab bar. The top-right key button always shows the
  saved singer key (or Original Key), never the transposed key.
- The header has a **Transpose** control. Its popup moves the value −12…+12 with arrows and saves it
  before closing. Only the chord display moves; the saved key and singer-key value stay intact.
- **Auto** starts/stops slow downward scrolling when the chart is taller than the viewport.
- **Previous / Next** appears at the end of the song content, not as a fixed bar. It moves within
  the lineup date and resets the reader to the top.
- The information row shows BPM and time signature; date, singer-leader, and song-position text are
  not shown in the reader.
- Opening the key picker highlights the singer’s current key.

## Key resolution

```
effectiveLeaderId =
  mode = single   -> lineups.song_leader_id
  mode = multiple -> lineup_songs.song_leader_id

effectiveKey =
  song_singer_keys[effectiveLeaderId, song_id]
```

If there is no assignment for that singer/song, the plan row and chord view show the Original Key
plus a clear missing-key state and a **Set key** action for active singers. Setting that key writes to the
permanent `song_singer_keys` table. There is no `manual_key` column and no lineup-specific key.

The main screen resolves all lineups and their songs with two SQL queries:

1. all lineups plus their single leaders;
2. all lineup songs joined to songs, effective leaders, and singer keys.

There is no per-plan/per-song key query.

## Readiness

A lineup is **Ready** only when:

- it has at least one song;
- every required song leader exists;
- every effective leader has a saved key for that song.

An incomplete lineup can still be saved and edited later. The date header shows the outstanding count.

## Mode changes

- **Single → Multiple:** existing per-song suggestions are kept. Songs without one are seeded with
  the current single leader as a starting suggestion. The user can then change songs individually.
- **Multiple → Single:** the user chooses one active singer for the lineup. Stored per-song leader
  values remain in the database as history/suggestions but are not effective while single mode is
  active. Switching back to multiple preserves them.
- Neither direction changes a permanent singer key.

This resolves the specification's two goals (seed suggestions and preserve previous choices)
without overwriting stored per-song history.

## Singer lifecycle

- Only active singers can be chosen for new lineup assignments.
- Archived singers are never substituted or removed from existing lineups.
- Their header/row and chord-view meta show an **Archived** indicator; their saved keys remain usable.
- Restoring a singer makes them selectable again and leaves all lineup rows untouched.

## Lifecycle

- Dates are unique (`YYYY-MM-DD`).
- A song can appear only once per lineup.
- `position` preserves ordering.
- Removing a song removes only the lineup association.
- Deleting a lineup cascades its lineup songs. It never deletes songs, keys, singers, pictures, or
  other lineups.
- Song deletion cascades that song's lineup associations (per the foreign-key design), but does not
  delete the lineup itself.

## Derived active singers

There is no manual active-singer control. A non-archived singer is considered active when they are
the effective leader of at least one saved lineup:

- the lineup-level leader for a single-leader lineup;
- any per-song leader for a multiple-leader lineup.

For a singer-key list on a specific song, the ACTIVE badge only appears when a lineup containing
that song selects that singer (as the single leader or that song's song leader). This is why two
global singer profiles can exist while only one is active on a given date.

## Starter singer

When the database has no singer rows—such as a fresh install—the app creates **Ate Pam, Chin,
Jhoanah, Princess, Jun, Jonathan, Nicole, and Godwin** automatically. It never adds these profiles
to a non-empty roster.

## Legacy Home membership

The prior “Home” collection had no dates. Migration therefore **does not invent lineups or dates**.

- Schema v3 creates empty lineup tables and preserves `songs.is_home` / `home_added_at` exactly.
- The previous “Start with previous lineup” UI and footer were removed in 2.2, as requested. The
  old flags still exist in the database and backups but are not presented as dated plans.
- No lineups are created on migration or upgrade.

## Default no-more-previous behavior

The Lineups screen starts with an empty-state Create button. No old Home songs are preloaded.

## Backup

Backups are format version 3 and schema version 3. They include:

- `lineups` (date, explicit mode, single leader, timestamps)
- `lineupSongs` (song, kind of leader reference, position, timestamps)
- all existing songs, singers, pictures, assignments, staging, and settings.

Restore validates unique dates, unique songs per lineup, and all references before writing. Older
version 1 JSON and version 2 ZIP backups restore normally with zero lineups.
