import type { AppMode } from '@/domain/appMode';

/**
 * Creator-mode validation codes are role-specific. The musician code is the
 * original one and stays unchanged; singer has its own separate code.
 */
export const MUSICIAN_CREATOR_CODE =
  process.env.EXPO_PUBLIC_CREATOR_MODE_KEY?.trim() ?? '';
export const SINGER_CREATOR_CODE =
  process.env.EXPO_PUBLIC_SINGER_CREATOR_MODE_KEY?.trim() ?? '';

export function getCreatorCode(mode: AppMode): string {
  return mode === 'singer' ? SINGER_CREATOR_CODE : MUSICIAN_CREATOR_CODE;
}
