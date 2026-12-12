import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import type { PropsWithChildren } from 'react';

export function AnimatedPopup({
  visible,
  onClose,
  children,
  placement = 'bottom',
  backdropColor,
  panelStyle,
  accessibilityLabel = 'Close dialog',
}: PropsWithChildren<{
  visible: boolean;
  onClose: () => void;
  placement?: 'bottom' | 'center';
  backdropColor: string;
  panelStyle?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}>) {
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(false);
  const mountedRef = useRef(false);
  const [progress] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (visible) {
      mountedRef.current = true;
      // The modal must stay mounted during the closing animation, so this
      // render-visible state is synchronized with the animation lifecycle.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMounted(true);
      progress.setValue(1);
      const animation = Animated.timing(progress, {
        toValue: 0,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      requestAnimationFrame(() => animation.start());
      return () => animation.stop();
    }
    if (!mountedRef.current) return;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 200,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) {
        mountedRef.current = false;
        setMounted(false);
      }
    });
    return () => animation.stop();
  }, [progress, visible]);

  if (!mounted) return null;

  const backdropOpacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, height],
  });

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}>
        <View style={[styles.root, placement === 'center' ? styles.center : styles.bottom]}>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: backdropColor, opacity: backdropOpacity },
            ]}
          />
          <Pressable
            accessibilityLabel={accessibilityLabel}
            onPress={onClose}
            style={StyleSheet.absoluteFill}
          />
          <Animated.View
            style={[
              styles.panel,
              panelStyle,
              { transform: [{ translateY }], zIndex: 1 },
            ]}>
            {children}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  bottom: {
    justifyContent: 'flex-end',
  },
  center: {
    justifyContent: 'center',
    padding: 20,
  },
  panel: {
    width: '100%',
  },
});
