export const SHARP_KEYS = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

export type KeyName = (typeof SHARP_KEYS)[number];

const NATURAL_PITCH: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

export type ParsedNote = {
  letter: string;
  accidental: string;
  pitchClass: number;
  canonical: KeyName;
};

function normalizeAccidental(accidental: string): string {
  return accidental
    .replaceAll('♯', '#')
    .replaceAll('♭', 'b')
    .replaceAll('𝄪', '##')
    .replaceAll('𝄫', 'bb')
    .replaceAll('x', '##');
}

export function parseNoteName(input: string): ParsedNote | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const normalizedInput = normalizeAccidental(trimmed);
  const match = /^([A-Ga-g])([#b]{0,2})$/.exec(normalizedInput);
  if (!match) return null;

  const letter = match[1].toUpperCase();
  const accidental = match[2];
  let offset = 0;
  for (const char of accidental) {
    offset += char === '#' ? 1 : -1;
  }

  const pitchClass = (((NATURAL_PITCH[letter] + offset) % 12) + 12) % 12;
  return {
    letter,
    accidental,
    pitchClass,
    canonical: SHARP_KEYS[pitchClass],
  };
}

export function noteToPitchClass(input: string): number | null {
  return parseNoteName(input)?.pitchClass ?? null;
}

export function toCanonicalNote(input: string): KeyName | null {
  return parseNoteName(input)?.canonical ?? null;
}

export function normalizeKey(input: string): KeyName | null {
  return toCanonicalNote(input);
}

export function isKeyName(input: string): input is KeyName {
  return (SHARP_KEYS as readonly string[]).includes(input);
}

export function transposeNote(input: string, semitones: number): KeyName | null {
  const parsed = parseNoteName(input);
  if (!parsed) return null;
  const pitch = (((parsed.pitchClass + semitones) % 12) + 12) % 12;
  return SHARP_KEYS[pitch];
}

export function intervalBetweenKeys(fromKey: string, toKey: string): number | null {
  const from = noteToPitchClass(fromKey);
  const to = noteToPitchClass(toKey);
  if (from == null || to == null) return null;
  return (to - from + 12) % 12;
}

export function keySignaturePitchClasses(key: string): Set<number> | null {
  const root = noteToPitchClass(key);
  if (root == null || !isMajorKeyName(key)) return null;
  const majorScale = [0, 2, 4, 5, 7, 9, 11];
  return new Set(majorScale.map((interval) => (root + interval) % 12));
}

export function isMajorKeyName(input: string): input is KeyName {
  return isKeyName(input);
}

export function formatSemitones(interval: number): string {
  if (interval === 0) return 'same key';
  return `+${interval} semitone${interval === 1 ? '' : 's'}`;
}
