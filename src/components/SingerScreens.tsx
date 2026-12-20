import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { SingerLyricsForm } from '@/components/SingerLyricsForm';
import { useToast } from '@/components/ToastProvider';
import {
  ConfirmDialog,
  EmptyState,
  IconButton,
  InlineNotice,
  Screen,
  ScreenHeader,
  SecondaryButton,
} from '@/components/ui';
import { getCreatorTag, type CreatorTag } from '@/db/creatorPatches';
import {
  createLyricsSong,
  getSongLyrics,
  updateLyricsSong,
} from '@/db/lyrics';
import { deleteSong, getSong } from '@/db/songs';
import type { Song } from '@/db/types';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { syncCreatorPatchAfterSave } from '@/lib/creatorPatchSync';
import { goBackOrHome } from '@/lib/navigation';
import { useTheme } from '@/theme/ThemeProvider';

export function SingerSongDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const songId = Number(id);
  const { colors, spacing, typography, radii } = useTheme();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);
  const [song, setSong] = useState<Song | null>(null);
  const [lyrics, setLyrics] = useState('');
  const [creatorTag, setCreatorTag] = useState<CreatorTag | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [loadedSong, loadedLyrics, tag] = await Promise.all([
        getSong(songId),
        getSongLyrics(songId),
        getCreatorTag(songId, 'singer'),
      ]);
      if (!loadedSong) {
        setError('Song not found.');
        setSong(null);
        return;
      }
      setSong(loadedSong);
      setLyrics(loadedLyrics);
      setCreatorTag(tag);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoading(false);
    }
  }, [songId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (loading && !song) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </Screen>
    );
  }

  if (!song) {
    return (
      <Screen>
        <ScreenHeader title="Song" onBack={goBack} />
        <View style={{ padding: spacing.lg, flex: 1, justifyContent: 'center' }}>
          <EmptyState title="Song unavailable" body={error ?? 'This song could not be loaded.'} />
          <SecondaryButton label="Go back" onPress={goBack} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader
        title={song.title}
        subtitle={song.artist || 'Unknown artist'}
        onBack={goBack}
        right={
          <IconButton
            name="create-outline"
            accessibilityLabel="Edit lyrics"
            onPress={() =>
              router.push({ pathname: '/song/[id]/edit', params: { id: String(song.id) } })
            }
          />
        }
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.lg,
        }}>
        {creatorTag ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons
              name="checkmark-circle"
              size={15}
              color={creatorTag.locallyEdited ? colors.warning : colors.accent}
            />
            <Text style={[typography.small, { color: colors.textMuted }]}>
              Creator verified
              {creatorTag.locallyEdited ? ' · edited locally' : ''}
            </Text>
          </View>
        ) : null}

        <View style={{ gap: spacing.sm }}>
          <Text
            style={[
              typography.caption,
              { color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 1 },
            ]}>
            Lyrics
          </Text>
          {lyrics.trim() ? (
            <View
              style={[
                styles.lyricsCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radii.md,
                  padding: spacing.lg,
                },
              ]}>
              <Text style={[typography.body, { color: colors.text, lineHeight: 28 }]}>
                {lyrics}
              </Text>
            </View>
          ) : (
            <InlineNotice icon="document-text-outline">
              No lyrics saved for this song yet. Tap the edit icon to add them.
            </InlineNotice>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

export function SingerSongEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const songId = Number(id);
  const { colors, spacing } = useTheme();
  const { showToast } = useToast();
  const goBack = useCallback(() => goBackOrHome(), []);
  const [saving, setSaving] = useState(false);
  useHardwareBack(
    useCallback(() => {
      if (saving) return true;
      goBack();
      return true;
    }, [goBack, saving]),
  );
  const [song, setSong] = useState<Song | null>(null);
  const [lyrics, setLyrics] = useState('');
  const [creatorTag, setCreatorTag] = useState<CreatorTag | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [loadedSong, loadedLyrics, tag] = await Promise.all([
        getSong(songId),
        getSongLyrics(songId),
        getCreatorTag(songId, 'singer'),
      ]);
      if (!loadedSong) {
        setError('Song not found.');
        setSong(null);
        return;
      }
      setSong(loadedSong);
      setLyrics(loadedLyrics);
      setCreatorTag(tag);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoading(false);
    }
  }, [songId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const save = async (values: { title: string; artist: string; lyrics: string }) => {
    await updateLyricsSong(songId, values);
    try {
      const synced = await syncCreatorPatchAfterSave(
        Constants.expoConfig?.version ?? '3.9.0',
        songId,
        { title: song?.title ?? null, artist: song?.artist ?? null },
      );
      showToast(synced ? `Lyrics updated. Creator patch #${synced.patch} uploaded.` : 'Lyrics updated.');
    } catch (syncError) {
      showToast(
        `Lyrics updated locally, but creator patch upload failed: ${
          syncError instanceof Error ? syncError.message : String(syncError)
        }`,
        'error',
      );
    }
    goBack();
  };

  const confirmDelete = async () => {
    try {
      await deleteSong(songId);
      setDeleteOpen(false);
      showToast('Song permanently deleted.');
      router.replace('/library');
    } catch (deleteError) {
      showToast(deleteError instanceof Error ? deleteError.message : String(deleteError), 'error');
    }
  };

  if (loading) {
    return (
      <Screen edges={['top']}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </Screen>
    );
  }

  if (!song) {
    return (
      <Screen edges={['top']}>
        <View style={{ flex: 1, justifyContent: 'center', padding: spacing.lg, gap: spacing.lg }}>
          <EmptyState title="Song unavailable" body={error ?? 'This song could not be loaded.'} />
          <SecondaryButton label="Go back" onPress={goBack} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen edges={['top']}>
      <SingerLyricsForm
        mode="edit"
        initial={{ title: song.title, artist: song.artist, lyrics }}
        creatorVerified={creatorTag != null}
        onSavingChange={setSaving}
        onCancel={goBack}
        onSave={save}
        onRequestDelete={() => setDeleteOpen(true)}
      />
      <ConfirmDialog
        visible={deleteOpen}
        title={`Permanently delete "${song.title}"?`}
        message="This removes the song, its lyrics, and every saved singer key for this song. This cannot be undone."
        confirmLabel="Delete song"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </Screen>
  );
}

export function SingerSongNewScreen() {
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(
    useCallback(() => {
      if (saving) return true;
      goBack();
      return true;
    }, [goBack, saving]),
  );

  const save = async (values: { title: string; artist: string; lyrics: string }) => {
    const id = await createLyricsSong(values);
    try {
      const synced = await syncCreatorPatchAfterSave(
        Constants.expoConfig?.version ?? '3.9.0',
        id,
        { title: null, artist: null },
      );
      showToast(
        synced ? `Song created. Creator patch #${synced.patch} uploaded.` : 'Song created.',
      );
    } catch (syncError) {
      showToast(
        `Song created locally, but creator patch upload failed: ${
          syncError instanceof Error ? syncError.message : String(syncError)
        }`,
        'error',
      );
    }
    router.replace({ pathname: '/song/[id]', params: { id: String(id) } });
  };

  return (
    <Screen edges={['top']}>
      <SingerLyricsForm
        mode="create"
        onSavingChange={setSaving}
        onCancel={goBack}
        onSave={save}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lyricsCard: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});
