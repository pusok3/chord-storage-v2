import {
  findActiveLyricLine,
  lyricLines,
} from '@/domain/lyrics/teleprompter';

describe('lyrics teleprompter helpers', () => {
  const bounds = [
    { y: 100, height: 30 },
    { y: 130, height: 30 },
    { y: 160, height: 30 },
  ];

  it('finds the line crossing the fixed reading line', () => {
    expect(findActiveLyricLine(bounds, 0, 100)).toBe(0);
    expect(findActiveLyricLine(bounds, 20, 100)).toBe(0);
    expect(findActiveLyricLine(bounds, 31, 100)).toBe(1);
    expect(findActiveLyricLine(bounds, 61, 100)).toBe(2);
  });

  it('clamps before the first line and after the last line', () => {
    expect(findActiveLyricLine(bounds, 0, 40)).toBe(0);
    expect(findActiveLyricLine(bounds, 400, 100)).toBe(2);
    expect(findActiveLyricLine([], 0, 100)).toBe(-1);
  });

  it('splits lyric lines without losing blank separator lines', () => {
    expect(lyricLines('Line one\r\n\r\nLine two\n')).toEqual(['Line one', '', 'Line two']);
    expect(lyricLines('Line one\n\nLine two')).toEqual(['Line one', '', 'Line two']);
    expect(lyricLines('  \n \n')).toEqual([]);
    expect(lyricLines('')).toEqual([]);
  });
});
