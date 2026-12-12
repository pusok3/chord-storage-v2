import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToast } from '@/components/ToastProvider';
import { EmptyState, PrimaryButton, Screen, ScreenHeader } from '@/components/ui';
import {
  assignPendingLegacyKey,
  listPendingLegacyKeys,
  type PendingLegacyKeyRow,
} from '@/db/legacy';
import { SHARP_KEYS, type KeyName } from '@/domain/music/notes';
import { useApp } from '@/state/AppProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { goBackOrHome } from '@/lib/navigation';

export default function PendingLegacyScreen() {
  const { colors, spacing, typography, radii } = useTheme();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);
  const { activeSingers } = useApp();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<PendingLegacyKeyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<PendingLegacyKeyRow | null>(null);
  const [chosenSingerId, setChosenSingerId] = useState<number | null>(null);
  const [chosenKey, setChosenKey] = useState<KeyName>('C');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await listPendingLegacyKeys());
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const assign = async () => {
    if (!editing || chosenSingerId == null) return;
    const target = editing;
    const singer = activeSingers.find((item) => item.id === chosenSingerId);
    setSaving(true);
    setError(null);
    try {
      await assignPendingLegacyKey(target.id, chosenSingerId, chosenKey);
      setEditing(null);
      await load();
      showToast(`Legacy key assigned to ${singer?.name ?? 'singer'}.`);
    } catch (assignmentError) {
      setError(
        assignmentError instanceof Error ? assignmentError.message : String(assignmentError),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <ScreenHeader
        title="Legacy keys"
        subtitle="Preserved until you assign them"
        onBack={goBack}
      />
      <FlatList
        data={rows}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.sm,
          flexGrow: 1,
        }}
        ListHeaderComponent={
          rows.length > 0 ? (
            <View style={{ gap: spacing.sm, marginBottom: spacing.sm }}>
              <Text style={[typography.small, { color: colors.textMuted }]}>
                Each old key is kept until you choose a singer. Assigning it does not change the
                song or the old value.
              </Text>
              <View
                style={[
                  styles.notice,
                  {
                    borderColor: colors.border,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    gap: 6,
                  },
                ]}>
                <Ionicons name="information-circle-outline" size={18} color={colors.accent} />
                <Text style={[typography.small, { color: colors.textMuted, flex: 1 }]}>
                  Archived singers can&apos;t receive new keys. Restore the singer first.
                </Text>
              </View>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.row,
              {
                borderColor: colors.border,
                backgroundColor: colors.surface,
                borderRadius: radii.md,
                padding: spacing.md,
                gap: spacing.md,
              },
            ]}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text numberOfLines={1} style={[typography.bodyStrong, { color: colors.text }]}>
                {item.songTitle}
              </Text>
              <Text numberOfLines={1} style={[typography.small, { color: colors.textMuted }]}>
                {item.songArtist || 'Unknown artist'}
              </Text>
              <Text style={[typography.small, { color: colors.textSubtle }]}>
                Old key {item.legacyCurrentKey} · original {item.targetOriginalKey} · chords read
                in {item.conversionSourceKey}
              </Text>
            </View>
            <View
              style={[
                styles.keyPill,
                { backgroundColor: colors.accentSoft, borderRadius: radii.sm },
              ]}>
              <Text style={[typography.caption, { color: colors.accent }]}>OLD KEY</Text>
              <Text style={[typography.bodyStrong, { color: colors.accent }]}>
                {item.legacyCurrentKey}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                if (activeSingers.length === 0) {
                  showToast('Add a singer before assigning this key.', 'error');
                  return;
                }
                setChosenSingerId(activeSingers[0]?.id ?? null);
                setChosenKey(item.legacyCurrentKey);
                setError(null);
                setEditing(item);
              }}
              style={[
                styles.assignButton,
                { borderColor: colors.borderStrong, borderRadius: radii.sm },
              ]}>
              <Text style={[typography.small, { color: colors.accent, fontWeight: '600' }]}>
                Assign
              </Text>
            </Pressable>
          </View>
        )}
        ListEmptyComponent={
          loading ? (
            <View style={{ paddingVertical: 60, alignItems: 'center' }}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : (
            <EmptyState
              title="No old keys waiting"
              body="Every old key now has a singer."
              icon="checkmark-done-outline"
              action={<PrimaryButton label="Back to settings" onPress={() => goBackOrHome()} />}
            />
          )
        }
      />

      <Modal
        visible={editing != null}
        animationType="slide"
        transparent
        onRequestClose={() => setEditing(null)}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={() => setEditing(null)}>
          <Pressable
            onPress={() => undefined}
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                padding: spacing.lg,
                paddingBottom: Math.max(insets.bottom, spacing.lg),
              },
            ]}>
            <View style={[styles.sheetHeader, { gap: spacing.sm }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[typography.heading, { color: colors.text }]}>
                  Assign old key
                </Text>
                <Text numberOfLines={1} style={[typography.small, { color: colors.textMuted }]}>
                  {editing?.songTitle} · old key {editing?.legacyCurrentKey}
                </Text>
              </View>
              <Pressable onPress={() => setEditing(null)} hitSlop={8} accessibilityLabel="Close">
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={{ gap: spacing.md }}>
              <Text style={[typography.caption, { color: colors.textMuted }]}>SINGER</Text>
              <View style={{ gap: spacing.sm }}>
                {activeSingers.map((singer) => {
                  const selected = chosenSingerId === singer.id;
                  return (
                    <Pressable
                      key={singer.id}
                      onPress={() => setChosenSingerId(singer.id)}
                      style={[
                        styles.singerOption,
                        {
                          borderColor: selected ? colors.accent : colors.border,
                          backgroundColor: selected ? colors.accentSoft : 'transparent',
                          borderRadius: radii.md,
                          padding: spacing.md,
                          gap: spacing.sm,
                        },
                      ]}>
                      <Ionicons
                        name={selected ? 'radio-button-on' : 'radio-button-off'}
                        size={19}
                        color={selected ? colors.accent : colors.textSubtle}
                      />
                      <Text style={[typography.bodyStrong, { color: colors.text }]}>
                        {singer.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[typography.caption, { color: colors.textMuted }]}>
                KEY FOR THIS SINGER
              </Text>
              <View style={[styles.keyGrid, { gap: spacing.sm }]}>
                {SHARP_KEYS.map((key) => {
                  const selected = chosenKey === key;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => setChosenKey(key)}
                      style={[
                        styles.keyChoice,
                        {
                          borderColor: selected ? colors.primary : colors.border,
                          backgroundColor: selected ? colors.primary : colors.surfaceMuted,
                          borderRadius: radii.sm,
                        },
                      ]}>
                      <Text
                        style={[
                          typography.bodyStrong,
                          { color: selected ? colors.onPrimary : colors.text },
                        ]}>
                        {key}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[typography.small, { color: colors.textMuted }]}>
                The old key is kept even after you assign it. You can change or clear this
                singer&apos;s key later from Song Details.
              </Text>

              {error ? (
                <Text style={[typography.small, { color: colors.danger }]}>{error}</Text>
              ) : null}

              <PrimaryButton
                label="Assign key"
                onPress={assign}
                loading={saving}
                disabled={chosenSingerId == null}
              />
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  keyPill: {
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 1,
  },
  assignButton: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  singerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  keyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  keyChoice: {
    width: '23%',
    minWidth: 64,
    flexGrow: 1,
    alignItems: 'center',
    borderWidth: 1,
    paddingVertical: 10,
  },
});
