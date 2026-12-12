import fs from 'node:fs';
import path from 'node:path';

import { parseCsv } from '@/domain/csv/csv';
import { buildLibraryLegacyExport } from '@/domain/csv/legacyExport';
import { parseLegacyCsv } from '@/domain/csv/legacy';
import { createMigrationPlan } from '@/domain/migration/plan';
import { SHARP_KEYS } from '@/domain/music/notes';
import type { Song } from '@/db/types';

const fixturePath = path.join(process.cwd(), 'fixtures', 'legacy-reference.csv');

test('legacy export of the full migrated library is 22-column, sharp-only, and section-readable', () => {
  const parsed = parseLegacyCsv(fs.readFileSync(fixturePath, 'utf8'));
  const plans = parsed.rows.map(createMigrationPlan);
  const songs: Song[] = plans.map((plan, index) => ({
    id: index + 1,
    title: plan.title,
    artist: plan.artist,
    bpm: plan.bpm,
    timeSignature: index === 0 ? null : plan.timeSignature,
    originalKey: plan.targetOriginalKey,
    transposeValue: 0,
    intro: plan.sectionsAfter.intro,
    verse: plan.sectionsAfter.verse,
    preChorus: plan.sectionsAfter.preChorus,
    chorus: plan.sectionsAfter.chorus,
    instrumental: plan.sectionsAfter.instrumental,
    bridge: plan.sectionsAfter.bridge,
    outro: plan.sectionsAfter.outro,
    isHome: plan.isHome,
    homeAddedAt: plan.isHome ? plan.createdAt : null,
    createdAt: plan.createdAt,
    updatedAt: plan.createdAt,
  }));

  const assignments = Object.fromEntries(
    songs
      .filter((_, index) => index % 3 === 0)
      .map((song, index) => [song.id, SHARP_KEYS[(index + 4) % 12]]),
  );

  const result = buildLibraryLegacyExport(songs, assignments);
  const rows = parseCsv(result.csv).rows;
  expect(rows).toHaveLength(215);
  expect(rows.every((row) => row.length === 22)).toBe(true);
  expect(result.totalSongs).toBe(215);
  expect(result.fallbackCount).toBeGreaterThan(0);
  expect(result.assignedCount).toBeGreaterThan(0);

  expect(rows[0][3]).toBe('4/4');
  for (const row of rows) {
    expect(row[3].trim()).not.toBe('');
    expect(row[3]).toMatch(/^\d+\/\d+$/);
    expect(row[18]).toMatch(/^[A-G]#?$/);
    expect(row[19]).toMatch(/^[A-G]#?$/);
    expect(row[18]).not.toContain('b');
    expect(row[19]).not.toContain('b');
    expect(row[18]).not.toBe('H');
    // Old viewers gate sections on NUM being nonempty. Every exported
    // nonempty VAL section must therefore have a nonempty NUM section.
    for (let section = 0; section < 7; section += 1) {
      if (row[4 + section].trim()) {
        expect(row[11 + section].trim()).not.toBe('');
      }
    }
    // No flat chord roots in exported musical fields.
    expect(row.slice(4, 18).join('\n')).not.toMatch(/(^|[-/\n])[A-G]b(?![a-z])/);
  }
});
