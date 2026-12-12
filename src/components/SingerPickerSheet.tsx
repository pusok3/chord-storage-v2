import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SingerAvatar } from '@/components/SingerAvatar';
import { PrimaryButton, SecondaryButton } from '@/components/ui';
import type { Singer } from '@/db/types';
import { useTheme } from '@/theme/ThemeProvider';

export function SingerPickerSheet(props: {
  visible: boolean;
  singers: Singer[];
  existingIds: Set<number>;
  onAdd: (singerIds: number[]) => void;
  onClose: () => void;
}) {
  if (!props.visible) return null;
  return <SingerPickerContent {...props} />;
}

function SingerPickerContent({
  singers,
  existingIds,
  onAdd,
  onClose,
}: {
  visible: boolean;
  singers: Singer[];
  existingIds: Set<number>;
  onAdd: (singerIds: number[]) => void;
  onClose: () => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<Set<number>>(() => new Set());

  const available = useMemo(
    () => singers.filter((singer) => !existingIds.has(singer.id)),
    [existingIds, singers],
  );

  const toggle = (id: number) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose}>
        <Pressable
          onPress={() => undefined}
          style={[
            styles.panel,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderTopLeftRadius: radii.xl,
              borderTopRightRadius: radii.xl,
              paddingTop: spacing.md,
              paddingBottom: Math.max(insets.bottom, spacing.sm),
            },
          ]}>
          <View style={[styles.header, { paddingHorizontal: spacing.lg, gap: spacing.md }]}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.heading, { color: colors.text }]}>Choose singers</Text>
              <Text style={[typography.small, { color: colors.textMuted }]}>
                Their songs, keys, and pictures will be included.
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>

          <FlatList
            data={available}
            keyExtractor={(item) => String(item.id)}
            style={{ flex: 1, marginTop: spacing.sm }}
            contentContainerStyle={{
              paddingHorizontal: spacing.lg,
              paddingBottom: spacing.lg,
              flexGrow: 1,
              gap: spacing.sm,
            }}
            renderItem={({ item }) => {
              const checked = selected.has(item.id);
              return (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  onPress={() => toggle(item.id)}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      backgroundColor: checked
                        ? colors.accentSoft
                        : pressed
                          ? colors.surfaceMuted
                          : colors.surface,
                      borderColor: checked ? colors.secondary : colors.border,
                      borderRadius: radii.md,
                      padding: spacing.md,
                      gap: spacing.md,
                    },
                  ]}>
                  <SingerAvatar singer={item} size={38} selected={checked} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[typography.bodyStrong, { color: colors.text }]}>
                      {item.name}
                    </Text>
                    <Text style={[typography.small, { color: colors.textMuted }]}>
                      {item.archivedAt ? 'Archived singer' : 'Active singer'} · all their songs
                      and keys
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.check,
                      {
                        borderColor: checked ? colors.primary : colors.borderStrong,
                        backgroundColor: checked ? colors.primary : 'transparent',
                        borderRadius: 999,
                      },
                    ]}>
                    {checked ? (
                      <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
                    ) : null}
                  </View>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
                  {singers.length === 0
                    ? 'Add a singer first.'
                    : 'Every singer is already selected.'}
                </Text>
              </View>
            }
          />

          <View
            style={[
              styles.footer,
              {
                borderTopColor: colors.border,
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.md,
                gap: spacing.sm,
              },
            ]}>
            <Text style={[typography.small, { color: colors.textMuted }]}>
              {selected.size} selected
            </Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <SecondaryButton label="Cancel" onPress={onClose} />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label="Add singers"
                  disabled={selected.size === 0}
                  onPress={() => {
                    onAdd([...selected]);
                    onClose();
                  }}
                />
              </View>
            </View>
          </View>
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
  panel: {
    height: '78%',
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    borderTopWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  check: {
    width: 22,
    height: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 40,
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
