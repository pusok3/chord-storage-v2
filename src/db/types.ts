import type { KeyName } from '@/domain/music/notes';
import type { ConfidenceTier } from '@/domain/music/analysis';

export type Song = {
  id: number;
  title: string;
  artist: string;
  bpm: number | null;
  timeSignature: string | null;
  originalKey: KeyName;
  transposeValue: number;
  intro: string;
  verse: string;
  preChorus: string;
  chorus: string;
  instrumental: string;
  bridge: string;
  outro: string;
  createdAt: string;
  updatedAt: string;
};

export type SongSummary = Pick<
  Song,
  'id' | 'title' | 'artist' | 'originalKey' | 'updatedAt'
> & {
  assignmentKey?: KeyName | null;
  onLineup?: boolean;
  creatorPatchNumber?: number | null;
  creatorLocallyEdited?: boolean;
  hasLyrics?: boolean;
};

export type Singer = {
  id: number;
  name: string;
  archivedAt: string | null;
  photoPath: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SingerKeyRow = {
  singerId: number;
  singerName: string;
  singerPhotoPath: string | null;
  archived: boolean;
  archivedAt: string | null;
  assignedKey: KeyName | null;
};

export type SingerKeyAssignment = {
  id: number;
  songId: number;
  singerId: number;
  assignedKey: KeyName;
  legacyCurrentKeyId: number | null;
  createdAt: string;
  updatedAt: string;
};

export type LegacyImportBatch = {
  id: number;
  fileName: string;
  fileSha256: string;
  importedAt: string;
  sourceRowCount: number;
};

export type LegacyCurrentKeyRecord = {
  id: number;
  batchId: number;
  songId: number;
  sourceRowNumber: number;
  legacyCurrentKey: KeyName;
  legacyOriginalKey: KeyName;
  conversionSourceKey: KeyName;
  sourceKeyCorrected: boolean;
  targetOriginalKey: KeyName;
  confidence: ConfidenceTier;
  reviewState: 'not_required' | 'pending' | 'confirmed';
  createdAt: string;
  updatedAt: string;
};

export type PendingLegacyKey = LegacyCurrentKeyRecord & {
  songTitle: string;
  songArtist: string;
  assignedSingerId: number | null;
  assignedKey: KeyName | null;
};

export type SongChartFields = Pick<
  Song,
  'intro' | 'verse' | 'preChorus' | 'chorus' | 'instrumental' | 'bridge' | 'outro'
>;

export type SongInput = Omit<
  Song,
  'id' | 'createdAt' | 'updatedAt' | 'transposeValue'
>;

export type SingerInput = {
  name: string;
};
