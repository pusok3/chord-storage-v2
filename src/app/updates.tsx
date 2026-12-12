import { useCallback } from 'react';
import { ScrollView } from 'react-native';

import { AppUpdatesSection } from '@/components/AppUpdatesSection';
import { Screen, ScreenHeader } from '@/components/ui';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { goBackOrHome } from '@/lib/navigation';
import { useTheme } from '@/theme/ThemeProvider';

export default function UpdatesScreen() {
  const { spacing } = useTheme();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);
  return (
    <Screen>
      <ScreenHeader
        title="App Updates"
        subtitle="Check and install a new version"
        onBack={goBack}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.lg,
        }}>
        <AppUpdatesSection />
      </ScrollView>
    </Screen>
  );
}
