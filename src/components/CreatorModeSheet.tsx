import { useState } from 'react';
import { View } from 'react-native';

import {
  InlineNotice,
  ModalFormShell,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from '@/components/ui';
import { setCreatorModeEnabled } from '@/db/dataSync';
import { useTheme } from '@/theme/ThemeProvider';

export function CreatorModeSheet({
  visible,
  onClose,
  onEnabled,
}: {
  visible: boolean;
  onClose: () => void;
  onEnabled: () => void;
}) {
  const { spacing } = useTheme();
  const [keyword, setKeyword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const expected = process.env.EXPO_PUBLIC_CREATOR_MODE_KEY?.trim() ?? '';

  const close = () => {
    setKeyword('');
    setError(null);
    onClose();
  };

  const enable = async () => {
    if (!expected) {
      setError('Creator mode is not configured in this build.');
      return;
    }
    if (keyword.trim() !== expected) {
      setError('That keyword is not correct.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await setCreatorModeEnabled(true);
      setKeyword('');
      onEnabled();
      onClose();
    } catch (enableError) {
      setError(enableError instanceof Error ? enableError.message : String(enableError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFormShell
      visible={visible}
      placement="center"
      title="Enable Creator Mode"
      onClose={busy ? () => undefined : close}
      footer={
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <SecondaryButton label="Cancel" onPress={close} disabled={busy} />
          </View>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label="Enable"
              onPress={enable}
              loading={busy}
              disabled={!keyword.trim()}
            />
          </View>
        </View>
      }>
      <InlineNotice icon="shield-checkmark-outline">
        Enter the creator keyword. While enabled, every saved song uploads a numbered creator
        patch to Google Drive.
      </InlineNotice>
      <TextField
        label="Creator keyword"
        value={keyword}
        onChangeText={(value) => {
          setKeyword(value);
          setError(null);
        }}
        placeholder="Enter keyword"
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        editable={!busy}
        returnKeyType="done"
        onSubmitEditing={enable}
      />
      {error ? (
        <InlineNotice tone="danger" icon="alert-circle-outline">
          {error}
        </InlineNotice>
      ) : null}
    </ModalFormShell>
  );
}
