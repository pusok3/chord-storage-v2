import { degreeText } from '@/domain/music/degrees';
import { SHARP_KEYS } from '@/domain/music/notes';
import { transposeChordText } from '@/domain/music/chords';

describe('NUM / degree view', () => {
  it('maps diatonic chord roots to scale degrees while keeping qualities', () => {
    expect(degreeText('D-G-Bm-A', 'D')).toBe('1-4-6m-5');
    expect(degreeText('C-Dm-Em-F-G-Am-Bdim', 'C')).toBe('1-2m-3m-4-5-6m-7dim');
    expect(degreeText('E-A-C#m-B', 'E')).toBe('1-4-6m-5');
    expect(degreeText('Gsus', 'G')).toBe('1sus');
  });

  it('leaves non-diatonic roots as sharp chord names', () => {
    expect(degreeText('D7-G-A/C#-Bb', 'D')).toBe('17-4-5/7-A#');
  });

  it('preserves wrappers, annotations, labels, and separators', () => {
    expect(degreeText('[D-G]-Bm(2x)\nBridge: A', 'D')).toBe(
      '[1-4]-6m(2x)\nBridge: 5',
    );
  });

  it('supports all twelve canonical major keys', () => {
    const scaleIntervals = [0, 2, 4, 5, 7, 9, 11];
    for (let index = 0; index < SHARP_KEYS.length; index += 1) {
      const key = SHARP_KEYS[index];
      const qualities = ['', 'm', 'm', '', '', 'm', 'dim'];
      const scale = scaleIntervals.map(
        (interval, degree) => `${SHARP_KEYS[(index + interval) % 12]}${qualities[degree]}`,
      );
      expect(degreeText(scale.join('-'), key)).toBe('1-2m-3m-4-5-6m-7dim');
    }
  });

  it('converts bracketed chords against a preview key, not the original key', () => {
    const previewChart = transposeChordText('[E-A]-B', 'E', 'F');
    expect(previewChart).toBe('[F-A#]-C');
    expect(degreeText(previewChart, 'F')).toBe('[1-4]-5');
    expect(degreeText(previewChart, 'E')).not.toBe('[1-4]-5');
  });

  it('does not invent numeric notation for arbitrary text', () => {
    expect(degreeText('Napakabuti mo\nPre-chorus:', 'D')).toBe(
      'Napakabuti mo\nPre-chorus:',
    );
  });
});
