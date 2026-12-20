import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SongCard } from '@/components/SongCard';
import { EmptyState, Screen } from '@/components/ui';
import { listSongSummaries, type SongSort } from '@/db/songs';
import type { SongSummary } from '@/db/types';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useTheme } from '@/theme/ThemeProvider';
import { useApp } from '@/state/AppProvider';

const SORTS: { value: SongSort; label: string }[] = [
  { value: 'lineup', label: 'Lineup' },
  { value: 'recent', label: 'Recent' },
  { value: 'title', label: 'Title' },
  { value: 'artist', label: 'Artist' },
];

export default function LibraryScreen() {
  const { colors, spacing, typography, radii } = useTheme();
  const { appMode } = useApp();
  const singerMode = appMode === 'singer';
  const insets = useSafeAreaInsets();
  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sort, setSort] = useState<SongSort>('recent');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  useHardwareBack(() => {
    router.navigate('/');
    return true;
  });

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedQuery(query), 140);
    return () => clearTimeout(timeout);
  }, [query]);

  const load = useCallback(
    async (refresh = false) => {
      const currentRequest = ++requestId.current;
      if (refresh) setRefreshing(true);
      else setLoading(true);
      try {
        const result = await listSongSummaries({
          query: debouncedQuery,
          sort,
          creatorRole: appMode ?? 'musician',
        });
        if (currentRequest !== requestId.current) return;
        setSongs(result);
        setError(null);
      } catch (loadError) {
        if (currentRequest !== requestId.current) return;
        setError(loadError instanceof Error ? loadError.message : String(loadError));
      } finally {
        if (currentRequest === requestId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [appMode, debouncedQuery, sort],
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const renderItem = useCallback(
    ({ item }: { item: SongSummary }) => (
      <SongCard
        title={item.title}
        artist={item.artist}
        keyValue={item.originalKey}
        keyCaption="Original key"
        creatorPatchNumber={item.creatorPatchNumber}
        creatorLocallyEdited={item.creatorLocallyEdited}
        showKey={!singerMode}
        onPress={() =>
          router.push(
            singerMode
              ? { pathname: '/song/[id]/edit', params: { id: String(item.id) } }
              : { pathname: '/song/[id]', params: { id: String(item.id) } },
          )
        }
      />
    ),
    [singerMode],
  );

  const header = (
    <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.textMuted }]}>YOUR SONGS</Text>
          <Text style={[typography.display, { color: colors.text, marginTop: 2 }]}>
            Library
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add song"
          onPress={() => router.push('/song/new')}
          style={({ pressed }) => [
            styles.addButton,
            {
              backgroundColor: pressed ? colors.primaryPressed : colors.primary,
              borderRadius: radii.md,
            },
          ]}>
          <Ionicons name="add" size={22} color={colors.onPrimary} />
        </Pressable>
      </View>

      <View
        style={[
          styles.searchBox,
          {
            backgroundColor: colors.surface,
            borderColor: searchFocused ? colors.primary : colors.border,
            borderRadius: radii.md,
            paddingHorizontal: spacing.md,
            gap: spacing.sm,
          },
        ]}>
        <Ionicons name="search" size={19} color={colors.textSubtle} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search title or artist"
          placeholderTextColor={colors.textSubtle}
          selectionColor={colors.primary}
          autoCorrect={false}
          returnKeyType="search"
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          style={[typography.body, { color: colors.text, flex: 1, paddingVertical: 12 }]}
        />
        {query ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={8}
            onPress={() => setQuery('')}>
            <Ionicons name="close-circle" size={18} color={colors.textSubtle} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -spacing.lg }}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          gap: spacing.sm,
          alignItems: 'center',
        }}>
        {SORTS.map((option) => {
          const active = sort === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setSort(option.value)}
              style={({ pressed }) => [
                styles.sortPill,
                {
                  backgroundColor: active
                    ? colors.primary
                    : pressed
                      ? colors.surfaceMuted
                      : 'transparent',
                  borderColor: active ? colors.primary : colors.border,
                  borderRadius: 999,
                  paddingHorizontal: spacing.md,
                  paddingVertical: 6,
                },
              ]}>
              <Text
                style={[
                  typography.small,
                  { color: active ? colors.onPrimary : colors.textMuted, fontWeight: '600' },
                ]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
        <Text style={[typography.small, { color: colors.textSubtle, marginLeft: spacing.xs }]}>
          {songs.length} {songs.length === 1 ? 'song' : 'songs'}
        </Text>
      </ScrollView>
    </View>
  );

  return (
    <Screen>
      <FlatList
        data={songs}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        ListHeaderComponent={header}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingBottom: insets.bottom + 110,
          flexGrow: 1,
        }}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.loadingState}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : (
            <EmptyState
              title={
                query
                  ? 'No matching songs'
                  : sort === 'lineup'
                    ? 'No lineup songs yet'
                    : 'No songs yet'
              }
              body={
                query
                  ? 'Try a different title or artist.'
                  : sort === 'lineup'
                    ? 'Songs added to an upcoming dated lineup appear here.'
                    : singerMode
                      ? 'Add the lyrics for your first song.'
                      : 'Add your first song or import your legacy Chord Storage library from Settings.'
              }
              icon="search-outline"
              action={
                !query && sort !== 'lineup' ? (
                  <View style={{ alignItems: 'center', gap: spacing.sm }}>
                    <Pressable
                      onPress={() => router.push('/song/new')}
                      style={[
                        styles.emptyAction,
                        { backgroundColor: colors.primary, borderRadius: radii.md },
                      ]}>
                      <Ionicons name="add" size={18} color={colors.onPrimary} />
                      <Text style={[typography.bodyStrong, { color: colors.onPrimary }]}>
                        Add a song
                      </Text>
                    </Pressable>
                    {singerMode ? null : (
                      <Pressable onPress={() => router.push('/import')}>
                        <Text
                          style={[
                            typography.small,
                            { color: colors.accent, fontWeight: '600' },
                          ]}>
                          Import legacy library
                        </Text>
                      </Pressable>
                    )}
                  </View>
                ) : undefined
              }
            />
          )
        }
        ListFooterComponent={
          error ? (
            <Text style={[typography.small, { color: colors.danger, marginTop: spacing.lg }]}>
              {error}
            </Text>
          ) : undefined
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
    paddingTop: 8,
  },
  addButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sortPill: {
    borderWidth: 1,
  },
  loadingState: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  emptyAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    marginTop: 8,
  },
});
