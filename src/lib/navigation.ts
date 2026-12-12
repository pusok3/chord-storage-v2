import { router } from 'expo-router';

/**
 * Treat hardware/header back as history navigation when possible. If a screen
 * was opened directly (for example from a notification or deep link), return
 * to the lineups start instead of allowing Android to close the app.
 */
export function goBackOrHome() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/');
  }
}
