import {
  ParsedChordToken,
  parseChordToken,
} from '@/domain/music/chords';
import {
  noteToPitchClass,
  parseNoteName,
} from '@/domain/music/notes';

const MAJOR_DEGREES = [0, 2, 4, 5, 7, 9, 11];

/**
 * Produces the NUM-style view: any chord whose root is in the major scale
 * becomes a numbered root, including extended/altered qualities. For example,
 * Gsus in G becomes 1sus. Non-diatonic roots stay as sharp chord names.
 */
export function degreeText(text: string, keyInput: string): string {
  const keyPc = noteToPitchClass(keyInput);
  if (keyPc == null) return text;
  const normalized = text.replace(/\r\n?/g, '\n');
  return normalized
    .split(/([-\n])/)
    .map((token, index) => (index % 2 === 1 ? token : formatDegreeToken(token, keyPc)))
    .join('');
}

function formatDegreeToken(rawToken: string, keyPc: number): string {
  const colon = rawToken.lastIndexOf(':');
  if (colon >= 0) {
    const prefix = rawToken.slice(0, colon + 1);
    const suffix = rawToken.slice(colon + 1);
    const leading = /^\s*/.exec(suffix)?.[0] ?? '';
    const body = suffix.slice(leading.length);
    return `${prefix}${leading}${formatDegreeToken(body, keyPc)}`;
  }

  const chord = parseChordToken(rawToken);
  if (!chord) return rawToken;
  const degree = parsedChordDegree(chord, keyPc);
  const numericRoot = degree ? String(degree) : normalizeRoot(chord.root);
  const bass = chord.bass ? `/${bassLabel(chord.bass, keyPc)}${chord.bassQuality}` : '';
  return `${chord.leadingWhitespace}${chord.leadingBrackets}${numericRoot}${chord.quality}${bass}${chord.annotation}${chord.trailingBrackets}${chord.trailingWhitespace}`;
}

function parsedChordDegree(chord: ParsedChordToken, keyPc: number): number | null {
  const rootPc = noteToPitchClass(chord.root);
  if (rootPc == null) return null;
  const index = MAJOR_DEGREES.findIndex(
    (interval) => (keyPc + interval) % 12 === rootPc,
  );
  return index < 0 ? null : index + 1;
}

function bassLabel(input: string, keyPc: number): string {
  const bassPc = noteToPitchClass(input);
  if (bassPc == null) return normalizeRoot(input);
  const index = MAJOR_DEGREES.findIndex(
    (interval) => (keyPc + interval) % 12 === bassPc,
  );
  return index < 0 ? normalizeRoot(input) : String(index + 1);
}

function normalizeRoot(input: string): string {
  return parseNoteName(input)?.canonical ?? input;
}
