import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useToast } from '@/components/ToastProvider';
import { InlineNotice, PrimaryButton, Screen, ScreenHeader, SectionLabel } from '@/components/ui';
import {
  applyCreatorPatch,
  getAppliedCreatorPatch,
  setAppliedCreatorPatch,
} from '@/db/creatorPatches';
import {
  CREATOR_PATCH_FOLDER_URL,
  CREATOR_PATCH_LATEST_FILE,
  creatorPatchFileName,
  parseCreatorPatch,
  parseCreatorPatchLatest,
  type CreatorPatch,
} from '@/domain/creatorPatch';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { readDriveTextFile, UpdateServiceError } from '@/lib/googleDriveUpdates';
import { goBackOrHome } from '@/lib/navigation';
import { useApp } from '@/state/AppProvider';
import { useTheme } from '@/theme/ThemeProvider';

export default function PullDataScreen() {
  const { colors, spacing, typography, radii } = useTheme();
  const goBack = useCallback(() => goBackOrHome(), []);
  useHardwareBack(goBack);
  const { reloadSession } = useApp();
  const { showToast } = useToast();
  const [latestPatch, setLatestPatch] = useState(0);
  const [appliedPatch, setAppliedPatch] = useState(0);
  const [pending, setPending] = useState<CreatorPatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [pulling, setPulling] = useState(false);
  const [current, setCurrent] = useState(0);
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [latestText, localApplied] = await Promise.all([
        readDriveTextFile(CREATOR_PATCH_FOLDER_URL, CREATOR_PATCH_LATEST_FILE),
        getAppliedCreatorPatch(),
      ]);
      const latest = parseCreatorPatchLatest(JSON.parse(latestText));
      setLatestPatch(latest.latestPatch);
      setAppliedPatch(localApplied);
      setEmpty(false);
      if (latest.latestPatch <= localApplied) {
        setPending([]);
        return;
      }
      const patches: CreatorPatch[] = [];
      for (let number = localApplied + 1; number <= latest.latestPatch; number += 1) {
        const text = await readDriveTextFile(
          CREATOR_PATCH_FOLDER_URL,
          creatorPatchFileName(number),
        );
        const patch = parseCreatorPatch(JSON.parse(text));
        if (patch.patch !== number) throw new Error(`Creator patch #${number} is misnumbered.`);
        patches.push(patch);
      }
      setPending(patches);
    } catch (loadError) {
      if (loadError instanceof UpdateServiceError && loadError.code === 'not_found') {
        setEmpty(true);
        setLatestPatch(0);
        setAppliedPatch(0);
        setPending([]);
      } else {
        setError(loadError instanceof Error ? loadError.message : String(loadError));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const canPull = pending.length > 0 && !pulling;

  const pull = async () => {
    if (!canPull) return;
    setPulling(true);
    setError(null);
    let applied = appliedPatch;
    const singersAdded = new Set<string>();
    try {
      for (let index = 0; index < pending.length; index += 1) {
        const patch = pending[index];
        setCurrent(index + 1);
        // Yield once so the progress line paints before the next transaction.
        await new Promise((resolve) => setTimeout(resolve, 0));
        const result = await applyCreatorPatch(patch);
        for (const name of result.singersAdded) singersAdded.add(name);
        await setAppliedCreatorPatch(patch.patch);
        applied = patch.patch;
        setAppliedPatch(patch.patch);
      }
      await reloadSession();
      Alert.alert(
        'Creator patches applied',
        `${pending.length} creator patch${pending.length === 1 ? '' : 'es'} applied through #${applied}.${
          singersAdded.size > 0
            ? ` ${singersAdded.size} singer${singersAdded.size === 1 ? '' : 's'} added to the roster.`
            : ''
        }`,
      );
      await load();
    } catch (pullError) {
      const message = pullError instanceof Error ? pullError.message : String(pullError);
      setError(`Stopped at creator patch #${applied + 1}. ${message}`);
      showToast(message, 'error');
    } finally {
      setPulling(false);
      setCurrent(0);
    }
  };

  return (
    <Screen>
      <ScreenHeader
        title="Creator Patches"
        subtitle="Pull latest creator song updates"
        onBack={goBack}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.lg,
        }}>
        <InlineNotice icon="information-circle-outline">
          These patches only add or update the listed songs and their singer keys. Other songs,
          lineups, and settings stay untouched. Pulling is automatic and sequential.
        </InlineNotice>

        {loading ? (
          <View style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : empty ? (
          <InlineNotice icon="cloud-offline-outline">
            The creator has not published any creator patches yet.
          </InlineNotice>
        ) : pending.length === 0 ? (
          <InlineNotice icon="checkmark-circle-outline">
            You are up to date. Creator patch #{appliedPatch} is the latest applied patch.
          </InlineNotice>
        ) : (
          <>
            <View
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.lg,
                borderWidth: 1,
                padding: spacing.lg,
                gap: spacing.sm,
              }}>
              <SectionLabel>Pending creator updates</SectionLabel>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>
                {pending.length} creator patch{pending.length === 1 ? '' : 'es'} ready
              </Text>
              <Text style={[typography.small, { color: colors.textMuted }]}>
                From creator patch #{appliedPatch + 1} through #{latestPatch}.
              </Text>
            </View>

            <View style={{ gap: spacing.sm }}>
              {pending.map((patch) => (
                <View
                  key={patch.patch}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderRadius: radii.md,
                    borderWidth: StyleSheet.hairlineWidth,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                    gap: 2,
                  }}>
                  <Text style={[typography.caption, { color: colors.accent }]}>
                    Creator patch #{patch.patch}
                  </Text>
                  <Text style={[typography.bodyStrong, { color: colors.text }]}>
                    {patch.song.title}
                  </Text>
                  <Text style={[typography.small, { color: colors.textMuted }]}>
                    {patch.song.artist || 'Unknown artist'}
                  </Text>
                </View>
              ))}
            </View>

            {pulling ? (
              <InlineNotice icon="sync-outline">
                Applying creator patch #{pending[current - 1]?.patch ?? appliedPatch + 1} ·{' '}
                {current} of {pending.length}
              </InlineNotice>
            ) : null}

            <PrimaryButton
              label={`Confirm and Pull ${pending.length} Patch${pending.length === 1 ? '' : 'es'}`}
              icon="cloud-download-outline"
              onPress={pull}
              loading={pulling}
              disabled={!canPull}
            />
          </>
        )}

        {error ? (
          <InlineNotice tone="danger" icon="alert-circle-outline">
            {error}
          </InlineNotice>
        ) : null}

        <PrimaryButton label="Check Again" onPress={load} loading={loading} />
      </ScrollView>
    </Screen>
  );
}
