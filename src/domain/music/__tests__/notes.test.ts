import {
  intervalBetweenKeys,
  normalizeKey,
  parseNoteName,
  SHARP_KEYS,
  toCanonicalNote,
  transposeNote,
} from '@/domain/music/notes';

describe('note normalization', () => {
  it('maps all 12 pitch classes to canonical sharp names', () => {
    expect(SHARP_KEYS).toEqual([
      'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B',
    ]);
    const input = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
    const expected = ['C', 'C#', 'C#', 'D', 'D#', 'D#', 'E', 'F', 'F#', 'F#', 'G', 'G#', 'G#', 'A', 'A#', 'A#', 'B'];
    expect(input.map(toCanonicalNote)).toEqual(expected);
  });

  it('handles enharmonic edge spellings', () => {
    expect(normalizeKey('Cb')).toBe('B');
    expect(normalizeKey('Fb')).toBe('E');
    expect(normalizeKey('B#')).toBe('C');
    expect(normalizeKey('E#')).toBe('F');
    expect(normalizeKey('B♭')).toBe('A#');
    expect(normalizeKey('F♯')).toBe('F#');
  });

  it('parses accidentals by pitch class', () => {
    expect(parseNoteName('Bb')?.pitchClass).toBe(10);
    expect(parseNoteName('A#')?.pitchClass).toBe(10);
    expect(parseNoteName('Cb')?.pitchClass).toBe(11);
    expect(parseNoteName('B#')?.pitchClass).toBe(0);
    expect(parseNoteName('nope')).toBeNull();
  });

  it('transposes every pitch class across all keys', () => {
    for (let from = 0; from < 12; from += 1) {
      for (let to = 0; to < 12; to += 1) {
        const interval = (to - from + 12) % 12;
        for (let root = 0; root < 12; root += 1) {
          const expected = SHARP_KEYS[(root + interval) % 12];
          expect(transposeNote(SHARP_KEYS[root], interval)).toBe(expected);
        }
      }
    }
  });

  it('calculates the shortest upward interval', () => {
    expect(intervalBetweenKeys('C', 'D')).toBe(2);
    expect(intervalBetweenKeys('D', 'C')).toBe(10);
    expect(intervalBetweenKeys('Bb', 'A#')).toBe(0);
    expect(intervalBetweenKeys('A', 'C')).toBe(3);
  });
});
