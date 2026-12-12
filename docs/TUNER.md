# Guitar tuner

The Tuner tab is a real-time chromatic guitar tuner. It does not record or upload audio.

## Audio path

- `expo-audio` `useAudioStream` provides mono float32 PCM from the microphone.
- The stream requests 48 kHz. The actual delivered sample rate is read from each buffer.
- Buffers are accumulated into an 8,192-sample rolling window.
- Pitch analysis runs at most every 90 ms on the last 4,096 samples.
- Analysis is decimated to roughly 16 kHz to keep JavaScript cost low.

## Detection

`src/domain/music/tuner.ts` implements a YIN-style pitch detector:

- DC removal and RMS silence gate
- cumulative mean normalized difference function
- first-threshold minimum with local descent
- parabolic lag interpolation
- median smoothing across the last three detections
- supported range: **65–1200 Hz**

Detected frequency is converted to a chromatic note with sharp spelling
(`C, C#, D…`), octave, MIDI number, and cents offset from the nearest note (A4 = 440 Hz).

The note is considered in tune within **±5 cents**. At that point the note circle, card border,
status, and matching string chip turn green. Otherwise the screen shows:

- `Tune up` with an up arrow when the note is flat (negative cents)
- `Tune down` with a down arrow when the note is sharp (positive cents)

The standard six guitar strings are shown: E2 82.41, A2 110.00, D3 146.83, G3 196.00,
B3 246.94, E4 329.63 Hz.

## Microphone lifecycle and privacy

- Permission is requested only when **Start tuner** is pressed.
- Audio is processed in memory and is never written to a file.
- The stream stops when the user presses **Stop tuner**, leaves the Tuner tab, or sends the app
  to the background.
- The Android microphone privacy indicator is visible while listening.

## Validation

- Unit tests synthesize every standard open-string frequency and a harmonic-rich low E; all are
  detected within a few cents.
- Silence and low-level noise return no pitch.
- A React Native integration test feeds a synthesized low E through the real screen, verifies the
  big note, `82.4 Hz`, the `In tune` state, and the green success color. It also verifies sharp
  and flat readings produce `Tune down` and `Tune up`.
- On the emulator, microphone permission, listening, stop/start, tab-away release, and
  background release were validated. The test emulator was launched with audio disabled, so live
  acoustic pitch input still requires physical-device validation.
