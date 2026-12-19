import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useToast } from '@/components/ToastProvider';
import {
  InlineNotice,
  PrimaryButton,
  ScreenHeader,
  SectionLabel,
  TextField,
} from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

export type SingerLyricsValues = {
  title: string;
  artist: string;
  lyrics: string;
};

export function SingerLyricsForm({
  mode,
  initial,
  creatorVerified = false,
  onCancel,
  onSave,
  onRequestDelete,
  onSavingChange,
}: {
  mode: 'create' | 'edit';
  initial?: SingerLyricsValues;
  creatorVerified?: boolean;
  onCancel: () => void;
  onSave: (values: SingerLyricsValues) => Promise<void>;
  onRequestDelete?: () => void;
  onSavingChange?: (saving: boolean) => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { showToast } = useToast();
  const [snapshot] = useState<SingerLyricsValues>(() => ({
    title: initial?.title ?? '',
    artist: initial?.artist ?? '',
    lyrics: initial?.lyrics ?? '',
  }));
  const [title, setTitle] = useState(snapshot.title);
  const [artist, setArtist] = useState(snapshot.artist);
  const [lyrics, setLyrics] = useState(snapshot.lyrics);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const dirty = useMemo(
    () =>
      title.trim() !== snapshot.title.trim() ||
      artist !== snapshot.artist ||
      lyrics !== snapshot.lyrics,
    [artist, lyrics, snapshot, title],
  );

  const save = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Song title is required.');
      return;
    }
    if (!lyrics.trim()) {
      setError('Add the lyrics before saving.');
      return;
    }
    setError(null);
    setSaving(true);
    onSavingChange?.(true);
    try {
      await onSave({ title: cleanTitle, artist, lyrics });
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : String(saveError);
      setError(message);
      showToast(message, 'error');
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title={mode === 'edit' ? 'Edit lyrics' : 'Add lyrics'}
        subtitle={mode === 'edit' ? title || 'Song lyrics' : 'Add a song to your lyrics library'}
        onBack={saving ? undefined : onCancel}
        right={
          <PrimaryButton
            label="Save"
            onPress={save}
            loading={saving}
            disabled={saving || !dirty || !title.trim()}
            style={{ minHeight: 40, paddingHorizontal: 14 }}
          />
        }
      />
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xxxl + (Platform.OS === 'android' ? keyboardHeight : 0),
          gap: spacing.lg,
        }}>
        {error ? (
          <InlineNotice tone="danger" icon="alert-circle-outline">
            {error}
          </InlineNotice>
        ) : null}

        {mode === 'edit' && creatorVerified ? (
          <InlineNotice tone="warning" icon="shield-checkmark-outline">
            Editing this song will change its creator verified mark to amber for your local copy.
          </InlineNotice>
        ) : null}

        <View style={{ gap: spacing.md }}>
          <SectionLabel>Song</SectionLabel>
          <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Song title" />
          <TextField
            label="Artist"
            value={artist}
            onChangeText={setArtist}
            placeholder="Artist"
          />
        </View>

        <View style={{ gap: spacing.sm }}>
          <SectionLabel>Lyrics</SectionLabel>
          <Text style={[typography.small, { color: colors.textMuted }]}>
            Use blank lines between verses and choruses. The reading line in lineups follows this
            text exactly.
          </Text>
          <TextField
            label="Lyrics text"
            value={lyrics}
            onChangeText={setLyrics}
            placeholder={'Write the song lyrics here…\n\nUse blank lines between sections.'}
            multiline
            autoCapitalize="sentences"
            style={{ minHeight: 360, lineHeight: 26 }}
            onFocus={() => {
              setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250);
            }}
          />
        </View>

        <PrimaryButton
          label={mode === 'edit' ? 'Save lyrics' : 'Add song'}
          onPress={save}
          loading={saving}
          disabled={saving || !dirty || !title.trim()}
          icon="checkmark"
        />

        {onRequestDelete ? (
          <Pressable
            onPress={onRequestDelete}
            style={[
              styles.deleteLink,
              { borderColor: colors.border, borderRadius: radii.md },
            ]}>
            <Ionicons name="trash-outline" size={17} color={colors.danger} />
            <Text style={[typography.smallStrong, { color: colors.danger }]}>
              Delete this song
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  deleteLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderWidth: 1,
  },
});
