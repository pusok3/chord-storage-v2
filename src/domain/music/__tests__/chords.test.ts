import { SHARP_KEYS } from '@/domain/music/notes';
import {
  extractChordRoots,
  normalizeChordText,
  parseChordToken,
  transposeChordText,
} from '@/domain/music/chords';

describe('chord parsing and sharp normalization', () => {
  it('normalizes every required example without touching quality', () => {
    expect(normalizeChordText('Bb')).toBe('A#');
    expect(normalizeChordText('Bbm7')).toBe('A#m7');
    expect(normalizeChordText('Ebm')).toBe('D#m');
    expect(normalizeChordText('Abmaj7')).toBe('G#maj7');
    expect(normalizeChordText('Eb/G')).toBe('D#/G');
    expect(normalizeChordText('Dbm7')).toBe('C#m7');
    expect(normalizeChordText('Bbmaj7/D')).toBe('A#maj7/D');
    expect(normalizeChordText('Gbm')).toBe('F#m');
  });

  it('preserves extensions, alterations, wrappers, and repeat annotations', () => {
    expect(normalizeChordText('Cmaj7#11')).toBe('Cmaj7#11');
    expect(normalizeChordText('A7b9')).toBe('A7b9');
    expect(normalizeChordText('Dm7b5')).toBe('Dm7b5');
    expect(normalizeChordText('E°7')).toBe('E°7');
    expect(normalizeChordText('Bø7')).toBe('Bø7');
    expect(normalizeChordText('Csus4')).toBe('Csus4');
    expect(normalizeChordText('Cadd9')).toBe('Cadd9');
    expect(normalizeChordText('Bdim7')).toBe('Bdim7');
    expect(normalizeChordText('[F-Bb]-C')).toBe('[F-A#]-C');
    expect(normalizeChordText('D(4x)')).toBe('D(4x)');
    expect(normalizeChordText('A/C#(4x')).toBe('A/C#(4x');
  });

  it('transposes roots and slash basses independently', () => {
    expect(transposeChordText('C', 'C', 'D')).toBe('D');
    expect(transposeChordText('Bbmaj7/D', 'C', 'D')).toBe('Cmaj7/E');
    expect(transposeChordText('A/C#', 'D', 'E')).toBe('B/D#');
    expect(transposeChordText('[F-Bb]-C', 'C', 'D')).toBe('[G-C]-D');
    expect(transposeChordText('D/F#', 'D', 'A')).toBe('A/C#');
  });

  it('does not change titles, lyrics, labels, or arbitrary text', () => {
    const text = 'Bridge: All Hail King Jesus\nNapakabuti mo\nPre-chorus:';
    expect(normalizeChordText(text)).toBe(text);
    expect(transposeChordText(text, 'C', 'D')).toBe(text);
    expect(normalizeChordText('Bridge')).toBe('Bridge');
    expect(normalizeChordText('10,000 Reasons')).toBe('10,000 Reasons');
  });

  it('transposes a chord that follows an annotation label', () => {
    expect(transposeChordText('Transition: E7', 'D', 'E')).toBe('Transition: F#7');
    expect(normalizeChordText('Refrain: Bbmaj7')).toBe('Refrain: A#maj7');
  });

  it('preserves non-diatonic and numeric notation without guessing', () => {
    expect(normalizeChordText('1-4-[Bm-5-G]-4')).toBe('1-4-[Bm-5-G]-4');
    expect(transposeChordText('1-4-[Bm-5-G]-4', 'C', 'D')).toBe('1-4-[C#m-5-A]-4');
  });

  it('extracts roots and bass notes', () => {
    expect(extractChordRoots('C-G/B-Am')).toEqual([0, 7, 11, 9]);
  });

  it('parses slash chords and malformed legacy brackets for recognized cores', () => {
    const parsed = parseChordToken('A/C#(4x');
    expect(parsed?.root).toBe('A');
    expect(parsed?.bass).toBe('C#');
    expect(parsed?.annotation).toBe('(4x');
    expect(parseChordToken('[Bm')?.root).toBe('B');
    expect(parseChordToken('G]')?.root).toBe('G');
  });

  it('always produces canonical sharp output for recognized chords', () => {
    for (let source = 0; source < 12; source += 1) {
      for (let target = 0; target < 12; target += 1) {
        const output = transposeChordText(
          'Bb-Eb-Ab-Db-Gb',
          SHARP_KEYS[source],
          SHARP_KEYS[target],
        );
        expect(output).not.toMatch(/[A-G]b/);
      }
    }
  });
});
