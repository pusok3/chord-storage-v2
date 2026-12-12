import { useState } from 'react';
import { Alert, View } from 'react-native';

import {
  InlineNotice,
  ModalFormShell,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from '@/components/ui';
import { resetLibraryData } from '@/db/reset';
import { useTheme } from '@/theme/ThemeProvider';

const CONFIRM = 'CONFIRM';

export function ResetDataSheet({
  visible,
  onClose,
  onReset,
}: {
  visible: boolean;
  onClose: () => void;
  onReset: () => Promise<void>;
}) {
  const { colors, spacing } = useTheme();
  const [step, setStep] = useState<1 | 2>(1);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canContinue = value.trim() === CONFIRM;

  const closeSheet = () => {
    setStep(1);
    setValue('');
    setError(null);
    onClose();
  };

  const advance = () => {
    if (!canContinue) return;
    setError(null);
    setValue('');
    setStep(2);
  };

  const runReset = async () => {
    if (!canContinue || busy) return;
    setBusy(true);
    setError(null);
    try {
      await resetLibraryData();
      closeSheet();
      await onReset();
      Alert.alert(
        'Fresh start',
        'All songs, keys, lineups, pictures, and import history were erased. Only the eight starter singers remain.',
      );
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : String(resetError));
      setBusy(false);
    }
  };

  return (
    <ModalFormShell
      visible={visible}
      placement="center"
      title="Reset all data?"
      onClose={busy ? () => undefined : closeSheet}
      footer={
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <SecondaryButton label="Cancel" onPress={closeSheet} disabled={busy} />
          </View>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label={step === 1 ? 'Continue' : 'Reset everything'}
              onPress={step === 1 ? advance : runReset}
              disabled={!canContinue || busy}
              loading={busy}
              style={step === 2 ? { backgroundColor: colors.danger } : undefined}
            />
          </View>
        </View>
      }>
      <InlineNotice tone="danger" icon="warning-outline">
        {step === 1
          ? 'This permanently deletes every song, saved key, lineup, singer picture, import history, and setting. Only the 8 starter singers will remain. This cannot be undone.'
          : 'Final confirmation. If you continue, all app progress is erased immediately and there is no undo.'}
      </InlineNotice>
      <TextField
        label={step === 1 ? 'Type CONFIRM to continue' : 'Type CONFIRM again'}
        value={value}
        onChangeText={(next) => {
          setValue(next);
          setError(null);
        }}
        placeholder={CONFIRM}
        autoCapitalize="characters"
        autoCorrect={false}
        spellCheck={false}
        editable={!busy}
        returnKeyType="done"
        onSubmitEditing={step === 1 ? advance : runReset}
      />
      {error ? (
        <InlineNotice tone="danger" icon="alert-circle-outline">
          {error}
        </InlineNotice>
      ) : null}
    </ModalFormShell>
  );
}
