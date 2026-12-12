import Ionicons from '@expo/vector-icons/Ionicons';
import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChordChart } from '@/components/ChordChart';
import { SingerChoiceSheet } from '@/components/SingerChoiceSheet';
import { useToast } from '@/components/ToastProvider';
import {
  InlineNotice,
  KeyPickerSheet,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SectionLabel,
} from '@/components/ui';
import { importLegacyPlans } from '@/db/legacy';
import { listSongSummaries } from '@/db/songs';
import type { Singer } from '@/db/types';
import { parseLegacyCsv, type LegacyRowError } from '@/domain/csv/legacy';
import { migrationSummary, canImportPlans, changeSourceKey, createMigrationPlan, setPlanAssignment, type MigrationRowPlan } from '@/domain/migration/plan';
import { useApp } from '@/state/AppProvider';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useTheme } from '@/theme/ThemeProvider';
import { goBackOrHome } from '@/lib/navigation';

type Filter = 'all' | 'review';

type SingerSheetState =
  | { scope: 'global' }
  | { scope: 'row'; rowNumber: number }
  | null;

type KeySheetState =
  | { scope: 'source'; rowNumber: number }
  | { scope: 'assignment'; rowNumber: number }
  | null;

export default function ImportScreen() {
  const { colors, spacing, typography, radii } = useTheme();
  const { activeSingers } = useApp();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const [plans, setPlans] = useState<MigrationRowPlan[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileHash, setFileHash] = useState('');
  const [parseErrors, setParseErrors] = useState<LegacyRowError[]>([]);
  const [loadingFile, setLoadingFile] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duplicateCount, setDuplicateCount] = useState(0);
  const [duplicateAcknowledged, setDuplicateAcknowledged] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [reviewRow, setReviewRow] = useState<number | null>(null);
  const [singerSheet, setSingerSheet] = useState<SingerSheetState>(null);
  const [keySheet, setKeySheet] = useState<KeySheetState>(null);

  const goBack = useCallback(() => {
    if (reviewRow != null) {
      setReviewRow(null);
      return;
    }
    goBackOrHome();
  }, [reviewRow]);
  useHardwareBack(goBack);

  const chooseFile = async () => {
    setLoadingFile(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const text = await new File(asset.uri).text();
      const parsed = parseLegacyCsv(text);
      const nextPlans = parsed.rows.map(createMigrationPlan);
      const hash = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        text,
      );
      const existing = await listSongSummaries({});
      const existingKeys = new Set(
        existing.map((song) =>
          `${song.title.trim().toLowerCase()}|${song.artist.trim().toLowerCase()}`,
        ),
      );
      const duplicates = nextPlans.filter((plan) =>
        existingKeys.has(
          `${plan.title.trim().toLowerCase()}|${plan.artist.trim().toLowerCase()}`,
        ),
      ).length;

      setFileName(asset.name);
      setFileHash(hash);
      setParseErrors(parsed.errors);
      setPlans(nextPlans);
      setDuplicateCount(duplicates);
      setDuplicateAcknowledged(false);
      setReviewRow(null);
      setFilter('all');
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'error');
    } finally {
      setLoadingFile(false);
    }
  };

  const updatePlan = (rowNumber: number, update: (plan: MigrationRowPlan) => MigrationRowPlan) => {
    setPlans((current) =>
      current ? current.map((plan) => (plan.rowNumber === rowNumber ? update(plan) : plan)) : current,
    );
  };

  const summary = useMemo(() => (plans ? migrationSummary(plans) : null), [plans]);
  const canImport = useMemo(
    () =>
      !!plans &&
      plans.length > 0 &&
      parseErrors.length === 0 &&
      canImportPlans(plans) &&
      (duplicateCount === 0 || duplicateAcknowledged),
    [duplicateAcknowledged, duplicateCount, parseErrors.length, plans],
  );

  const visiblePlans = useMemo(() => {
    if (!plans) return [];
    if (filter === 'review') {
      return plans.filter(
        (plan) => plan.confidence === 'needs_review' && !plan.reviewConfirmed,
      );
    }
    return plans;
  }, [filter, plans]);

  const reviewPlan = plans?.find((plan) => plan.rowNumber === reviewRow) ?? null;
  const reviewRemaining = Math.max(
    0,
    (summary?.needsReview ?? 0) - (summary?.confirmed ?? 0),
  );
  const importLabel =
    reviewRemaining > 0
      ? `${reviewRemaining} review${reviewRemaining === 1 ? '' : 's'} remaining`
      : 'Import reviewed library';

  const startGlobalAssign = () => {
    if (activeSingers.length === 0) {
      showToast('Add a singer before assigning legacy keys.', 'error');
      return;
    }
    setSingerSheet({ scope: 'global' });
  };

  const handleSingerChoice = (singer: Singer | null) => {
    if (!singerSheet) return;
    if (singerSheet.scope === 'global') {
      setPlans((current) =>
        current
          ? current.map((plan) =>
              setPlanAssignment(plan, singer?.id ?? null, plan.legacyCurrentKey),
            )
          : current,
      );
    } else {
      updatePlan(singerSheet.rowNumber, (plan) =>
        setPlanAssignment(plan, singer?.id ?? null, plan.legacyCurrentKey),
      );
    }
    setSingerSheet(null);
  };

  const runImport = async () => {
    if (!plans || !canImport) {
      showToast('Review the flagged songs and import conditions first.', 'error');
      return;
    }
    setImporting(true);
    setProgress(0);
    try {
      const result = await importLegacyPlans(
        plans,
        { fileName: fileName || 'legacy.csv', fileSha256: fileHash },
        (done, total) => setProgress(total > 0 ? done / total : 0),
      );
      setPlans(null);
      setProgress(0);
      Alert.alert(
        'Import complete',
        `${result.songsImported} songs imported.\n\n${result.assignmentsCreated} old keys saved to singers.\n${result.pendingKeys} old keys kept for later.`,
        [
          {
            text: 'View library',
            onPress: () => router.replace('/library'),
          },
        ],
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'error');
    } finally {
      setImporting(false);
    }
  };

  const keySheetPlan =
    keySheet && plans
      ? plans.find((plan) => plan.rowNumber === keySheet.rowNumber) ?? null
      : null;

  const sheets = (
    <>
      <SingerChoiceSheet
        visible={singerSheet != null}
        title={
          singerSheet?.scope === 'row'
            ? 'Assign legacy key to singer'
            : 'Assign all legacy keys'
        }
        singers={activeSingers}
        selectedId={
          singerSheet?.scope === 'row'
            ? plans?.find((plan) => plan.rowNumber === singerSheet.rowNumber)
                ?.assignmentSingerId ?? null
            : null
        }
        noneLabel="Leave unassigned"
        onSelect={handleSingerChoice}
        onClose={() => setSingerSheet(null)}
      />
      <KeyPickerSheet
        visible={keySheet != null}
        title={
          keySheet?.scope === 'source' ? 'Key used for the chords' : 'Singer key'
        }
        selected={
          keySheet?.scope === 'source'
            ? keySheetPlan?.sourceKey ?? null
            : keySheetPlan?.assignmentKey ?? null
        }
        allowClear={false}
        onSelect={(key) => {
          if (!key || !keySheet) return;
          if (keySheet.scope === 'source') {
            updatePlan(keySheet.rowNumber, (plan) => changeSourceKey(plan, key));
          } else {
            updatePlan(keySheet.rowNumber, (plan) => ({ ...plan, assignmentKey: key }));
          }
        }}
        onClose={() => setKeySheet(null)}
      />
    </>
  );

  if (reviewPlan) {
    return (
      <>
        <ReviewPane
          plan={reviewPlan}
          activeSingers={activeSingers}
          onBack={goBack}
          onSourceKey={() => setKeySheet({ scope: 'source', rowNumber: reviewPlan.rowNumber })}
          onAssignmentSinger={() =>
            setSingerSheet({ scope: 'row', rowNumber: reviewPlan.rowNumber })
          }
          onAssignmentKey={() => setKeySheet({ scope: 'assignment', rowNumber: reviewPlan.rowNumber })}
          onConfirm={() => {
            updatePlan(reviewPlan.rowNumber, (plan) => ({
              ...plan,
              reviewConfirmed: true,
            }));
            setReviewRow(null);
            showToast('Review confirmed. The song was removed from Needs review.');
          }}
        />
        {sheets}
      </>
    );
  }

  return (
    <Screen>
      <ScreenHeader
        title="Import legacy CSV"
        subtitle="Review before anything is written"
        onBack={goBack}
      />
      {!plans ? (
        <ScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: spacing.xxxl,
            gap: spacing.lg,
          }}>
          <View
            style={[
              styles.hero,
              {
                backgroundColor: colors.accentSoft,
                borderColor: colors.borderStrong,
                borderWidth: StyleSheet.hairlineWidth,
                borderRadius: radii.xl,
                padding: spacing.xl,
                gap: spacing.md,
              },
            ]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Image
                source={require('../../assets/images/legacy-app-logo.png')}
                style={{ width: 48, height: 48, borderRadius: 24 }}
                accessibilityLabel="Old Chord Storage app logo"
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[typography.smallStrong, { color: colors.text }]}>
                  Importing from the old Chord Storage app
                </Text>
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  Use the CSV exported by the previous app. Your old keys and charts are preserved.
                </Text>
              </View>
            </View>
            <Text style={[typography.title, { color: colors.text }]}>
              Bring your chord library with you
            </Text>
            <Text style={[typography.body, { color: colors.textMuted }]}>
              You&apos;ll review every song before anything is saved. Original keys, current keys, and
              chord charts are kept.
            </Text>
          </View>

          <View style={{ gap: spacing.md }}>
            <SectionLabel>How it works</SectionLabel>
            <MigrationStep
              number="1"
              title="Check the file"
              body="We check the old file and prepare each song for your review."
            />
            <MigrationStep
              number="2"
              title="Review each song"
              body="Look over the chords. If a song looks like it is in another key, change the key used for conversion."
            />
            <MigrationStep
              number="3"
              title="Keep every old key"
              body="Old current keys are kept even when you have no singer to assign yet."
            />
            <MigrationStep
              number="4"
              title="Save all at once"
              body="If one song cannot be saved, nothing is saved. You never get half a library."
            />
          </View>

          {loadingFile ? (
            <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
              <ActivityIndicator color={colors.accent} />
              <Text style={[typography.small, { color: colors.textMuted, marginTop: spacing.sm }]}>
                Reading and preparing your file…
              </Text>
            </View>
          ) : (
            <PrimaryButton label="Choose legacy CSV" icon="document-outline" onPress={chooseFile} />
          )}
          <InlineNotice icon="shield-checkmark-outline">
            Your original CSV is never changed. We only read it.
          </InlineNotice>
        </ScrollView>
      ) : (
        <>
          <FlatList
            data={visiblePlans}
            keyExtractor={(item) => String(item.rowNumber)}
            contentContainerStyle={{
              padding: spacing.lg,
              paddingBottom: 140,
              gap: spacing.sm,
            }}
            windowSize={9}
            initialNumToRender={8}
            ListHeaderComponent={
              <View style={{ gap: spacing.md, marginBottom: spacing.sm }}>
                <View style={[styles.fileBar, { borderColor: colors.border, borderRadius: radii.md, padding: spacing.md }]}>
                  <Ionicons name="document-text-outline" size={20} color={colors.accent} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[typography.smallStrong, { color: colors.text }]}>
                      {fileName}
                    </Text>
                    <Text style={[typography.small, { color: colors.textMuted }]}>
                      {plans.length} rows parsed · {parseErrors.length} errors
                    </Text>
                  </View>
                  <Pressable onPress={chooseFile} accessibilityRole="button">
                    <Text style={[typography.small, { color: colors.accent, fontWeight: '600' }]}>
                      Change
                    </Text>
                  </Pressable>
                </View>

                {parseErrors.length > 0 ? (
                  <InlineNotice tone="danger" icon="alert-circle-outline">
                    {parseErrors.length} rows have validation errors. Import is blocked. First:
                    row {parseErrors[0].rowNumber}: {parseErrors[0].message}
                  </InlineNotice>
                ) : null}

                {summary ? (
                  <View
                    style={[
                      styles.summary,
                      {
                        borderColor: colors.border,
                        borderRadius: radii.md,
                        backgroundColor: colors.surface,
                        padding: spacing.md,
                        gap: spacing.sm,
                      },
                    ]}>
                    <SummaryStat label="Songs" value={summary.totalSongs} />
                    <SummaryStat label="Needs review" value={reviewRemaining} tone="danger" />
                    <SummaryStat label="No chord chart" value={summary.noContent} />
                    <SummaryStat label="Pending keys" value={summary.pendingLegacyKeys} />
                  </View>
                ) : null}

                <View
                  style={[
                    styles.assignCard,
                    {
                      borderColor: colors.border,
                      borderRadius: radii.md,
                      backgroundColor: colors.surface,
                      padding: spacing.md,
                      gap: spacing.sm,
                    },
                  ]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.smallStrong, { color: colors.text }]}>
                      Assign old keys
                    </Text>
                    <Text style={[typography.small, { color: colors.textMuted }]}>
                      Optional. Leave empty to keep this key for later.
                    </Text>
                  </View>
                  <Pressable
                    onPress={startGlobalAssign}
                    style={[
                      styles.inlineButton,
                      { backgroundColor: colors.accentSoft, borderRadius: radii.sm },
                    ]}>
                    <Text style={[typography.small, { color: colors.accent, fontWeight: '600' }]}>
                      Choose singer
                    </Text>
                  </Pressable>
                </View>

                {duplicateCount > 0 ? (
                  <View style={{ gap: spacing.sm }}>
                    <InlineNotice tone="warning" icon="copy-outline">
                      {duplicateCount} songs already exist with the same title and artist. This import
                      creates new copies and does not replace your existing songs. Their old keys are
                      kept with the new copies.
                    </InlineNotice>
                    <Pressable
                      onPress={() => setDuplicateAcknowledged((value) => !value)}
                      style={[styles.ackRow, { gap: spacing.sm }]}>
                      <Ionicons
                        name={duplicateAcknowledged ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={duplicateAcknowledged ? colors.accent : colors.textMuted}
                      />
                      <Text style={[typography.small, { color: colors.text }]}>
                        Import matched songs as new records
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                <View style={[styles.filters, { gap: spacing.sm }]}>
                  {(
                    [
                      ['all', 'All songs'],
                      ['review', 'Needs review'],
                    ] as const
                  ).map(([value, label]) => {
                    const active = filter === value;
                    return (
                      <Pressable
                        key={value}
                        onPress={() => setFilter(value)}
                        style={[
                          styles.filterChip,
                          {
                            borderColor: active ? colors.primary : colors.border,
                            backgroundColor: active ? colors.primary : 'transparent',
                            borderRadius: 999,
                            paddingHorizontal: spacing.md,
                            paddingVertical: 6,
                          },
                        ]}>
                        <Text
                          style={[
                            typography.small,
                            {
                              color: active ? colors.onPrimary : colors.textMuted,
                              fontWeight: '600',
                            },
                          ]}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            }
            renderItem={({ item }) => {
              const needsReview =
                item.confidence === 'needs_review' && !item.reviewConfirmed;
              return (
              <Pressable
                onPress={() => setReviewRow(item.rowNumber)}
                style={({ pressed }) => [
                  styles.planRow,
                  {
                    borderColor: needsReview ? colors.danger : colors.border,
                    backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    gap: spacing.sm,
                  },
                ]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text numberOfLines={1} style={[typography.bodyStrong, { color: colors.text }]}>
                    {item.title}
                  </Text>
                  <Text numberOfLines={1} style={[typography.small, { color: colors.textMuted }]}>
                    {item.artist || 'Unknown artist'} · {item.legacyCurrentKey} →{' '}
                    {item.targetOriginalKey}
                  </Text>
                  <Text style={[typography.small, { color: colors.textSubtle }]}>
                    {needsReview ? 'Needs review' : 'Ready'}
                    {item.sourceKeyCorrected ? ` · source corrected to ${item.sourceKey}` : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text
                    style={[
                      typography.caption,
                      {
                        color: needsReview ? colors.danger : colors.accent,
                      },
                    ]}>
                    {needsReview ? 'NEEDS REVIEW' : 'READY'}
                  </Text>
                  <Text style={[typography.small, { color: colors.textSubtle }]}>
                    {item.assignmentSingerId == null
                      ? 'Unassigned'
                      : `→ ${activeSingers.find((s) => s.id === item.assignmentSingerId)?.name ?? 'singer'}`}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={colors.textSubtle} />
              </Pressable>
              );
            }}
          />

          <View
            style={[
              styles.bottomBar,
              {
                backgroundColor: colors.tabBar,
                borderTopColor: colors.border,
                paddingBottom: Math.max(insets.bottom, 12),
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.md,
                gap: spacing.sm,
              },
            ]}>
            {importing ? (
              <View style={{ gap: 6 }}>
                <Text style={[typography.small, { color: colors.textMuted }]}>
                  Importing {Math.round(progress * 100)}% — do not close the app
                </Text>
                <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${Math.max(2, progress * 100)}%`,
                        backgroundColor: colors.accent,
                      },
                    ]}
                  />
                </View>
              </View>
            ) : (
              <PrimaryButton
                label={importLabel}
                icon="checkmark-circle-outline"
                onPress={runImport}
                disabled={!canImport}
              />
            )}
          </View>
        </>
      )}

      {sheets}
    </Screen>
  );
}

function ReviewPane({
  plan,
  activeSingers,
  onBack,
  onSourceKey,
  onAssignmentSinger,
  onAssignmentKey,
  onConfirm,
}: {
  plan: MigrationRowPlan;
  activeSingers: Singer[];
  onBack: () => void;
  onSourceKey: () => void;
  onAssignmentSinger: () => void;
  onAssignmentKey: () => void;
  onConfirm: () => void;
}) {
  const { colors, spacing, typography, radii } = useTheme();
  const sections = [
    ['Intro', plan.sectionsBefore.intro, plan.sectionsAfter.intro],
    ['Verse', plan.sectionsBefore.verse, plan.sectionsAfter.verse],
    ['Pre-chorus', plan.sectionsBefore.preChorus, plan.sectionsAfter.preChorus],
    ['Chorus', plan.sectionsBefore.chorus, plan.sectionsAfter.chorus],
    ['Instrumental', plan.sectionsBefore.instrumental, plan.sectionsAfter.instrumental],
    ['Bridge', plan.sectionsBefore.bridge, plan.sectionsAfter.bridge],
    ['Outro', plan.sectionsBefore.outro, plan.sectionsAfter.outro],
  ].filter(([, before, after]) => before.trim() || after.trim());

  return (
    <Screen>
      <ScreenHeader
        title={plan.title}
        subtitle={plan.artist || 'Migration review'}
        onBack={onBack}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.lg,
        }}>
        <View
          style={[
            styles.reviewKeyCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.md,
              padding: spacing.lg,
              gap: spacing.md,
            },
          ]}>
          <ReviewLine label="Legacy Current Key" value={plan.legacyCurrentKey} />
          <ReviewLine label="Original Key" value={plan.targetOriginalKey} />
          <Pressable
            onPress={onSourceKey}
            style={[
              styles.reviewAction,
              { borderColor: colors.borderStrong, borderRadius: radii.sm },
            ]}>
            <Text style={[typography.small, { color: colors.textMuted }]}>
              Key used for the chords
            </Text>
            <Text style={[typography.bodyStrong, { color: colors.accent }]}>
              {plan.sourceKey}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSubtle} />
          </Pressable>
          {plan.sourceKeyCorrected ? (
            <InlineNotice icon="git-compare-outline">
              Chords will be read in {plan.sourceKey}. The old current key ({plan.legacyCurrentKey})
              is still kept.
            </InlineNotice>
          ) : null}
          <Text style={[typography.small, { color: colors.textMuted }]}>
            {plan.confidence === 'needs_review' && !plan.reviewConfirmed ? 'Needs review' : 'Ready'} ·{' '}
            {plan.recognizedChordCount} chord notes ·{' '}
            {Math.round(plan.fit * 100)}% fit in {plan.sourceKey}
            {plan.bestKey !== plan.sourceKey
              ? ` · best alternate ${plan.bestKey} (${Math.round(plan.bestFit * 100)}%)`
              : ''}
          </Text>
          {plan.confidence === 'needs_review' && !plan.reviewConfirmed ? (
            <InlineNotice tone="danger" icon="alert-circle-outline">
              Check this song before importing. If the converted chords look wrong, change the
              key used for the chords, then confirm.
            </InlineNotice>
          ) : null}
        </View>

        <View
          style={[
            styles.reviewKeyCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.md,
              padding: spacing.lg,
              gap: spacing.md,
            },
          ]}>
          <SectionLabel>Singer and key</SectionLabel>
          <Pressable onPress={onAssignmentSinger} style={[styles.reviewAction, { borderColor: colors.borderStrong, borderRadius: radii.sm }]}>
            <Text style={[typography.small, { color: colors.textMuted }]}>Singer</Text>
            <Text style={[typography.bodyStrong, { color: colors.text, flex: 1, textAlign: 'right' }]}>
              {plan.assignmentSingerId == null
                ? 'Unassigned'
                : activeSingers.find((singer) => singer.id === plan.assignmentSingerId)?.name ??
                  'Singer'}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSubtle} />
          </Pressable>
          {plan.assignmentSingerId != null ? (
            <Pressable onPress={onAssignmentKey} style={[styles.reviewAction, { borderColor: colors.borderStrong, borderRadius: radii.sm }]}>
              <Text style={[typography.small, { color: colors.textMuted }]}>Saved singer key</Text>
              <Text style={[typography.bodyStrong, { color: colors.accent, flex: 1, textAlign: 'right' }]}>
                {plan.assignmentKey ?? plan.legacyCurrentKey}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textSubtle} />
            </Pressable>
          ) : null}
          <Text style={[typography.small, { color: colors.textMuted }]}>
            You can leave the singer empty. The old key is still kept and can be assigned later
            from Legacy keys to assign.
          </Text>
        </View>

        <View style={{ gap: spacing.md }}>
          <SectionLabel>Conversion preview</SectionLabel>
          {sections.length === 0 ? (
            <InlineNotice icon="document-outline">
              This song has no chords. Only its details and old key will be imported.
            </InlineNotice>
          ) : (
            sections.map(([label, before, after]) => (
              <View
                key={label}
                style={[
                  styles.previewSection,
                  {
                    borderColor: colors.border,
                    borderRadius: radii.md,
                    backgroundColor: colors.surface,
                    padding: spacing.md,
                    gap: spacing.sm,
                  },
                ]}>
                <Text style={[typography.caption, { color: colors.textMuted, textTransform: 'uppercase' }]}>
                  {label}
                </Text>
                <Text style={[typography.caption, { color: colors.textSubtle }]}>SOURCE</Text>
                <ChordChart text={before} chartKey={plan.sourceKey} />
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <Text style={[typography.caption, { color: colors.textSubtle }]}>CONVERTED</Text>
                <ChordChart text={after} chartKey={plan.targetOriginalKey} />
              </View>
            ))
          )}
        </View>

        {plan.confidence === 'needs_review' && !plan.reviewConfirmed ? (
          <PrimaryButton label="Looks right — continue" onPress={onConfirm} />
        ) : plan.reviewConfirmed ? (
          <InlineNotice icon="checkmark-circle-outline">
            Review confirmed for this song.
          </InlineNotice>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function ReviewLine({ label, value }: { label: string; value: string }) {
  const { colors, typography } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={[typography.small, { color: colors.textMuted, flex: 1 }]}>{label}</Text>
      <Text style={[typography.bodyStrong, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

function SummaryStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: 'danger';
}) {
  const { colors, typography } = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 58 }}>
      <Text style={[typography.caption, { color: colors.textSubtle }]}>{label.toUpperCase()}</Text>
      <Text
        style={[
          typography.heading,
          { color: tone === 'danger' ? colors.danger : colors.text },
        ]}>
        {value}
      </Text>
    </View>
  );
}

function MigrationStep({ number, title, body }: { number: string; title: string; body: string }) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md }}>
      <View
        style={[
          styles.stepNumber,
          { backgroundColor: colors.accentSoft, borderRadius: 999 },
        ]}>
        <Text style={[typography.caption, { color: colors.accent }]}>{number}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.smallStrong, { color: colors.text }]}>{title}</Text>
        <Text style={[typography.small, { color: colors.textMuted }]}>{body}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    marginTop: 4,
  },
  stepNumber: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  summary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderWidth: StyleSheet.hairlineWidth,
  },
  assignCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  inlineButton: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  ackRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  filterChip: {
    borderWidth: 1,
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    borderRadius: 999,
  },
  reviewKeyCard: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  reviewAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  previewSection: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 2,
  },
});
