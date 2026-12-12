import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatMonthYear, monthGrid, parseDateString, todayDateString } from '@/lib/dates';
import { useTheme } from '@/theme/ThemeProvider';

const WEEK_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function DatePickerSheet(props: {
  visible: boolean;
  selected: string | null;
  onSelect: (date: string) => void;
  onClose: () => void;
}) {
  if (!props.visible) return null;
  return <DatePickerContent {...props} />;
}

function DatePickerContent({
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  selected: string | null;
  onSelect: (date: string) => void;
  onClose: () => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const initial = selected ? parseDateString(selected) : new Date();
  const [year, setYear] = useState(initial.getFullYear());
  const [month, setMonth] = useState(initial.getMonth());
  const cells = useMemo(() => monthGrid(year, month), [month, year]);
  const today = todayDateString();

  const changeMonth = (direction: number) => {
    const next = new Date(year, month + direction, 1);
    setYear(next.getFullYear());
    setMonth(next.getMonth());
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        onPress={onClose}>
        <Pressable
          onPress={() => undefined}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderTopLeftRadius: radii.xl,
              borderTopRightRadius: radii.xl,
              padding: spacing.lg,
              paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.sm,
            },
          ]}>
          <View style={styles.header}>
            <Text style={[typography.heading, { color: colors.text, flex: 1 }]}>
              Choose a date
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close date picker"
              hitSlop={8}
              onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.monthRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() => changeMonth(-1)}
              style={({ pressed }) => [
                styles.monthButton,
                { backgroundColor: pressed ? colors.surfaceMuted : colors.surfaceMuted },
              ]}>
              <Ionicons name="chevron-back" size={18} color={colors.text} />
            </Pressable>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>
              {formatMonthYear(year, month)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={() => changeMonth(1)}
              style={({ pressed }) => [
                styles.monthButton,
                { backgroundColor: pressed ? colors.surfaceMuted : colors.surfaceMuted },
              ]}>
              <Ionicons name="chevron-forward" size={18} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEK_LABELS.map((label, index) => (
              <Text
                key={`${label}-${index}`}
                style={[styles.weekLabel, typography.caption, { color: colors.textMuted }]}>
                {label}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((date, index) => {
              if (!date) return <View key={`blank-${index}`} style={styles.cell} />;
              const isSelected = selected === date;
              const isToday = today === date;
              const day = parseDateString(date).getDate();
              return (
                <Pressable
                  key={date}
                  accessibilityRole="button"
                  accessibilityLabel={date}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    onSelect(date);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.cell,
                    {
                      backgroundColor: isSelected
                        ? colors.primary
                        : pressed
                          ? colors.surfaceMuted
                          : 'transparent',
                      borderColor: isToday && !isSelected ? colors.secondary : 'transparent',
                      borderRadius: radii.sm,
                    },
                  ]}>
                  <Text
                    style={[
                      typography.small,
                      {
                        color: isSelected ? colors.onPrimary : colors.text,
                        fontWeight: isSelected || isToday ? '700' : '500',
                      },
                    ]}>
                    {day}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={() => {
              onSelect(today);
              onClose();
            }}
            style={({ pressed }) => [
              styles.todayButton,
              {
                borderColor: colors.border,
                borderRadius: radii.md,
                backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
              },
            ]}>
            <Text style={[typography.smallStrong, { color: colors.accent }]}>Today</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  monthButton: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  weekLabel: {
    width: `${100 / 7}%`,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: `${100 / 7}%`,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  todayButton: {
    alignItems: 'center',
    marginTop: 14,
    paddingVertical: 11,
    borderWidth: 1,
  },
});
