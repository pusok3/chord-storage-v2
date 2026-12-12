import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';

type ToastKind = 'success' | 'error';
type ToastState = { id: number; message: string; kind: ToastKind };

type ToastContextValue = {
  showToast: (message: string, kind?: ToastKind) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: PropsWithChildren) {
  const { colors, spacing, radii, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(1);

  const showToast = useCallback((message: string, kind: ToastKind = 'success') => {
    setToast({ id: nextId.current++, message, kind });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <View
          pointerEvents="none"
          style={[
            styles.host,
            {
              bottom: insets.bottom + spacing.lg,
              paddingHorizontal: spacing.lg,
            },
          ]}>
          <View
            key={toast.id}
            style={[
              styles.toast,
              {
                borderRadius: radii.md,
                backgroundColor:
                  toast.kind === 'success' ? colors.primary : colors.danger,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
              },
            ]}>
            <Text
              style={[
                typography.smallStrong,
                { color: toast.kind === 'success' ? colors.onPrimary : colors.onDanger },
              ]}>
              {toast.message}
            </Text>
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider.');
  return context;
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  toast: {
    maxWidth: 520,
    alignSelf: 'stretch',
  },
});
