export type LyricLineBounds = {
  y: number;
  height: number;
};

/**
 * The reading line is fixed on screen while the lyrics scroll behind it.
 * Returns the index of the line currently crossing that line, or -1 when the
 * lyrics have not been measured yet.
 */
export function findActiveLyricLine(
  bounds: LyricLineBounds[],
  scrollOffset: number,
  guideY: number,
): number {
  if (bounds.length === 0) return -1;
  const target = scrollOffset + guideY;
  for (let index = 0; index < bounds.length; index += 1) {
    const line = bounds[index];
    if (line && target >= line.y && target < line.y + line.height) return index;
  }
  if (target < (bounds[0]?.y ?? 0)) return 0;
  return bounds.length - 1;
}

export function lyricLines(lyrics: string): string[] {
  if (!lyrics.trim()) return [];
  return lyrics.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
}

export type LyricSegment = {
  text: string;
  bracketed: boolean;
};

/**
 * Splits one lyric line into plain and [bracketed] chunks so bracketed
 * labels (e.g. [VERSE]) can be drawn in the muted grey used for chords in
 * bass mode without affecting the rest of the line.
 */
export function splitBracketSegments(line: string): LyricSegment[] {
  if (!line) return [];
  const segments: LyricSegment[] = [];
  const pattern = /\[[^\]]*\]/g;
  let cursor = 0;
  let match: RegExpExecArray | null = pattern.exec(line);
  while (match) {
    if (match.index > cursor) {
      segments.push({ text: line.slice(cursor, match.index), bracketed: false });
    }
    segments.push({ text: match[0], bracketed: true });
    cursor = match.index + match[0].length;
    match = pattern.exec(line);
  }
  if (cursor < line.length) {
    segments.push({ text: line.slice(cursor), bracketed: false });
  }
  return segments;
}
