import { intervalBetweenKeys, parseNoteName, transposeNote } from '@/domain/music/notes';

const NOTE_SOURCE = '[A-G](?:#|b|♯|♭){0,2}';

// The suffix is intentionally constrained to recognizable chord-quality
// vocabulary. Unknown tokens are preserved rather than guessed at.
const QUALITY_TOKEN =
  '(?:maj|Maj|min|dim|aug|sus|add|no|M|m|°|ø|Δ|\\+|[0-9]{1,2}(?:[#b][0-9]{1,2})?)';
const QUALITY_SOURCE = `(?:${QUALITY_TOKEN})*`;

const CHORD_BODY = new RegExp(
  `^(${NOTE_SOURCE})(${QUALITY_SOURCE})(?:\\/(${NOTE_SOURCE})(${QUALITY_SOURCE}))?(.*)$`,
);

const REPEAT_ANNOTATION = /^(?:\(\s*\d+\s*[xX]\s*\)?|[xX]\s*\d+\s*)$/;

export type ParsedChordToken = {
  leadingWhitespace: string;
  trailingWhitespace: string;
  leadingBrackets: string;
  trailingBrackets: string;
  root: string;
  quality: string;
  bass: string | null;
  bassQuality: string;
  annotation: string;
};

export type ChordTransform = (chord: ParsedChordToken) => ParsedChordToken;

function stripWrappers(value: string) {
  const leadingBrackets = /^\[+/.exec(value)?.[0] ?? '';
  let remaining = value.slice(leadingBrackets.length);
  const trailingBrackets = /[\]]+$/.exec(remaining)?.[0] ?? '';
  if (trailingBrackets) remaining = remaining.slice(0, -trailingBrackets.length);
  return { leadingBrackets, trailingBrackets, remaining };
}

function splitSurroundingWhitespace(value: string) {
  const leadingWhitespace = /^\s*/.exec(value)?.[0] ?? '';
  const bodyAndTrailing = value.slice(leadingWhitespace.length);
  const trailingWhitespace = /\s*$/.exec(bodyAndTrailing)?.[0] ?? '';
  return {
    leadingWhitespace,
    trailingWhitespace,
    body: bodyAndTrailing.slice(0, bodyAndTrailing.length - trailingWhitespace.length),
  };
}

export function parseChordToken(rawToken: string): ParsedChordToken | null {
  const outer = splitSurroundingWhitespace(rawToken);
  const wrappers = stripWrappers(outer.body);
  const match = CHORD_BODY.exec(wrappers.remaining);
  if (!match) return null;

  const [, root, quality, bass, bassQuality, remainder] = match;
  if (!parseNoteName(root)) return null;
  if (bass && !parseNoteName(bass)) return null;

  // Chords may be followed by repeat markers such as (2x), (4x), or a
  // malformed unclosed repeat marker present in the legacy data.
  if (remainder && !REPEAT_ANNOTATION.test(remainder)) return null;

  return {
    leadingWhitespace: outer.leadingWhitespace,
    trailingWhitespace: outer.trailingWhitespace,
    leadingBrackets: wrappers.leadingBrackets,
    trailingBrackets: wrappers.trailingBrackets,
    root,
    quality,
    bass: bass ?? null,
    bassQuality: bassQuality ?? '',
    annotation: remainder,
  };
}

export function formatChordToken(chord: ParsedChordToken): string {
  const root = parseNoteName(chord.root)?.canonical ?? chord.root;
  const bass = chord.bass
    ? `/${parseNoteName(chord.bass)?.canonical ?? chord.bass}${chord.bassQuality}`
    : '';
  return `${chord.leadingWhitespace}${chord.leadingBrackets}${root}${chord.quality}${bass}${chord.annotation}${chord.trailingBrackets}${chord.trailingWhitespace}`;
}

/**
 * Transforms a token's chord core if it is a recognized chord. Non-chord text
 * is returned untouched.
 */
export function transformToken(rawToken: string, transform: ChordTransform): string {
  const parsed = parseChordToken(rawToken);
  if (parsed) return formatChordToken(transform(parsed));

  // Labels such as "Transition: E7" are common in the legacy library. Only
  // the trailing chord-like segment is transformed; the label text is kept.
  const colon = rawToken.lastIndexOf(':');
  if (colon >= 0) {
    const prefix = rawToken.slice(0, colon + 1);
    const suffix = rawToken.slice(colon + 1);
    const suffixLeading = /^\s*/.exec(suffix)?.[0] ?? '';
    const chordPart = suffix.slice(suffixLeading.length);
    const parsedSuffix = parseChordToken(chordPart);
    if (parsedSuffix) {
      const transformed = formatChordToken(transform(parsedSuffix));
      return `${prefix}${suffixLeading}${transformed}`;
    }
  }

  return rawToken;
}

export function mapChordText(text: string, transform: ChordTransform): string {
  const normalized = text.replace(/\r\n?/g, '\n');
  const segments = normalized.split(/([-\n])/);
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) return segment;
      return transformToken(segment, transform);
    })
    .join('');
}

export function normalizeChordText(text: string): string {
  return mapChordText(text, (chord) => ({
    ...chord,
    root: parseNoteName(chord.root)?.canonical ?? chord.root,
    bass: chord.bass ? (parseNoteName(chord.bass)?.canonical ?? chord.bass) : null,
  }));
}

export function transposeChordText(
  text: string,
  fromKey: string,
  toKey: string,
): string {
  const interval = intervalBetweenKeys(fromKey, toKey);
  if (interval == null) return text;

  return mapChordText(text, (chord) => ({
    ...chord,
    root: transposeNote(chord.root, interval) ?? chord.root,
    bass: chord.bass ? (transposeNote(chord.bass, interval) ?? chord.bass) : null,
  }));
}

export function extractChordRoots(text: string): number[] {
  const roots: number[] = [];
  for (const segment of text.replace(/\r\n?/g, '\n').split(/([-\n])/)) {
    if (!segment || segment === '-' || segment === '\n') continue;
    const parsed = parseChordToken(segment);
    if (!parsed) continue;
    const root = parseNoteName(parsed.root);
    if (root) roots.push(root.pitchClass);
    if (parsed.bass) {
      const bass = parseNoteName(parsed.bass);
      if (bass) roots.push(bass.pitchClass);
    }
  }
  return roots;
}

export function stripBracketsForDisplay(token: string): string {
  return token.replace(/[[\]]/g, '').trim();
}
