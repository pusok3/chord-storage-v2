
import { useCallback } from 'react';
import { LineupForm } from '@/components/LineupForm';
import { useToast } from '@/components/ToastProvider';
import { Screen } from '@/components/ui';
import { createLineup } from '@/db/lineups';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useApp } from '@/state/AppProvider';
import { goBackOrHome } from '@/lib/navigation';

export default function NewLineupScreen() {
  const { activeSingers } = useApp();
  const { showToast } = useToast();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);

  return (
    <Screen>
      <LineupForm
        mode="create"
        activeSingers={activeSingers}
        onCancel={goBack}
        onSave={async (input) => {
          await createLineup(input);
          showToast('Lineup saved.');
          goBackOrHome();
        }}
      />
    </Screen>
  );
}
