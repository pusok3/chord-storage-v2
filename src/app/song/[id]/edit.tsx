import Constants from 'expo-constants';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { SongForm, type SongFormValues } from '@/components/SongForm';
import { useToast } from '@/components/ToastProvider';
import {
  ConfirmDialog,
  EmptyState,
  Screen,
  SecondaryButton,
} from '@/components/ui';
import { deleteSong, getSong, listSongSingerRows, updateSong } from '@/db/songs';
import type { SongInput, Song } from '@/db/types';
import type { SingerKeyChoice } from '@/db/songs';
import { useApp } from '@/state/AppProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { goBackOrHome } from '@/lib/navigation';
import { syncCreatorBackupAfterSave } from '@/lib/creatorDataSync';

export default function EditSongScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);
  const songId = Number(id);
  const { colors, spacing } = useTheme();
  const { activeSingers } = useApp();
  const { showToast } = useToast();
  const [song, setSong] = useState<Song | null>(null);
  const [assignments, setAssignments] = useState<SingerKeyChoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [loadedSong, rows] = await Promise.all([
        getSong(songId),
        listSongSingerRows(songId),
      ]);
      if (!loadedSong) {
        setError('Song not found.');
        setSong(null);
        return;
      }
      setSong(loadedSong);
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
  }, [songId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const save = async (values: SongFormValues, choices: SingerKeyChoice[]) => {
    const input: SongInput = { ...values, homeAddedAt: song?.homeAddedAt ?? null };
    await updateSong(songId, input, choices);
    try {
      const synced = await syncCreatorBackupAfterSave(
        Constants.expoConfig?.version ?? '3.7.8',
        { id: songId, title: values.title },
      );
      showToast(synced ? `Song updated. Creator backup #${synced.revision} uploaded.` : 'Song updated.');
    } catch (syncError) {
      showToast(
        `Song updated locally, but creator backup failed: ${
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
