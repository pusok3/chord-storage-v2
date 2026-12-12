import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyBadge } from '@/components/ui';
import type { SongSummary } from '@/db/types';
import { useTheme } from '@/theme/ThemeProvider';

export function SongPickerSheet(props: {
  visible: boolean;
  songs: SongSummary[];
  existingIds: Set<number>;
  title?: string;
  subtitle?: string;
  onAdd: (songIds: number[]) => void;
  onClose: () => void;
}) {
  if (!props.visible) return null;
  return <SongPickerContent {...props} />;
}

function SongPickerContent({
  songs,
  existingIds,
  title = 'Add songs',
  subtitle = 'Pick from your library for this lineup.',
  onAdd,
  onClose,
}: {
  visible: boolean;
  songs: SongSummary[];
  existingIds: Set<number>;
  title?: string;
  subtitle?: string;
  onAdd: (songIds: number[]) => void;
  onClose: () => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());

  const available = useMemo(() => {
    const search = query.trim().toLowerCase();
    return songs.filter((song) => {
      if (existingIds.has(song.id)) return false;
      if (!search) return true;
      return (
        song.title.toLowerCase().includes(search) ||
        song.artist.toLowerCase().includes(search)
      );
    });
  }, [existingIds, query, songs]);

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
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={[
            styles.panel,
            {
              height: '86%',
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
              <Text style={[typography.heading, { color: colors.text }]}>{title}</Text>
              <Text style={[typography.small, { color: colors.textMuted, fontStyle: 'italic' }]}>
                {subtitle}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>

          <View
            style={[
              styles.search,
              {
                marginHorizontal: spacing.lg,
                backgroundColor: colors.surface,
                borderColor: searchFocused ? colors.primary : colors.border,
                borderRadius: radii.md,
                paddingHorizontal: spacing.md,
                gap: spacing.sm,
              },
            ]}>
            <Ionicons name="search" size={18} color={colors.textSubtle} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search title or artist"
              placeholderTextColor={colors.textSubtle}
              selectionColor={colors.primary}
              autoCorrect={false}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              style={[typography.body, { color: colors.text, flex: 1, paddingVertical: 10 }]}
            />
            {query ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.textSubtle} />
              </Pressable>
            ) : null}
          </View>

          <FlatList
            data={available}
            keyExtractor={(item) => String(item.id)}
            style={{ flex: 1, marginTop: spacing.sm }}
            contentContainerStyle={{
              paddingHorizontal: spacing.lg,
              paddingBottom: spacing.lg,
              flexGrow: 1,
            }}
            ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const checked = selected.has(item.id);
              return (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  onPress={() => toggle(item.id)}
                  style={({ pressed }) => [
                    styles.songRow,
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
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[typography.bodyStrong, { color: colors.text }]}>
                      {item.title}
                    </Text>
                    <Text style={[typography.small, { color: colors.textMuted }]}>
                      {item.artist || 'Unknown artist'}
                    </Text>
                  </View>
                  <KeyBadge value={item.originalKey} label="Original" />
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
                  {existingIds.size === songs.length
                    ? 'Every song in your library is already in this lineup.'
                    : 'No songs match this search.'}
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
                gap: spacing.md,
              },
            ]}>
            <Text style={[typography.small, { color: colors.textMuted, flex: 1 }]}>
              {selected.size} selected
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={selected.size === 0}
              onPress={() => {
                onAdd([...selected]);
                onClose();
              }}
              style={[
                styles.addButton,
                {
                  backgroundColor: selected.size ? colors.primary : colors.surfaceStrong,
                  borderRadius: radii.md,
                  paddingHorizontal: spacing.lg,
                },
              ]}>
              <Text
                style={[
                  typography.bodyStrong,
                  { color: selected.size ? colors.onPrimary : colors.textMuted },
                ]}>
                {selected.size ? `Add ${selected.size}` : 'Select songs'}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  panel: {
    width: '100%',
    borderTopWidth: 1,
    borderBottomWidth: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  songRow: {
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  addButton: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
