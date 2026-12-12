import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler } from 'react-native';

/**
 * Routes the Android system back action through the same handler as the visible
 * back control. Return `false` from the handler to let the platform perform its
 * default action (used at the app's root screen).
 */
export function useHardwareBack(
  handler: () => boolean | void,
  enabled = true,
) {
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        const handled = handler();
        return handled !== false;
      });
      return () => subscription.remove();
    }, [enabled, handler]),
  );
}
