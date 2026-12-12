import fs from 'node:fs';
import path from 'node:path';

import { parseLegacyCsv } from '@/domain/csv/legacy';
import {
  canImportPlans,
  changeSourceKey,
  createMigrationPlan,
  migrationSummary,
  requiresReview,
  setPlanAssignment,
} from '@/domain/migration/plan';
import { normalizeChordText } from '@/domain/music/chords';

const fixturePath = path.join(process.cwd(), 'fixtures', 'legacy-reference.csv');
const parsed = parseLegacyCsv(fs.readFileSync(fixturePath, 'utf8'));

describe('legacy migration planning', () => {
  it('creates a plan for every reference row', () => {
    const plans = parsed.rows.map(createMigrationPlan);
    expect(plans).toHaveLength(215);
    expect(plans.every((plan) => !plan.targetOriginalKey.includes('b'))).toBe(true);
    expect(plans.every((plan) => plan.assignmentSingerId == null)).toBe(true);
    expect(plans.every((plan) => plan.sectionsAfter.intro === normalizeChordText(plan.sectionsAfter.intro))).toBe(true);
  });

  it('flags the known uncertain charts instead of silently converting them', () => {
    const plans = parsed.rows.map(createMigrationPlan);
    const needsReview = plans.filter((plan) => plan.confidence === 'needs_review');
    expect(needsReview.map((plan) => plan.title)).toEqual(
      expect.arrayContaining(['Lord You Are Good', 'Shekinah']),
    );
    expect(requiresReview(needsReview[0])).toBe(true);
    expect(canImportPlans(plans)).toBe(false);
    const confirmed = plans.map((plan) =>
      plan.confidence === 'needs_review' ? { ...plan, reviewConfirmed: true } : plan,
    );
    expect(canImportPlans(confirmed)).toBe(true);
  });

  it('preserves the recorded legacy key when correcting the source key', () => {
    const plans = parsed.rows.map(createMigrationPlan);
    const target = plans.find((plan) => plan.title === 'Lord You Are Good')!;
    const changed = changeSourceKey(target, 'F');
    expect(changed.legacyCurrentKey).toBe('D');
    expect(changed.sourceKey).toBe('F');
    expect(changed.sourceKeyCorrected).toBe(true);
    expect(changed.reviewConfirmed).toBe(false);
    expect(changed.sectionsAfter).not.toEqual(target.sectionsAfter);
  });

  it('normalizes a blank legacy time signature to 4/4', () => {
    const plan = createMigrationPlan({ ...parsed.rows[0], timeSignature: null });
    expect(plan.timeSignature).toBe('4/4');
  });

  it('keeps singer assignment separate from conversion source keys', () => {
    const plan = createMigrationPlan(parsed.rows[0]);
    const assigned = setPlanAssignment(plan, 7, 'A#');
    expect(assigned.legacyCurrentKey).toBe(plan.legacyCurrentKey);
    expect(assigned.assignmentKey).toBe('A#');
    expect(assigned.sourceKey).toBe(plan.sourceKey);
    const cleared = setPlanAssignment(assigned, null);
    expect(cleared.assignmentSingerId).toBeNull();
    expect(cleared.assignmentKey).toBeNull();
  });

  it('summarizes review and pending-key counts', () => {
    const plans = parsed.rows.map(createMigrationPlan);
    const summary = migrationSummary(plans);
    expect(summary.totalSongs).toBe(215);
    expect(summary.pendingLegacyKeys).toBe(215);
    expect(summary.needsReview).toBeGreaterThanOrEqual(2);
    expect(summary.noContent).toBe(6);
  });
});
