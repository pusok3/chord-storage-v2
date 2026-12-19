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
import type { AppMode } from '@/domain/appMode';
import { getCreatorCode } from '@/domain/creatorCode';
import { useTheme } from '@/theme/ThemeProvider';

export function CreatorModeSheet({
  mode,
  visible,
  onClose,
  onEnabled,
}: {
  mode: AppMode;
  visible: boolean;
  onClose: () => void;
  onEnabled: () => void;
}) {
  const { spacing } = useTheme();
  const [keyword, setKeyword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const expected = getCreatorCode(mode);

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
      setError('That creator code is not correct for this role.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await setCreatorModeEnabled(true, mode);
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
      title={`Enable ${mode === 'singer' ? 'Singer' : 'Musician'} Creator Mode`}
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
        Enter this role&apos;s creator code. While enabled, every saved{' '}
        {mode === 'singer' ? 'lyric update' : 'song'} uploads a numbered creator patch to Google
        Drive.
      </InlineNotice>
      <TextField
        label="Creator code"
        value={keyword}
        onChangeText={(value) => {
          setKeyword(value);
          setError(null);
        }}
        placeholder="Enter creator code"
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
