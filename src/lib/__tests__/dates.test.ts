import {
  formatLongDate,
  nextSundayDateString,
  monthGrid,
  parseDateString,
  toDateString,
} from '@/lib/dates';

describe('date-only lineup helpers', () => {
  it('formats local dates without timezone drift', () => {
    expect(formatLongDate('2026-12-13')).toBe('Sunday, December 13, 2026');
    expect(toDateString(parseDateString('2026-01-05'))).toBe('2026-01-05');
    expect(nextSundayDateString(new Date(2026, 11, 13))).toBe('2026-12-20');
    expect(nextSundayDateString(new Date(2026, 11, 14))).toBe('2026-12-20');
    expect(nextSundayDateString(new Date(2026, 11, 19))).toBe('2026-12-20');
  });

  it('builds a calendar grid with leading blanks and leap-year days', () => {
    const december = monthGrid(2026, 11);
    expect(december.slice(0, 2)).toEqual([null, null]);
    expect(december.filter(Boolean)).toHaveLength(31);
    expect(december[2]).toBe('2026-12-01');
    expect(december.filter(Boolean).at(-1)).toBe('2026-12-31');

    const february = monthGrid(2028, 1);
    expect(february.filter(Boolean)).toHaveLength(29);
  });
});
