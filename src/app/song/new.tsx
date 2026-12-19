import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useHardwareBack } from '@/hooks/useHardwareBack';

import { SongForm, type SongFormAssignments, type SongFormValues } from '@/components/SongForm';
import { SingerSongNewScreen } from '@/components/SingerScreens';
import { Screen } from '@/components/ui';
import { createSong } from '@/db/songs';
import type { SingerKeyChoice } from '@/db/songs';
import type { SongInput } from '@/db/types';
import { useToast } from '@/components/ToastProvider';
import { useApp } from '@/state/AppProvider';
import { goBackOrHome } from '@/lib/navigation';
import { syncCreatorPatchAfterSave } from '@/lib/creatorPatchSync';

export default function AddSongScreen() {
  const { appMode } = useApp();
  if (appMode === 'singer') return <SingerSongNewScreen />;
  return <MusicianAddSongScreen />;
}

function MusicianAddSongScreen() {
  const { activeSingers } = useApp();
  const goBack = useCallback(() => goBackOrHome(), []);
  const [saving, setSaving] = useState(false);
  useHardwareBack(
    useCallback(() => {
      if (saving) return true;
      goBack();
      return true;
    }, [goBack, saving]),
  );
  const { showToast } = useToast();

  const save = async (values: SongFormValues, assignments: SingerKeyChoice[]) => {
    const input: SongInput = { ...values };
    const id = await createSong(input, assignments);
    try {
      const synced = await syncCreatorPatchAfterSave(
        Constants.expoConfig?.version ?? '3.8.5',
        id,
        { title: null, artist: null },
      );
      showToast(synced ? `Song created. Creator patch #${synced.patch} uploaded.` : 'Song created.');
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
      <SongForm
        mode="create"
        singers={activeSingers}
        onCancel={goBack}
        onSave={save}
        onSavingChange={setSaving}
      />
    </Screen>
  );
}

export type { SongFormAssignments };
