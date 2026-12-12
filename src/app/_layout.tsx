import {
  DarkTheme as NavigationDarkTheme,
  DefaultTheme as NavigationLightTheme,
  Stack,
  ThemeProvider as NavigationThemeProvider,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components/ToastProvider';
import { AppProvider } from '@/state/AppProvider';
import { useTheme } from '@/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <ToastProvider>
            <ThemedNavigator />
          </ToastProvider>
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function ThemedNavigator() {
  const { colorScheme, colors } = useTheme();
  const base = colorScheme === 'dark' ? NavigationDarkTheme : NavigationLightTheme;
  const navigationTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.danger,
    },
  };

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="song/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="song/[id]/index" />
        <Stack.Screen name="song/[id]/edit" options={{ presentation: 'modal' }} />
        <Stack.Screen name="lineup/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="lineup/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="appearance" />
        <Stack.Screen name="import" />
        <Stack.Screen name="export" />
        <Stack.Screen name="pending-legacy" />
        <Stack.Screen name="restore" options={{ presentation: 'modal' }} />
      </Stack>
    </NavigationThemeProvider>
  );
}
