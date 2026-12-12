import { useCallback } from 'react';
import { ScrollView } from 'react-native';

import { MusicTheoryContent } from '@/components/MusicTheoryContent';
import { Screen, ScreenHeader } from '@/components/ui';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { goBackOrHome } from '@/lib/navigation';
import { useTheme } from '@/theme/ThemeProvider';

export default function MusicTheoryScreen() {
  const { spacing } = useTheme();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);

  return (
    <Screen>
      <ScreenHeader
        title="Music Theory"
        subtitle="Diatonic chords for all twelve major keys"
        onBack={goBack}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.md,
        }}>
        <MusicTheoryContent />
      </ScrollView>
    </Screen>
  );
}
