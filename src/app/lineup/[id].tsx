import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { LineupForm } from '@/components/LineupForm';
import { useToast } from '@/components/ToastProvider';
import { ConfirmDialog, EmptyState, Screen, SecondaryButton } from '@/components/ui';
import { deleteLineup, getLineup, updateLineup, type Lineup } from '@/db/lineups';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useApp } from '@/state/AppProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { goBackOrHome } from '@/lib/navigation';

export default function EditLineupScreen() {
  const { id, add } = useLocalSearchParams<{ id: string; add?: string }>();
  const lineupId = Number(id);
  const { colors, spacing } = useTheme();
  const { activeSingers } = useApp();
  const { showToast } = useToast();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);
  const [lineup, setLineup] = useState<Lineup | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const loaded = await getLineup(lineupId);
      if (!loaded) {
        setError('Lineup not found.');
        setLineup(null);
        return;
      }
      setLineup(loaded);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoading(false);
    }
  }, [lineupId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const handleDelete = async () => {
    try {
      await deleteLineup(lineupId);
      setDeleteOpen(false);
      showToast('Lineup deleted. Songs and saved keys remain.');
      goBackOrHome();
    } catch (deleteError) {
      showToast(
        deleteError instanceof Error ? deleteError.message : String(deleteError),
        'error',
      );
    }
  };

  if (loading) {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </Screen>
    );
  }

  if (!lineup) {
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: 'center', padding: spacing.lg, gap: spacing.lg }}>
          <EmptyState
            title="Lineup unavailable"
            body={error ?? 'This lineup could not be loaded.'}
            icon="list-outline"
          />
          <SecondaryButton label="Go back" onPress={goBack} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <LineupForm
        mode="edit"
        initial={lineup}
        activeSingers={activeSingers}
        startWithSongPicker={add === '1'}
        onCancel={goBack}
        onSave={async (input) => {
          await updateLineup(lineupId, input);
          showToast('Lineup updated.');
          goBackOrHome();
        }}
        onRequestDelete={() => setDeleteOpen(true)}
      />
      <ConfirmDialog
        visible={deleteOpen}
        title="Delete this lineup?"
        message="This removes this lineup only. Songs, Original Keys, singers, pictures, and saved singer keys stay in your library."
        confirmLabel="Delete lineup"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </Screen>
  );
}
