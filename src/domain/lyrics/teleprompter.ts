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
