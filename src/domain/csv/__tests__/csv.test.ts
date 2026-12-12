import fs from 'node:fs';
import path from 'node:path';

import { parseCsv, stringifyCsv } from '@/domain/csv/csv';
import { buildLegacyCsv, parseLegacyCsv } from '@/domain/csv/legacy';
import { degreeText } from '@/domain/music/degrees';

const fixturePath = path.join(process.cwd(), 'fixtures', 'legacy-reference.csv');

describe('RFC-style CSV parser', () => {
  it('parses quoted commas, escaped quotes, CRLF, and quoted newlines', () => {
    const { rows, errors } = parseCsv('\uFEFFa,"b,c",d\r\ne,"f""g","h\ni"\r\n');
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      ['a', 'b,c', 'd'],
      ['e', 'f"g', 'h\ni'],
    ]);
  });

  it('round-trips tricky values', () => {
    const rows = [
      ['title', 'artist', 'with "quote"'],
      ['10,000 Reasons', 'A, B', 'line1\nline2'],
    ];
    const csv = stringifyCsv(rows);
    expect(parseCsv(csv).rows).toEqual(rows);
  });

  it('reports unterminated quotes', () => {
    expect(parseCsv('a,"b').errors.length).toBeGreaterThan(0);
  });
});

describe('legacy CSV', () => {
  const text = fs.readFileSync(fixturePath, 'utf8');

  it('parses all 215 reference rows without errors', () => {
    const parsed = parseLegacyCsv(text);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toHaveLength(215);
    expect(parsed.rows[0].title).toBe('Diyos Ka Sa Amin');
    expect(parsed.rows[0].currentKey).toBe('D');
    expect(parsed.rows[0].originalKey).toBe('E');
    expect(parsed.rows[0].sections.verse).toContain('\n');
    expect(parsed.rows.filter((row) => row.isHome)).toHaveLength(12);
    expect(parsed.rows.find((row) => row.title === '10,000 Reasons')).toBeTruthy();
    expect(
      parsed.rows.find((row) => row.title === 'O Come All Ye Faithful / All Hail King Jesus')
        ?.artist,
    ).toBe('Bethel Music, Garret & Kate');
  });

  it('normalizes every legacy key to canonical sharp notation', () => {
    const parsed = parseLegacyCsv(text);
    expect(
      parsed.rows.every((row) =>
        /^[A-G](#|b)?$/.test(row.currentKey) && !row.currentKey.includes('b'),
      ),
    ).toBe(true);
    expect(
      parsed.rows.every((row) =>
        /^[A-G](#|b)?$/.test(row.originalKey) && !row.originalKey.includes('b'),
      ),
    ).toBe(true);
  });

  it('rejects bad rows with specific errors', () => {
    const row = ['Title', '', '120', '4/4', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'H', 'C', 'true', '2026-12-10 10:00:00.000000'];
    const parsed = parseLegacyCsv(row.join(','));
    expect(parsed.errors[0].message).toContain('Current Key');
    expect(parsed.rows).toHaveLength(0);
  });

  it('builds a legacy CSV with 22 columns and no header', () => {
    const sections = {
      intro: 'D-G',
      verse: 'D-G',
      preChorus: '',
      chorus: '',
      instrumental: '',
      bridge: '',
      outro: '',
    };
    const csv = buildLegacyCsv([
      {
        title: 'Title',
        artist: 'Artist',
        bpm: 120,
        timeSignature: '4/4',
        sections,
        numericSections: {
          ...sections,
          intro: degreeText(sections.intro, 'D'),
          verse: degreeText(sections.verse, 'D'),
        },
        originalKey: 'E',
        exportKey: 'D',
        isHome: true,
        createdAt: '2026-12-10T13:06:02.665Z',
      },
    ]);
    expect(csv.endsWith('\r\n')).toBe(false);
    const rows = parseCsv(csv).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveLength(22);
    expect(rows[0][18]).toBe('D');
    expect(rows[0][19]).toBe('E');
    expect(rows[0][20]).toBe('true');
    expect(rows[0][4]).toBe('D-G');
  });
});
