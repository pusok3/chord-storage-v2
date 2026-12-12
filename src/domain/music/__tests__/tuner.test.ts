import {
  GUITAR_STRINGS,
  detectPitch,
  frequencyToMidi,
  readingFromFrequency,
} from '@/domain/music/tuner';

function tone(frequency: number, sampleRate = 48000, seconds = 0.12, harmonics = false) {
  const length = Math.round(sampleRate * seconds);
  const samples = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    const time = index / sampleRate;
    let value = Math.sin(2 * Math.PI * frequency * time);
    if (harmonics) {
      value += 0.35 * Math.sin(4 * Math.PI * frequency * time);
      value += 0.18 * Math.sin(6 * Math.PI * frequency * time);
    }
    samples[index] = value * 0.28;
  }
  return samples;
}

describe('guitar tuner pitch detection', () => {
  it('detects every standard guitar string within a few cents', () => {
    for (const string of GUITAR_STRINGS) {
      const detected = detectPitch(tone(string.frequency), 48000);
      expect(detected).not.toBeNull();
      expect(Math.abs(frequencyToMidi(detected!) - frequencyToMidi(string.frequency))).toBeLessThan(
        0.06,
      );
    }
  });

  it('detects a harmonic-rich low E', () => {
    const detected = detectPitch(tone(82.4069, 48000, 0.12, true), 48000);
    expect(detected).not.toBeNull();
    expect(detected!).toBeGreaterThan(80);
    expect(detected!).toBeLessThan(85);
  });

  it('returns nothing for silence and low-level noise', () => {
    expect(detectPitch(new Float32Array(4096), 48000)).toBeNull();
    const noise = new Float32Array(4096);
    for (let index = 0; index < noise.length; index += 1) {
      noise[index] = (Math.random() - 0.5) * 0.002;
    }
    expect(detectPitch(noise, 48000)).toBeNull();
  });

  it('maps frequencies to chromatic notes, octaves, and cents', () => {
    const e2 = readingFromFrequency(82.4069);
    expect(e2.noteName).toBe('E');
    expect(e2.octave).toBe(2);
    expect(e2.stringId).toBe('E2');
    expect(Math.abs(e2.cents)).toBeLessThan(0.1);
    expect(e2.inTune).toBe(true);

    const a4 = readingFromFrequency(440);
    expect(a4.noteName).toBe('A');
    expect(a4.octave).toBe(4);
    expect(a4.stringId).toBeNull();
    expect(a4.cents).toBe(0);

    const sharp = readingFromFrequency(445);
    expect(sharp.noteName).toBe('A');
    expect(sharp.cents).toBeGreaterThan(0);
    expect(sharp.cents).toBeLessThan(20);

    const flat = readingFromFrequency(435);
    expect(flat.cents).toBeLessThan(0);
    expect(flat.cents).toBeGreaterThan(-20);
  });

  it('marks a note green only within the in-tune window', () => {
    expect(readingFromFrequency(440).inTune).toBe(true);
    expect(readingFromFrequency(440 * Math.pow(2, 5 / 1200)).inTune).toBe(true);
    expect(readingFromFrequency(440 * Math.pow(2, 8 / 1200)).inTune).toBe(false);
  });
});
