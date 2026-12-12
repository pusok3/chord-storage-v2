import * as SplashScreen from 'expo-splash-screen';
import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getDatabase } from '@/db/client';
import {
  getThemeMode,
  setThemeMode as persistThemeMode,
} from '@/db/settings';
import {
  listActiveSingers,
  listReferencedSingerPhotoPaths,
} from '@/db/singers';
import type { Singer } from '@/db/types';
import { ThemeMode, lightColors, spacing } from '@/theme/tokens';
import { cleanupOrphanedSingerPhotos } from '@/lib/singerPhotos';
import { ThemeProvider } from '@/theme/ThemeProvider';

type AppContextValue = {
  themeMode: ThemeMode;
  /** Available, non-archived singer profiles. Lineup activity is derived separately. */
  activeSingers: Singer[];
  selectThemeMode: (mode: ThemeMode) => Promise<void>;
  refreshRoster: () => Promise<void>;
  reloadSession: () => Promise<void>;
  rosterVersion: number;
};

const AppContext = createContext<AppContextValue | null>(null);

type BootState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      themeMode: ThemeMode;
      activeSingers: Singer[];
    };

export function AppProvider({ children }: PropsWithChildren) {
  const [boot, setBoot] = useState<BootState>({ status: 'loading' });
  const [rosterVersion, setRosterVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await getDatabase();
        const [themeMode, singers] = await Promise.all([
          getThemeMode(),
          listActiveSingers(),
        ]);
        if (cancelled) return;
        setBoot({
          status: 'ready',
          themeMode,
          activeSingers: singers,
        });
        // File cleanup is best-effort and never blocks first paint.
        listReferencedSingerPhotoPaths()
          .then((paths) => cleanupOrphanedSingerPhotos(paths))
          .catch(() => undefined);
      } catch (error) {
        if (!cancelled) {
          setBoot({
            status: 'error',
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (boot.status !== 'loading') {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [boot.status]);

  const selectThemeMode = useCallback(async (mode: ThemeMode) => {
    setBoot((current) =>
      current.status === 'ready' ? { ...current, themeMode: mode } : current,
    );
    await persistThemeMode(mode);
  }, []);

  const refreshRoster = useCallback(async () => {
    const singers = await listActiveSingers();
    setBoot((current) =>
      current.status === 'ready' ? { ...current, activeSingers: singers } : current,
    );
    setRosterVersion((version) => version + 1);
  }, []);

  const reloadSession = useCallback(async () => {
    const [themeMode, singers] = await Promise.all([
      getThemeMode(),
      listActiveSingers(),
    ]);
    setBoot({
      status: 'ready',
      themeMode,
      activeSingers: singers,
    });
    setRosterVersion((version) => version + 1);
  }, []);

  if (boot.status === 'loading') {
    return null;
  }

  if (boot.status === 'error') {
    return <BootError message={boot.message} />;
  }

  return (
    <ThemeProvider mode={boot.themeMode}>
      <AppContext.Provider
        value={{
          themeMode: boot.themeMode,
          activeSingers: boot.activeSingers,
          selectThemeMode,
          refreshRoster,
          reloadSession,
          rosterVersion,
        }}>
        {children}
      </AppContext.Provider>
    </ThemeProvider>
  );
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider.');
  return context;
}

function BootError({ message }: { message: string }) {
  const colors = lightColors;
  return (
    <View style={[styles.errorRoot, { backgroundColor: colors.background }]}>
      <Text style={[styles.errorTitle, { color: colors.text }]}>Unable to start</Text>
      <Text style={[styles.errorBody, { color: colors.textMuted }]}>{message}</Text>
      <Text style={[styles.errorHint, { color: colors.textSubtle }]}>
        Your existing song data is safe. Restart the app or reinstall the current build.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  errorRoot: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: '700',
  },
  errorBody: {
    fontSize: 16,
    lineHeight: 23,
  },
  errorHint: {
    fontSize: 14,
    lineHeight: 20,
  },
});
