import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useCallback } from 'react';
import { useHardwareBack } from '@/hooks/useHardwareBack';

import { SongForm, type SongFormAssignments, type SongFormValues } from '@/components/SongForm';
import { Screen } from '@/components/ui';
import { createSong } from '@/db/songs';
import type { SingerKeyChoice } from '@/db/songs';
import type { SongInput } from '@/db/types';
import { useToast } from '@/components/ToastProvider';
import { useApp } from '@/state/AppProvider';
import { goBackOrHome } from '@/lib/navigation';
import { syncCreatorBackupAfterSave } from '@/lib/creatorDataSync';

export default function AddSongScreen() {
  const { activeSingers } = useApp();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);
  const { showToast } = useToast();

  const save = async (values: SongFormValues, assignments: SingerKeyChoice[]) => {
    const input: SongInput = {
      ...values,
      homeAddedAt: null,
    };
    const id = await createSong(input, assignments);
    try {
      const synced = await syncCreatorBackupAfterSave(
        Constants.expoConfig?.version ?? '3.7.8',
        { id, title: values.title },
      );
      showToast(synced ? `Song created. Creator backup #${synced.revision} uploaded.` : 'Song created.');
    } catch (syncError) {
      showToast(
        `Song created locally, but creator backup failed: ${
          syncError instanceof Error ? syncError.message : String(syncError)
        }`,
        'error',
      );
    }
    router.replace({ pathname: '/song/[id]', params: { id: String(id) } });
  };

  return (
    <Screen edges={['top']}>
      <SongForm
        mode="create"
        singers={activeSingers}
        onCancel={goBack}
        onSave={save}
      />
    </Screen>
  );
}

export type { SongFormAssignments };
