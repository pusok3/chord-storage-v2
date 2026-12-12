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

export function ReferenceSongSheet({
  visible,
  songs,
  selectedId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  songs: SongSummary[];
  selectedId: number | null;
  onSelect: (song: SongSummary | null) => void;
  onClose: () => void;
}) {
  if (!visible) return null;
  return (
    <ReferenceSongContent
      songs={songs}
      selectedId={selectedId}
      onSelect={onSelect}
      onClose={onClose}
    />
  );
}

function ReferenceSongContent({
  songs,
  selectedId,
  onSelect,
  onClose,
}: {
  songs: SongSummary[];
  selectedId: number | null;
  onSelect: (song: SongSummary | null) => void;
  onClose: () => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const available = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return songs;
    return songs.filter(
      (song) =>
        song.title.toLowerCase().includes(search) ||
        song.artist.toLowerCase().includes(search),
    );
  }, [query, songs]);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={[
            styles.panel,
            {
              height: '82%',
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
              <Text style={[typography.heading, { color: colors.text }]}>
                Reference song
              </Text>
              <Text style={[typography.small, { color: colors.textMuted }]}>
                Copies the chord sections and original key only.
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
              placeholder="Search saved songs"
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
              gap: spacing.sm,
            }}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: selectedId == null }}
                onPress={() => {
                  onSelect(null);
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.row,
                  {
                    borderColor: selectedId == null ? colors.accent : colors.border,
                    backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    gap: spacing.md,
                  },
                ]}>
                <Ionicons name="remove-circle-outline" size={22} color={colors.textMuted} />
                <View style={{ flex: 1 }}>
                  <Text style={[typography.bodyStrong, { color: colors.text }]}>
                    No reference song
                  </Text>
                  <Text style={[typography.small, { color: colors.textMuted }]}>
                    Start with an empty chart
                  </Text>
                </View>
              </Pressable>
            }
            renderItem={({ item }) => {
              const selected = selectedId === item.id;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    onSelect(item);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      borderColor: selected ? colors.accent : colors.border,
                      backgroundColor: selected
                        ? colors.accentSoft
                        : pressed
                          ? colors.surfaceMuted
                          : colors.surface,
                      borderRadius: radii.md,
                      padding: spacing.md,
                      gap: spacing.md,
                    },
                  ]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text numberOfLines={2} style={[typography.bodyStrong, { color: colors.text }]}>
                      {item.title}
                    </Text>
                    <Text numberOfLines={1} style={[typography.small, { color: colors.textMuted }]}>
                      {item.artist || 'Unknown artist'}
                    </Text>
                  </View>
                  <KeyBadge value={item.originalKey} label="Original" />
                  {selected ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                  ) : null}
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
                  {songs.length === 0
                    ? 'No saved songs yet.'
                    : 'No songs match this search.'}
                </Text>
              </View>
            }
          />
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
    maxWidth: 680,
    alignSelf: 'center',
    borderTopWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  search: {
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
  },
  row: {
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 40,
  },
});
