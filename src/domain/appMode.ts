export type AppMode = 'musician' | 'singer';

export const APP_MODE_KEY = 'app_mode';

export function parseAppMode(value: string | null | undefined): AppMode | null {
  return value === 'musician' || value === 'singer' ? value : null;
}

export function appModeLabel(mode: AppMode): string {
  return mode === 'musician' ? 'Musician' : 'Singer';
}
