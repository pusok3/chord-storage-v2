import {
  formatLineupDate,
  formatLongDate,
  nextAvailableSundayDateString,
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

  it('prefixes Sunday lineups with their occurrence in the month', () => {
    expect(formatLineupDate('2026-12-06')).toBe('1st Sunday, December 6, 2026');
    expect(formatLineupDate('2026-12-13')).toBe('2nd Sunday, December 13, 2026');
    expect(formatLineupDate('2026-12-20')).toBe('3rd Sunday, December 20, 2026');
    expect(formatLineupDate('2026-12-27')).toBe('4th Sunday, December 27, 2026');
    expect(formatLineupDate('2026-12-14')).toBe('Monday, December 14, 2026');
  });

  it('skips Sundays that already have lineups', () => {
    const from = new Date(2026, 11, 13);
    expect(nextAvailableSundayDateString([], from)).toBe('2026-12-20');
    expect(nextAvailableSundayDateString(['2026-12-20'], from)).toBe('2026-12-27');
    expect(
      nextAvailableSundayDateString(['2026-12-20', '2026-12-27'], from),
    ).toBe('2027-01-03');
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
