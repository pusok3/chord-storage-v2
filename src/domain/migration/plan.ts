import type { ChartSections } from '@/domain/music/analysis';
import { analyzeChart, ConfidenceTier } from '@/domain/music/analysis';
import {
  normalizeChordText,
  transposeChordText,
} from '@/domain/music/chords';
import { KeyName } from '@/domain/music/notes';
import type { LegacyRow } from '@/domain/csv/legacy';
import { normalizeTimeSignature } from '@/domain/song/timeSignature';

export type MigrationReviewState = 'not_required' | 'pending' | 'confirmed';

export type MigrationRowPlan = {
  rowNumber: number;
  title: string;
  artist: string;
  bpm: number | null;
  timeSignature: string;
  isHome: boolean;
  createdAt: string;
  legacyCurrentKey: KeyName;
  legacyOriginalKey: KeyName;
  sourceKey: KeyName;
  sourceKeyCorrected: boolean;
  targetOriginalKey: KeyName;
  sectionsBefore: ChartSections;
  sectionsAfter: ChartSections;
  confidence: ConfidenceTier;
  recognizedChordCount: number;
  inKeyCount: number;
  fit: number;
  bestKey: KeyName;
  bestFit: number;
  reviewConfirmed: boolean;
  assignmentSingerId: number | null;
  assignmentKey: KeyName | null;
};

export type MigrationSummary = {
  totalSongs: number;
  needsReview: number;
  advisory: number;
  noContent: number;
  confirmed: number;
  sourceCorrected: number;
  assignments: number;
  pendingLegacyKeys: number;
};

function normalizeSections(sections: ChartSections): ChartSections {
  return {
    intro: normalizeChordText(sections.intro),
    verse: normalizeChordText(sections.verse),
    preChorus: normalizeChordText(sections.preChorus),
    chorus: normalizeChordText(sections.chorus),
    instrumental: normalizeChordText(sections.instrumental),
    bridge: normalizeChordText(sections.bridge),
    outro: normalizeChordText(sections.outro),
  };
}

function convertSections(
  sections: ChartSections,
  sourceKey: KeyName,
  targetKey: KeyName,
): ChartSections {
  return {
    intro: transposeChordText(sections.intro, sourceKey, targetKey),
    verse: transposeChordText(sections.verse, sourceKey, targetKey),
    preChorus: transposeChordText(sections.preChorus, sourceKey, targetKey),
    chorus: transposeChordText(sections.chorus, sourceKey, targetKey),
    instrumental: transposeChordText(sections.instrumental, sourceKey, targetKey),
    bridge: transposeChordText(sections.bridge, sourceKey, targetKey),
    outro: transposeChordText(sections.outro, sourceKey, targetKey),
  };
}

function applyAnalysis(
  plan: Omit<
    MigrationRowPlan,
    | 'confidence'
    | 'recognizedChordCount'
    | 'inKeyCount'
    | 'fit'
    | 'bestKey'
    | 'bestFit'
  >,
): MigrationRowPlan {
  const analysis = analyzeChart(plan.sectionsBefore, plan.sourceKey);
  return {
    ...plan,
    confidence: analysis.confidence,
    recognizedChordCount: analysis.recognizedChordCount,
    inKeyCount: analysis.inKeyCount,
    fit: analysis.fit,
    bestKey: analysis.bestKey,
    bestFit: analysis.bestFit,
  };
}

export function createMigrationPlan(row: LegacyRow): MigrationRowPlan {
  const sectionsBefore = normalizeSections(row.sections);
  const sectionsAfter = convertSections(
    sectionsBefore,
    row.currentKey,
    row.originalKey,
  );
  return applyAnalysis({
    rowNumber: row.rowNumber,
    title: row.title,
    artist: row.artist,
    bpm: row.bpm,
    timeSignature: normalizeTimeSignature(row.timeSignature),
    isHome: row.isHome,
    createdAt: row.createdAt,
    legacyCurrentKey: row.currentKey,
    legacyOriginalKey: row.originalKey,
    sourceKey: row.currentKey,
    sourceKeyCorrected: false,
    targetOriginalKey: row.originalKey,
    sectionsBefore,
    sectionsAfter,
    reviewConfirmed: false,
    assignmentSingerId: null,
    assignmentKey: null,
  });
}

export function changeSourceKey(
  plan: MigrationRowPlan,
  sourceKey: KeyName,
): MigrationRowPlan {
  const sectionsAfter = convertSections(
    plan.sectionsBefore,
    sourceKey,
    plan.targetOriginalKey,
  );
  return applyAnalysis({
    ...plan,
    sourceKey,
    sourceKeyCorrected: sourceKey !== plan.legacyCurrentKey,
    sectionsAfter,
    // A changed interpretation must be confirmed again if it remains uncertain.
    reviewConfirmed: false,
  });
}

export function setPlanAssignment(
  plan: MigrationRowPlan,
  singerId: number | null,
  assignmentKey?: KeyName | null,
): MigrationRowPlan {
  return {
    ...plan,
    assignmentSingerId: singerId,
    assignmentKey:
      singerId == null
        ? null
        : (assignmentKey ?? plan.assignmentKey ?? plan.legacyCurrentKey),
  };
}

export function reviewStateOf(plan: MigrationRowPlan): MigrationReviewState {
  if (plan.confidence !== 'needs_review') return 'not_required';
  return plan.reviewConfirmed ? 'confirmed' : 'pending';
}

export function requiresReview(plan: MigrationRowPlan): boolean {
  return plan.confidence === 'needs_review' && !plan.reviewConfirmed;
}

export function migrationSummary(plans: MigrationRowPlan[]): MigrationSummary {
  return {
    totalSongs: plans.length,
    needsReview: plans.filter((plan) => plan.confidence === 'needs_review').length,
    advisory: plans.filter((plan) => plan.confidence === 'advisory').length,
    noContent: plans.filter((plan) => plan.confidence === 'no_content').length,
    confirmed: plans.filter(
      (plan) => plan.confidence === 'needs_review' && plan.reviewConfirmed,
    ).length,
    sourceCorrected: plans.filter((plan) => plan.sourceKeyCorrected).length,
    assignments: plans.filter(
      (plan) => plan.assignmentSingerId != null && plan.assignmentKey != null,
    ).length,
    pendingLegacyKeys: plans.filter((plan) => plan.assignmentSingerId == null).length,
  };
}

export function canImportPlans(plans: MigrationRowPlan[]): boolean {
  return (
    plans.length > 0 &&
    plans.every(
      (plan) =>
        !requiresReview(plan) &&
        (plan.assignmentSingerId == null || plan.assignmentKey != null),
    )
  );
}

export function isAssignmentValid(plan: MigrationRowPlan): boolean {
  return (
    plan.assignmentSingerId == null ||
    (plan.assignmentKey != null && plan.assignmentKey.length > 0)
  );
}
