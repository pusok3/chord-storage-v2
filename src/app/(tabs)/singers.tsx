import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { SingerAvatar } from '@/components/SingerAvatar';
import { SlidingTabs } from '@/components/SlidingTabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/components/ToastProvider';
import {
  ConfirmDialog,
  EmptyState,
  IconButton,
  InlineNotice,
  ModalFormShell,
  PrimaryButton,
  Screen,
  SecondaryButton,
  TextField,
} from '@/components/ui';
import {
  archiveSinger,
  countSingerAssignments,
  createSinger,
  listSingers,
  renameSinger,
  restoreSinger,
  updateSingerPhotoPath,
} from '@/db/singers';
import type { Singer } from '@/db/types';
import {
  deleteSingerPhotoFile,
  getSingerPhotoSize,
  pickAndStoreSingerPhoto,
  takeAndStoreSingerPhoto,
} from '@/lib/singerPhotos';
import { useApp } from '@/state/AppProvider';
import { listLineupSingerIds } from '@/db/lineups';
import { useTheme } from '@/theme/ThemeProvider';

type EditorState =
  | { type: 'add' }
  | { type: 'rename'; singer: Singer }
  | null;

export default function SingersScreen() {
  const { colors, spacing, typography, radii } = useTheme();
  const insets = useSafeAreaInsets();
  useHardwareBack(() => {
    router.navigate('/');
    return true;
  });
  const { showToast } = useToast();
  const { refreshRoster } = useApp();
  const [singers, setSingers] = useState<Singer[]>([]);
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [lineupSingerIds, setLineupSingerIds] = useState<Set<number>>(() => new Set());
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [loading, setLoading] = useState(true);
  const [editor, setEditor] = useState<EditorState>(null);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Singer | null>(null);
  const [photoTarget, setPhotoTarget] = useState<Singer | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoSize, setPhotoSize] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [allSingers, assignmentCounts, lineupIds] = await Promise.all([
        listSingers(true),
        countSingerAssignments(),
        listLineupSingerIds(),
      ]);
      setSingers(allSingers);
      setCounts(assignmentCounts);
      setLineupSingerIds(lineupIds);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const filtered = useMemo(
    () =>
      singers.filter((singer) =>
        tab === 'active' ? singer.archivedAt == null : singer.archivedAt != null,
      ),
    [singers, tab],
  );

  const openAdd = () => {
    setName('');
    setFormError(null);
    setEditor({ type: 'add' });
  };

  const openRename = (singer: Singer) => {
    setName(singer.name);
    setFormError(null);
    setEditor({ type: 'rename', singer });
  };

  const openPhoto = (singer: Singer) => {
    setPhotoError(null);
    setPhotoBusy(false);
    setPhotoSize(null);
    setPhotoTarget(singer);
    if (singer.photoPath) {
      getSingerPhotoSize(singer.photoPath)
        .then((size) => setPhotoSize(size))
        .catch(() => setPhotoSize(null));
    }
  };

  const savePhoto = async (source: 'camera' | 'library') => {
    if (!photoTarget || photoBusy) return;
    const target = photoTarget;
    setPhotoBusy(true);
    setPhotoError(null);
    let committed = false;
    try {
      const nextPath =
        source === 'camera'
          ? await takeAndStoreSingerPhoto(target.id)
          : await pickAndStoreSingerPhoto(target.id);
      if (!nextPath) return;
      try {
        await updateSingerPhotoPath(target.id, nextPath);
      } catch (error) {
        deleteSingerPhotoFile(nextPath);
        throw error;
      }
      committed = true;
      deleteSingerPhotoFile(target.photoPath);
      setPhotoTarget(null);
      await refreshRoster();
      await load();
      showToast(target.photoPath ? 'Singer picture replaced.' : 'Singer picture added.');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (committed) showToast(message, 'error');
      else setPhotoError(message);
    } finally {
      setPhotoBusy(false);
    }
  };

  const choosePhoto = () => savePhoto('library');
  const takePhoto = () => savePhoto('camera');

  const removePhoto = async () => {
    if (!photoTarget || photoBusy) return;
    const target = photoTarget;
    setPhotoBusy(true);
    setPhotoError(null);
    let committed = false;
    try {
      await updateSingerPhotoPath(target.id, null);
      committed = true;
      deleteSingerPhotoFile(target.photoPath);
      setPhotoTarget(null);
      await refreshRoster();
      await load();
      showToast('Singer picture removed.');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (committed) showToast(message, 'error');
      else setPhotoError(message);
    } finally {
      setPhotoBusy(false);
    }
  };

  const confirmRemovePhoto = () => {
    if (!photoTarget) return;
    Alert.alert(
      `Remove ${photoTarget.name}'s picture?`,
      'The singer and every saved key stay the same.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove picture', style: 'destructive', onPress: removePhoto },
      ],
    );
  };

  const submitEditor = async () => {
    if (!name.trim()) {
      setFormError('Enter a singer name.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editor?.type === 'rename') {
        await renameSinger(editor.singer.id, name);
        showToast("Singer renamed. This singer's saved keys were kept.");
      } else {
        await createSinger(name);
        showToast('Singer added.');
      }
      await refreshRoster();
      await load();
      setEditor(null);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  const confirmArchive = async () => {
    if (!archiveTarget) return;
    try {
      await archiveSinger(archiveTarget.id);
      await refreshRoster();
      await load();
      setArchiveTarget(null);
      showToast('Singer archived. Their saved keys were kept.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'error');
    }
  };

  const handleRestore = async (singer: Singer) => {
    try {
      await restoreSinger(singer.id);
      await refreshRoster();
      await load();
      showToast('Singer restored with their saved keys.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'error');
    }
  };

  return (
    <Screen>
      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingTop: 8,
          paddingBottom: insets.bottom + 110,
          gap: spacing.md,
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={load}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews
        ListHeaderComponent={
          <View style={{ gap: spacing.md, marginBottom: spacing.sm }}>
            <View style={styles.titleRow}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[typography.caption, { color: colors.textMuted }]}>WORSHIP LEADERS</Text>
                <Text style={[typography.display, { color: colors.text }]}>Singers</Text>
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  Worship leaders and the keys they carry.
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add singer"
                onPress={openAdd}
                style={({ pressed }) => [
                  styles.addButton,
                  {
                    backgroundColor: pressed ? colors.primaryPressed : colors.primary,
                    borderRadius: radii.md,
                  },
                ]}>
                <Ionicons name="add" size={22} color={colors.onPrimary} />
              </Pressable>
            </View>
            <SlidingTabs
              options={[
                {
                  value: 'active',
                  label: `Roster (${singers.filter((s) => s.archivedAt == null).length})`,
                },
                {
                  value: 'archived',
                  label: `Archived (${singers.filter((s) => s.archivedAt != null).length})`,
                },
              ]}
              value={tab}
              onChange={setTab}
            />
            {tab === 'archived' ? (
              <InlineNotice icon="information-circle-outline">
                Singers are archived, never permanently deleted. Their saved keys and lineup
                history stay intact, and you can restore them anytime. Tap a picture to change it.
              </InlineNotice>
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          const count = counts[item.id] ?? 0;
          const archived = item.archivedAt != null;
          const isOnLineup = lineupSingerIds.has(item.id);
          const isActiveSinger = !archived && isOnLineup;
          return (
            <View
              style={[
                styles.singerCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: isActiveSinger ? colors.accent : colors.border,
                  borderRadius: radii.lg,
                  padding: spacing.md,
                  gap: spacing.md,
                },
              ]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Manage picture for ${item.name}`}
                onPress={() => openPhoto(item)}
                style={styles.avatarButton}>
                <SingerAvatar singer={item} size={44} selected={isActiveSinger} />
                <View
                  style={[
                    styles.cameraBadge,
                    {
                      backgroundColor: colors.primary,
                      borderColor: colors.surface,
                    },
                  ]}>
                  <Ionicons name="camera" size={10} color={colors.onPrimary} />
                </View>
              </Pressable>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={styles.nameRow}>
                  <Text style={[typography.bodyStrong, { color: colors.text }]}>
                    {item.name}
                  </Text>
                  {isActiveSinger ? (
                    <View
                      style={[
                        styles.activePill,
                        { backgroundColor: colors.primary, borderRadius: 999 },
                      ]}>
                      <Text style={[typography.caption, { color: colors.onPrimary }]}>
                        ACTIVE
                      </Text>
                    </View>
                  ) : null}
                  {archived ? (
                    <View
                      style={[
                        styles.activePill,
                        { backgroundColor: colors.surfaceMuted, borderRadius: 999 },
                      ]}>
                      <Text style={[typography.caption, { color: colors.textMuted }]}>
                        ARCHIVED
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  {count} song {count === 1 ? 'key' : 'keys'}
                </Text>
              </View>

              {archived ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  <IconButton
                    name="pencil-outline"
                    accessibilityLabel={`Rename archived singer ${item.name}`}
                    onPress={() => openRename(item)}
                  />
                  <Pressable
                    onPress={() => handleRestore(item)}
                    style={[
                      styles.textAction,
                      { borderColor: colors.borderStrong, borderRadius: radii.sm },
                    ]}>
                    <Ionicons name="refresh-outline" size={15} color={colors.accent} />
                    <Text style={[typography.small, { color: colors.accent }]}>Restore</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  <IconButton
                    name="pencil-outline"
                    accessibilityLabel={`Rename ${item.name}`}
                    onPress={() => openRename(item)}
                  />
                  <IconButton
                    name="archive-outline"
                    accessibilityLabel={`Archive ${item.name}`}
                    onPress={() => setArchiveTarget(item)}
                  />
                </View>
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          loading ? (
            <View style={styles.emptyState}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : (
            <EmptyState
              title={tab === 'active' ? 'No singers yet' : 'No archived singers'}
              body={
                tab === 'active'
                  ? 'Add worship leaders and keep each person’s saved keys with them.'
                  : 'Archived singers appear here with their preserved assignments.'
              }
              icon="people-outline"
              action={
                tab === 'active' ? (
                  <PrimaryButton label="Add singer" icon="add" onPress={openAdd} />
                ) : undefined
              }
            />
          )
        }
      />

      <ModalFormShell
        placement="center"
        visible={editor != null}
        title={editor?.type === 'rename' ? 'Rename singer' : 'Add singer'}
        onClose={() => setEditor(null)}
        footer={
          <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
            {formError ? (
              <Text style={[typography.small, { color: colors.danger }]}>{formError}</Text>
            ) : null}
            <PrimaryButton
              label={editor?.type === 'rename' ? 'Save name' : 'Add singer'}
              onPress={submitEditor}
              loading={saving}
              disabled={!name.trim()}
            />
          </View>
        }>
        <TextField
          label="Singer name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Grace"
          autoFocus
          returnKeyType="done"
          onSubmitEditing={submitEditor}
        />
        <Text style={[typography.small, { color: colors.textMuted }]}>
          {editor?.type === 'rename'
            ? "Changing this name won't remove this singer's saved keys."
            : 'This singer will keep their own saved keys for every song.'}
        </Text>
      </ModalFormShell>

      <ModalFormShell
        visible={photoTarget != null}
        title={photoTarget ? `${photoTarget.name}'s picture` : 'Singer picture'}
        onClose={() => {
          if (!photoBusy) setPhotoTarget(null);
        }}
        footer={
          <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
            {photoError ? (
              <Text style={[typography.small, { color: colors.danger }]}>{photoError}</Text>
            ) : null}
            <PrimaryButton
              label={photoTarget?.photoPath ? 'Take new picture' : 'Take picture'}
              icon="camera-outline"
              onPress={takePhoto}
              loading={photoBusy}
            />
            <SecondaryButton
              label={
                photoTarget?.photoPath ? 'Replace from gallery' : 'Choose from gallery'
              }
              icon="images-outline"
              onPress={choosePhoto}
              disabled={photoBusy}
            />
            {photoTarget?.photoPath ? (
              <Pressable
                onPress={confirmRemovePhoto}
                disabled={photoBusy}
                style={({ pressed }) => [
                  styles.removePhoto,
                  {
                    borderColor: colors.border,
                    borderRadius: radii.md,
                    backgroundColor: pressed ? colors.dangerSurface : 'transparent',
                    padding: spacing.md,
                    opacity: photoBusy ? 0.5 : 1,
                  },
                ]}>
                <Ionicons name="trash-outline" size={17} color={colors.danger} />
                <Text style={[typography.smallStrong, { color: colors.danger }]}>
                  Remove picture
                </Text>
              </Pressable>
            ) : null}
          </View>
        }>
        <View style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm }}>
          {photoTarget ? <SingerAvatar singer={photoTarget} size={128} selected /> : null}
          <Text style={[typography.bodyStrong, { color: colors.text }]}>
            {photoTarget?.photoPath ? 'Profile picture set' : 'No profile picture'}
          </Text>
          <Text style={[typography.small, { color: colors.textMuted, textAlign: 'center' }]}>
            Pictures are cropped square and saved privately on this device. A new picture replaces
            the old one.
          </Text>
          {photoTarget?.photoPath && photoSize != null ? (
            <Text style={[typography.caption, { color: colors.textSubtle }]}>
              STORED SIZE {(photoSize / 1024).toFixed(1)} KB
            </Text>
          ) : null}
        </View>
      </ModalFormShell>

      <ConfirmDialog
        visible={archiveTarget != null}
        title={`Archive ${archiveTarget?.name ?? 'singer'}?`}
        message={`This hides ${
          archiveTarget?.name ?? 'the singer'
        } from your active singers. Their saved keys stay the same, and you can restore them later.`}
        confirmLabel="Archive singer"
        onCancel={() => setArchiveTarget(null)}
        onConfirm={confirmArchive}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
  },
  addButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  tabBar: {
    flexDirection: 'row',
    borderWidth: 1,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
  },
  singerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  avatarButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 19,
    height: 19,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removePhoto: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  activePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  textAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  emptyState: {
    paddingVertical: 48,
    alignItems: 'center',
  },
});
