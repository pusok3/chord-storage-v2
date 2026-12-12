import { useEffect, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

export type SlidingTabOption<T extends string> = {
  value: T;
  label: string;
};

export function SlidingTabs<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: SlidingTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, radii, typography } = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const [progress] = useState(() => new Animated.Value(index));
  const padding = 4;
  const itemWidth = width > padding * 2 ? (width - padding * 2) / options.length : 0;

  useEffect(() => {
    Animated.spring(progress, {
      toValue: index,
      useNativeDriver: true,
      stiffness: 220,
      damping: 24,
      mass: 0.7,
    }).start();
  }, [index, progress]);

  return (
    <View
      accessibilityRole="tablist"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[
        styles.track,
        {
          borderColor: colors.border,
          backgroundColor: colors.surface,
          borderRadius: radii.md,
          padding,
        },
        style,
      ]}>
      {itemWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            {
              width: itemWidth,
              backgroundColor: colors.primary,
              borderRadius: radii.sm,
              transform: [
                {
                  translateX: progress.interpolate({
                    inputRange: options.map((_, optionIndex) => optionIndex),
                    outputRange: options.map(
                      (_, optionIndex) => optionIndex * itemWidth,
                    ),
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}
      {options.map((option, optionIndex) => {
        const selected = optionIndex === index;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) onChange(option.value);
            }}
            style={({ pressed }) => [
              styles.item,
              { opacity: pressed ? 0.82 : 1 },
            ]}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
              style={[
                typography.smallStrong,
                { color: selected ? colors.onPrimary : colors.textMuted },
              ]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderWidth: 1,
    position: 'relative',
  },
  indicator: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    zIndex: 1,
  },
});
