import type { Song } from '@/db/types';
import { transposeChordText } from '@/domain/music/chords';
import { degreeText } from '@/domain/music/degrees';
import { normalizeTimeSignature } from '@/domain/song/timeSignature';
import type { KeyName } from '@/domain/music/notes';
import {
  buildLegacyCsv,
  type LegacyExportSong,
} from '@/domain/csv/legacy';

const SECTION_KEYS = [
  'intro',
  'verse',
  'preChorus',
  'chorus',
  'instrumental',
  'bridge',
  'outro',
] as const;

export type LegacyExportResult = {
  csv: string;
  assignedCount: number;
  fallbackCount: number;
  totalSongs: number;
};

export function buildLibraryLegacyExport(
  songs: Song[],
  assignmentMap: Record<number, KeyName>,
): LegacyExportResult {
  let assignedCount = 0;
  let fallbackCount = 0;

  const ordered = [...songs].sort((a, b) => {
    if (a.isHome !== b.isHome) return a.isHome ? -1 : 1;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const exportSongs: LegacyExportSong[] = ordered.map((song) => {
    const assigned = assignmentMap[song.id] ?? null;
    const exportKey = assigned ?? song.originalKey;
    if (assigned) assignedCount += 1;
    else fallbackCount += 1;

    const sections = Object.fromEntries(
      SECTION_KEYS.map((key) => [
        key,
        transposeChordText(song[key], song.originalKey, exportKey),
      ]),
    ) as LegacyExportSong['sections'];
    const numericSections = Object.fromEntries(
      SECTION_KEYS.map((key) => [key, degreeText(sections[key], exportKey)]),
    ) as LegacyExportSong['sections'];

    return {
      title: song.title,
      artist: song.artist,
      bpm: song.bpm,
      timeSignature: normalizeTimeSignature(song.timeSignature),
      sections,
      originalKey: song.originalKey,
      exportKey,
      isHome: song.isHome,
      createdAt: song.createdAt,
      numericSections,
    };
  });

  return {
    csv: buildLegacyCsv(exportSongs),
    assignedCount,
    fallbackCount,
    totalSongs: exportSongs.length,
  };
}
