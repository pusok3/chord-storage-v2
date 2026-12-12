import type { ChartSections } from '@/domain/music/analysis';
import { normalizeKey, KeyName } from '@/domain/music/notes';
import { parseCsv, stringifyCsv } from '@/domain/csv/csv';
import { timestampForLegacyExport } from '@/lib/time';

export const LEGACY_COLUMN_COUNT = 22;

export type LegacyRow = {
  rowNumber: number;
  title: string;
  artist: string;
  bpm: number | null;
  timeSignature: string | null;
  sections: ChartSections;
  currentKey: KeyName;
  originalKey: KeyName;
  isHome: boolean;
  createdAt: string;
};

export type LegacyRowError = {
  rowNumber: number;
  message: string;
};

export type LegacyParseResult = {
  rows: LegacyRow[];
  errors: LegacyRowError[];
};

const SECTION_COLUMNS = [
  'intro',
  'verse',
  'preChorus',
  'chorus',
  'instrumental',
  'bridge',
  'outro',
] as const;

function decodeEscapedNewlines(value: string): string {
  return value.replaceAll('\\n', '\n').replace(/\r\n?/g, '\n');
}

function parseLegacyDate(value: string): string | null {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T])(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?$/.exec(
      value.trim(),
    );
  if (!match) return null;
  const [, year, month, day, hour, minute, second, fraction = ''] = match;
  const milliseconds = Number(fraction.padEnd(3, '0').slice(0, 3));
  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
    milliseconds,
  );
  if (
    date.getFullYear() !== Number(year) ||
    date.getMonth() !== Number(month) - 1 ||
    date.getDate() !== Number(day) ||
    date.getHours() !== Number(hour) ||
    date.getMinutes() !== Number(minute) ||
    date.getSeconds() !== Number(second)
  ) {
    return null;
  }
  return date.toISOString();
}

export function parseLegacyCsv(text: string): LegacyParseResult {
  const parsed = parseCsv(text);
  const errors: LegacyRowError[] = parsed.errors.map((message, index) => ({
    rowNumber: index + 1,
    message,
  }));
  const rows: LegacyRow[] = [];

  for (let index = 0; index < parsed.rows.length; index += 1) {
    const cells = parsed.rows[index];
    const rowNumber = index + 1;
    if (cells.every((cell) => cell.trim() === '')) continue;
    if (cells.length !== LEGACY_COLUMN_COUNT) {
      errors.push({
        rowNumber,
        message: `Expected ${LEGACY_COLUMN_COUNT} columns but found ${cells.length}.`,
      });
      continue;
    }

    const title = cells[0];
    if (!title.trim()) {
      errors.push({ rowNumber, message: 'Song title is empty.' });
      continue;
    }

    const currentKey = normalizeKey(cells[18]);
    if (!currentKey) {
      errors.push({
        rowNumber,
        message: `Invalid legacy Current Key "${cells[18]}".`,
      });
      continue;
    }
    const originalKey = normalizeKey(cells[19]);
    if (!originalKey) {
      errors.push({
        rowNumber,
        message: `Invalid legacy Original Key "${cells[19]}".`,
      });
      continue;
    }

    const bpmText = cells[2].trim();
    let bpm: number | null = null;
    if (bpmText) {
      if (!/^\d+$/.test(bpmText)) {
        errors.push({ rowNumber, message: `Invalid BPM "${cells[2]}".` });
        continue;
      }
      bpm = Number(bpmText);
    }

    const booleanText = cells[20].trim().toLowerCase();
    if (!['true', 'false', '1', '0'].includes(booleanText)) {
      errors.push({
        rowNumber,
        message: `Invalid Lineup flag "${cells[20]}".`,
      });
      continue;
    }

    const createdAt = parseLegacyDate(cells[21]);
    if (!createdAt) {
      errors.push({
        rowNumber,
        message: `Invalid creation timestamp "${cells[21]}".`,
      });
      continue;
    }

    const sections = {} as ChartSections;
    SECTION_COLUMNS.forEach((field, sectionIndex) => {
      sections[field] = decodeEscapedNewlines(cells[4 + sectionIndex]);
    });

    rows.push({
      rowNumber,
      title,
      artist: cells[1],
      bpm,
      timeSignature: cells[3].trim() || null,
      sections,
      currentKey,
      originalKey,
      isHome: booleanText === 'true' || booleanText === '1',
      createdAt,
    });
  }

  return { rows, errors };
}

export type LegacyExportSong = {
  title: string;
  artist: string;
  bpm: number | null;
  timeSignature: string;
  sections: ChartSections;
  originalKey: KeyName;
  exportKey: KeyName;
  isHome: boolean;
  createdAt: string;
  numericSections: ChartSections;
};

export function buildLegacyCsv(songs: LegacyExportSong[]): string {
  const rows = songs.map((song) => {
    const sections = SECTION_COLUMNS.map((field) =>
      song.sections[field].replaceAll('\n', '\\n'),
    );
    const numeric = SECTION_COLUMNS.map((field) =>
      song.numericSections[field].replaceAll('\n', '\\n'),
    );
    return [
      song.title,
      song.artist,
      song.bpm ?? '',
      song.timeSignature,
      ...sections,
      ...numeric,
      song.exportKey,
      song.originalKey,
      song.isHome ? 'true' : 'false',
      timestampForLegacyExport(song.createdAt),
    ];
  });
  return stringifyCsv(rows, { eol: '\r\n' });
}

export async function readPickedText(uri: string): Promise<string> {
  // Kept in the legacy module so file handling is isolated from parsing.
  const { File } = await import('expo-file-system');
  return new File(uri).text();
}
