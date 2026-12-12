# Copy review — 3.3.0

I reviewed the visible instruction copy in Settings, Import, Export/Import data, Singers, song
editing, lineups, and the tuner. The main changes make the app speak about **songs, singers, keys,
and files** instead of database or migration internals.

| Where | Before | After |
| --- | --- | --- |
| Add/rename singer helper | “One profile for all songs. Their saved keys stay separate.” | Add: “This singer will keep their own saved keys for every song.” Rename: “Changing this name won't remove this singer's saved keys.” |
| Singer picture | “Photos are cropped square, resized to 512 px, compressed, and stored privately on this device. Replacing a picture removes the previous file after the database update succeeds.” | “Pictures are cropped square and saved privately on this device. A new picture replaces the old one.” |
| Archive singer | “This removes Moi from active selection and new assignments. All 2 song-key assignments will be preserved.” | “This hides Moi from your active singers. Their saved keys stay the same, and you can restore them later.” |
| Song edit — key explanation | “Chord text is stored in this key. Singer keys are independent.” | “The chords are written in this key. Each singer can use a different key.” |
| Lineup form footer | “Songs and saved singer keys stay permanent. This lineup only stores the date, order…” | “Songs and saved singer keys stay the same. This lineup only keeps the date, order…” |
| Import intro | “imported in a reviewed, transactional migration… Original Keys, Current Keys…” | “You'll review every song before anything is saved. Original keys, current keys, and chord charts are kept.” |
| Import steps | “Parse without writing”, “Commit atomically”, “partial libraries…” | “Check the file”, “Save all at once”, “If one song cannot be saved, nothing is saved.” |
| Import review button | “Confirm source key & conversion” | “Looks right — continue” |
| Import review helper | “recorded Legacy Current Key… preserved separately” | “The old current key is still kept.” |
| Old keys screen | “stored independently… singer-key relationship… migration staging” | “Each old key is kept until you choose a singer…” / “The old key is kept even after you assign it.” |
| Settings data rows | “Export & backup”, “Restore full backup”, “Legacy CSV, ZIP backup…” | “Export data”, “Import data”, “Bring in songs from the old app” |
| Import data warning | “Restoring replaces… backup contents” | “Importing replaces… file contents” |
| Tuner instruction | “play a string close to your phone”, “Pluck one string” | “play a note close to your phone”, “Play one note” |

Technical words that remain are specific to the musician’s task: **Original Key**, **BPM**, **time
signature**, **chord**, and **lineup**. “Legacy keys” remains because it is the name of the
preserved old-key workflow the user asked to keep.

The full user-visible flow no longer calls the data files “backups”; the app uses **Import data**
and **Export data**.
