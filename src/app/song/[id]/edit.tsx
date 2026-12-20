import Constants from 'expo-constants';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { SongForm, type SongFormValues } from '@/components/SongForm';
import { SingerSongEditScreen } from '@/components/SingerScreens';
import { useToast } from '@/components/ToastProvider';
import {
  ConfirmDialog,
  EmptyState,
  Screen,
  SecondaryButton,
} from '@/components/ui';
import { deleteSong, getSong, listSongSingerRows, updateSong } from '@/db/songs';
import { getCreatorTag, type CreatorTag } from '@/db/creatorPatches';
import type { SongInput, Song } from '@/db/types';
import type { SingerKeyChoice } from '@/db/songs';
import { useApp } from '@/state/AppProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { goBackOrHome } from '@/lib/navigation';
import { syncCreatorPatchAfterSave } from '@/lib/creatorPatchSync';

export default function EditSongScreen() {
  const { appMode } = useApp();
  if (appMode === 'singer') return <SingerSongEditScreen />;
  return <MusicianEditSongScreen />;
}

function MusicianEditSongScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const goBack = useCallback(() => goBackOrHome(), []);
  const [saving, setSaving] = useState(false);
  useHardwareBack(
    useCallback(() => {
      if (saving) return true;
      goBack();
      return true;
    }, [goBack, saving]),
  );
  const songId = Number(id);
  const { colors, spacing } = useTheme();
  const { activeSingers, appMode } = useApp();
  const { showToast } = useToast();
  const [song, setSong] = useState<Song | null>(null);
  const [assignments, setAssignments] = useState<SingerKeyChoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [creatorTag, setCreatorTag] = useState<CreatorTag | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [loadedSong, rows, tag] = await Promise.all([
        getSong(songId),
        listSongSingerRows(songId),
        getCreatorTag(songId, appMode ?? 'musician'),
      ]);
      if (!loadedSong) {
        setError('Song not found.');
        setSong(null);
        return;
      }
      setSong(loadedSong);
      setCreatorTag(tag);
      setAssignments(
        rows.active
          .filter((row) => row.assignedKey != null)
          .map((row) => ({ singerId: row.singerId, key: row.assignedKey })),
      );
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoading(false);
    }
  }, [appMode, songId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const save = async (values: SongFormValues, choices: SingerKeyChoice[]) => {
    const input: SongInput = { ...values };
    await updateSong(songId, input, choices);
    try {
      const synced = await syncCreatorPatchAfterSave(
        Constants.expoConfig?.version ?? '3.8.5',
        songId,
        { title: song?.title ?? null, artist: song?.artist ?? null },
      );
      showToast(synced ? `Song updated. Creator patch #${synced.patch} uploaded.` : 'Song updated.');
    } catch (syncError) {
      showToast(
        `Song updated locally, but creator patch upload failed: ${
          syncError instanceof Error ? syncError.message : String(syncError)
        }`,
        'error',
      );
    }
    goBackOrHome();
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
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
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
      <SongForm
        mode="edit"
        initialSong={song}
        initialAssignments={assignments}
        singers={activeSingers}
        creatorVerified={creatorTag != null}
        onSavingChange={setSaving}
        onCancel={goBack}
        onSave={save}
        onRequestDelete={() => setDeleteOpen(true)}
      />
      <ConfirmDialog
        visible={deleteOpen}
        title={`Permanently delete "${song.title}"?`}
        message="This removes the song, its chord chart, and every saved singer key for this song. This cannot be undone."
        confirmLabel="Delete song"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </Screen>
  );
}
