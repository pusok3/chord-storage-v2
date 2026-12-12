import * as NavigationBar from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import {
  createContext,
  PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
} from 'react';
import { useColorScheme } from 'react-native';

import {
  AppColors,
  ColorSchemeName,
  darkColors,
  lightColors,
  radii,
  spacing,
  ThemeMode,
  typography,
} from '@/theme/tokens';

type ThemeContextValue = {
  mode: ThemeMode;
  colorScheme: ColorSchemeName;
  colors: AppColors;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({
  mode,
  children,
}: PropsWithChildren<{ mode: ThemeMode }>) {
  const systemScheme = useColorScheme();
  const colorScheme: ColorSchemeName =
    mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;
  const colors = colorScheme === 'dark' ? darkColors : lightColors;

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      colorScheme,
      colors,
      spacing,
      radii,
      typography,
    }),
    [colorScheme, colors, mode],
  );

  useEffect(() => {
    try {
      NavigationBar.setStyle(colorScheme === 'dark' ? 'dark' : 'light');
    } catch {
      // Navigation bar appearance can be unavailable on some Android versions.
    }
  }, [colorScheme]);

  return (
    <ThemeContext.Provider value={value}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
}
