import { SHARP_KEYS } from '@/domain/music/notes';

export type GuitarString = {
  id: string;
  label: string;
  octave: number;
  midi: number;
  frequency: number;
};

export const GUITAR_STRINGS: GuitarString[] = [
  { id: 'E2', label: 'E', octave: 2, midi: 40, frequency: 82.4069 },
  { id: 'A2', label: 'A', octave: 2, midi: 45, frequency: 110.0 },
  { id: 'D3', label: 'D', octave: 3, midi: 50, frequency: 146.8324 },
  { id: 'G3', label: 'G', octave: 3, midi: 55, frequency: 195.9977 },
  { id: 'B3', label: 'B', octave: 3, midi: 59, frequency: 246.9417 },
  { id: 'E4', label: 'E', octave: 4, midi: 64, frequency: 329.6276 },
];

export const IN_TUNE_CENTS = 5;
const MIN_FREQUENCY = 65;
const MAX_FREQUENCY = 1200;
const ANALYSIS_RATE = 16000;

export type PitchReading = {
  frequency: number;
  confidence: number;
  midi: number;
  noteName: string;
  octave: number;
  cents: number;
  inTune: boolean;
  stringId: string | null;
};

export type DetectorOptions = {
  minFrequency?: number;
  maxFrequency?: number;
  threshold?: number;
  silenceThreshold?: number;
};

export function frequencyToMidi(frequency: number): number {
  return 69 + 12 * Math.log2(frequency / 440);
}

export function readingFromFrequency(
  frequency: number,
  confidence = 1,
): PitchReading {
  const midiFloat = frequencyToMidi(frequency);
  const midi = Math.round(midiFloat);
  const cents = (midiFloat - midi) * 100;
  const pitchClass = ((midi % 12) + 12) % 12;
  const noteName = SHARP_KEYS[pitchClass];
  const octave = Math.floor(midi / 12) - 1;
  const guitarString = GUITAR_STRINGS.find((string) => string.midi === midi);
  return {
    frequency,
    confidence,
    midi,
    noteName,
    octave,
    cents,
    inTune: Math.abs(cents) <= IN_TUNE_CENTS,
    stringId: guitarString?.id ?? null,
  };
}

function downsample(samples: Float32Array, sampleRate: number) {
  if (sampleRate <= ANALYSIS_RATE * 1.15) {
    return { samples, sampleRate };
  }
  const factor = Math.max(1, Math.round(sampleRate / ANALYSIS_RATE));
  if (factor <= 1) return { samples, sampleRate };
  const length = Math.floor(samples.length / factor);
  const result = new Float32Array(length);
  for (let out = 0; out < length; out += 1) {
    let sum = 0;
    const start = out * factor;
    for (let offset = 0; offset < factor; offset += 1) {
      sum += samples[start + offset];
    }
    result[out] = sum / factor;
  }
  return { samples: result, sampleRate: sampleRate / factor };
}

/**
 * YIN pitch detector tuned for an instrument's low strings. The input can be
 * at the native microphone rate; it is decimated to about 16 kHz first for
 * low-latency JavaScript analysis.
 */
export function detectPitch(
  input: Float32Array,
  inputRate: number,
  options: DetectorOptions = {},
): number | null {
  if (!Number.isFinite(inputRate) || inputRate < 8000 || input.length < 512) {
    return null;
  }
  const minFrequency = options.minFrequency ?? MIN_FREQUENCY;
  const maxFrequency = options.maxFrequency ?? MAX_FREQUENCY;
  const threshold = options.threshold ?? 0.16;
  const silenceThreshold = options.silenceThreshold ?? 0.004;

  const prepared = downsample(input, inputRate);
  const samples = prepared.samples;
  const sampleRate = prepared.sampleRate;
  const length = samples.length;
  if (length < 256) return null;

  let mean = 0;
  for (let index = 0; index < length; index += 1) mean += samples[index];
  mean /= length;

  let energy = 0;
  for (let index = 0; index < length; index += 1) {
    const value = samples[index] - mean;
    energy += value * value;
  }
  const rms = Math.sqrt(energy / length);
  if (rms < silenceThreshold) return null;

  const minLag = Math.max(2, Math.floor(sampleRate / maxFrequency));
  const maxLag = Math.min(
    Math.floor(length / 2),
    Math.ceil(sampleRate / minFrequency),
  );
  if (maxLag <= minLag + 2) return null;

  const difference = new Float32Array(maxLag + 1);
  for (let lag = 1; lag <= maxLag; lag += 1) {
    let sum = 0;
    const limit = length - lag;
    for (let index = 0; index < limit; index += 1) {
      const delta = samples[index] - mean - (samples[index + lag] - mean);
      sum += delta * delta;
    }
    difference[lag] = sum;
  }

  difference[0] = 1;
  let runningSum = 0;
  for (let lag = 1; lag <= maxLag; lag += 1) {
    runningSum += difference[lag];
    difference[lag] = runningSum === 0 ? 1 : (difference[lag] * lag) / runningSum;
  }

  let bestLag = -1;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    if (difference[lag] < threshold) {
      while (lag + 1 <= maxLag && difference[lag + 1] < difference[lag]) {
        lag += 1;
      }
      bestLag = lag;
      break;
    }
  }

  if (bestLag < 0) {
    let lowest = 1;
    for (let lag = minLag + 1; lag <= maxLag; lag += 1) {
      if (difference[lag] < difference[lowest]) lowest = lag;
    }
    if (difference[lowest] > 0.35) return null;
    bestLag = lowest;
  }

  let refinedLag = bestLag;
  if (bestLag > 1 && bestLag < maxLag) {
    const previous = difference[bestLag - 1];
    const current = difference[bestLag];
    const next = difference[bestLag + 1];
    const denominator = 2 * (2 * current - previous - next);
    if (denominator !== 0) {
      const shift = (next - previous) / denominator;
      if (Number.isFinite(shift) && Math.abs(shift) < 1) {
        refinedLag = bestLag + shift;
      }
    }
  }

  const frequency = sampleRate / refinedLag;
  if (!Number.isFinite(frequency) || frequency < minFrequency || frequency > maxFrequency) {
    return null;
  }
  return frequency;
}

export function medianFrequency(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}
