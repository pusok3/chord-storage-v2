import { extractChordRoots } from '@/domain/music/chords';
import {
  KeyName,
  keySignaturePitchClasses,
  noteToPitchClass,
  SHARP_KEYS,
} from '@/domain/music/notes';

export type ConfidenceTier = 'normal' | 'advisory' | 'needs_review' | 'no_content';

export type ChartAnalysis = {
  confidence: ConfidenceTier;
  recognizedChordCount: number;
  inKeyCount: number;
  fit: number;
  bestKey: KeyName;
  bestFit: number;
  sourceKey: KeyName;
  allSectionsEmpty: boolean;
};

export type ChartSections = {
  intro: string;
  verse: string;
  preChorus: string;
  chorus: string;
  instrumental: string;
  bridge: string;
  outro: string;
};

export function allChartText(sections: ChartSections): string {
  return [
    sections.intro,
    sections.verse,
    sections.preChorus,
    sections.chorus,
    sections.instrumental,
    sections.bridge,
    sections.outro,
  ].join('\n');
}

export function analyzeChart(
  sections: ChartSections,
  sourceKeyInput: string,
): ChartAnalysis {
  const sourcePc = noteToPitchClass(sourceKeyInput);
  const sourceKey = (SHARP_KEYS[sourcePc ?? 0] ?? 'C') as KeyName;
  const text = allChartText(sections);
  const allSectionsEmpty = text.trim().length === 0;
  const roots = extractChordRoots(text);

  if (allSectionsEmpty) {
    return {
      confidence: 'no_content',
      recognizedChordCount: 0,
      inKeyCount: 0,
      fit: 0,
      bestKey: sourceKey,
      bestFit: 0,
      sourceKey,
      allSectionsEmpty,
    };
  }

  if (roots.length === 0) {
    return {
      confidence: 'needs_review',
      recognizedChordCount: 0,
      inKeyCount: 0,
      fit: 0,
      bestKey: sourceKey,
      bestFit: 0,
      sourceKey,
      allSectionsEmpty,
    };
  }

  let bestKey: KeyName = sourceKey;
  let bestFit = -1;
  let sourceFit = 0;

  for (const candidate of SHARP_KEYS) {
    const scale = keySignaturePitchClasses(candidate);
    if (!scale) continue;
    const inKey = roots.reduce((total, pitch) => total + (scale.has(pitch) ? 1 : 0), 0);
    const fit = inKey / roots.length;
    if (candidate === sourceKey) sourceFit = fit;
    if (fit > bestFit) {
      bestFit = fit;
      bestKey = candidate;
    }
  }

  if (bestFit === sourceFit) {
    bestKey = sourceKey;
  }

  const inKeyCount = Math.round(sourceFit * roots.length);
  let confidence: ConfidenceTier = 'normal';
  if (sourceFit < 0.65) {
    confidence = 'needs_review';
  } else if (bestFit - sourceFit > 0.1) {
    confidence = 'advisory';
  }

  return {
    confidence,
    recognizedChordCount: roots.length,
    inKeyCount,
    fit: sourceFit,
    bestKey,
    bestFit,
    sourceKey,
    allSectionsEmpty,
  };
}

export function confidenceLabel(confidence: ConfidenceTier): string {
  switch (confidence) {
    case 'normal':
      return 'Key fit looks consistent';
    case 'advisory':
      return 'Another key fits better';
    case 'needs_review':
      return 'Review recommended';
    case 'no_content':
      return 'No chord content';
  }
}
