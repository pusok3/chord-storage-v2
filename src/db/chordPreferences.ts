import { getSetting, setSetting } from '@/db/settings';

const BASS_MODE_KEY = 'chord_bass_mode';
const HIDE_BASS_NOTES_KEY = 'chord_hide_bass_notes';

export type ChordDisplayPreferences = {
  bassMode: boolean;
  hideBassNotes: boolean;
};

export async function getChordDisplayPreferences(): Promise<ChordDisplayPreferences> {
  const [bassMode, hideBassNotes] = await Promise.all([
    getSetting(BASS_MODE_KEY),
    getSetting(HIDE_BASS_NOTES_KEY),
  ]);
  return {
    bassMode: bassMode === '1',
    hideBassNotes: hideBassNotes === '1',
  };
}

export async function setChordDisplayPreferences(
  preferences: ChordDisplayPreferences,
): Promise<void> {
  await Promise.all([
    setSetting(BASS_MODE_KEY, preferences.bassMode ? '1' : '0'),
    setSetting(HIDE_BASS_NOTES_KEY, preferences.hideBassNotes ? '1' : '0'),
  ]);
}
