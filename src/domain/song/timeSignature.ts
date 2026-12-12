export const DEFAULT_TIME_SIGNATURE = '4/4';

/** The only selectable meters. An empty/unknown legacy value falls back to 4/4. */
export const TIME_SIGNATURES = ['4/4', '3/4', '6/8'] as const;

export function normalizeTimeSignature(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : DEFAULT_TIME_SIGNATURE;
}
