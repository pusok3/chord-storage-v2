import {
  DEFAULT_TIME_SIGNATURE,
  TIME_SIGNATURES,
  normalizeTimeSignature,
} from '@/domain/song/timeSignature';

describe('time signature defaults', () => {
  it('always defaults empty or missing values to 4/4', () => {
    expect(DEFAULT_TIME_SIGNATURE).toBe('4/4');
    expect(normalizeTimeSignature(null)).toBe('4/4');
    expect(normalizeTimeSignature(undefined)).toBe('4/4');
    expect(normalizeTimeSignature('')).toBe('4/4');
    expect(normalizeTimeSignature('   ')).toBe('4/4');
    expect(normalizeTimeSignature('6/8')).toBe('6/8');
  });

  it('offers no "none" choice', () => {
    expect(TIME_SIGNATURES).toEqual(['4/4', '3/4', '6/8']);
    expect(TIME_SIGNATURES).not.toContain('');
  });
});
