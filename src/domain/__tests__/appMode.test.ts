import { appModeLabel, parseAppMode } from '@/domain/appMode';

describe('app roles', () => {
  it('recognizes only the two supported roles', () => {
    expect(parseAppMode('musician')).toBe('musician');
    expect(parseAppMode('singer')).toBe('singer');
    expect(parseAppMode(null)).toBeNull();
    expect(parseAppMode('')).toBeNull();
    expect(parseAppMode('admin')).toBeNull();
  });

  it('uses plain role names', () => {
    expect(appModeLabel('musician')).toBe('Musician');
    expect(appModeLabel('singer')).toBe('Singer');
  });
});
