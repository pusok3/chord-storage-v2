import Ionicons from '@expo/vector-icons/Ionicons';
import {
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioStream,
  type AudioStreamBuffer,
} from 'expo-audio';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { InlineNotice, PrimaryButton, Screen, SecondaryButton, SectionLabel } from '@/components/ui';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import {
  GUITAR_STRINGS,
  detectPitch,
  medianFrequency,
  readingFromFrequency,
  type PitchReading,
} from '@/domain/music/tuner';
import { useTheme } from '@/theme/ThemeProvider';

const SAMPLE_RATE = 48000;
const ROLLING_SAMPLES = 8192;
const ANALYSIS_INTERVAL_MS = 90;
const SILENCE_RESET_MS = 800;

export default function TunerScreen() {
  const { colors, spacing, typography, radii } = useTheme();
  const [reading, setReading] = useState<PitchReading | null>(null);
  const [starting, setStarting] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rollingRef = useRef<Float32Array>(new Float32Array(0));
  const lastAnalysisRef = useRef(0);
  const lastValidRef = useRef(0);
  const recentFrequenciesRef = useRef<number[]>([]);
  const shouldStreamRef = useRef(false);
  const permissionFlowRef = useRef(false);

  const resetAnalysis = useCallback(() => {
    rollingRef.current = new Float32Array(0);
    lastAnalysisRef.current = 0;
    lastValidRef.current = 0;
    recentFrequenciesRef.current = [];
    setReading(null);
  }, []);

  const onBuffer = useCallback((buffer: AudioStreamBuffer) => {
    const interleaved = new Float32Array(buffer.data);
    let mono: Float32Array;
    if (buffer.channels > 1) {
      const length = Math.floor(interleaved.length / buffer.channels);
      mono = new Float32Array(length);
      for (let index = 0; index < length; index += 1) {
        let sum = 0;
        for (let channel = 0; channel < buffer.channels; channel += 1) {
          sum += interleaved[index * buffer.channels + channel];
        }
        mono[index] = sum / buffer.channels;
      }
    } else {
      mono = interleaved;
    }

    const prior = rollingRef.current;
    const combined = new Float32Array(prior.length + mono.length);
    combined.set(prior);
    combined.set(mono, prior.length);
    rollingRef.current =
      combined.length > ROLLING_SAMPLES
        ? combined.slice(combined.length - ROLLING_SAMPLES)
        : combined;

    const now = Date.now();
    if (now - lastAnalysisRef.current < ANALYSIS_INTERVAL_MS) return;
    lastAnalysisRef.current = now;
    if (rollingRef.current.length < 1536) return;
    const window = rollingRef.current.slice(-4096);
    const frequency = detectPitch(window, buffer.sampleRate);
    if (frequency == null) {
      if (lastValidRef.current > 0 && now - lastValidRef.current > SILENCE_RESET_MS) {
        recentFrequenciesRef.current = [];
        lastValidRef.current = 0;
        setReading(null);
      }
      return;
    }

    const recent = recentFrequenciesRef.current;
    recent.push(frequency);
    if (recent.length > 3) recent.shift();
    const smoothed = medianFrequency(recent);
    if (smoothed == null) return;
    lastValidRef.current = now;
    setReading(readingFromFrequency(smoothed, 1));
  }, []);

  const { stream, isStreaming } = useAudioStream({
    sampleRate: SAMPLE_RATE,
    channels: 1,
    encoding: 'float32',
    onBuffer,
  });

  const start = async () => {
    setStarting(true);
    setError(null);
    setPermissionDenied(false);
    resetAnalysis();
    shouldStreamRef.current = true;
    permissionFlowRef.current = true;
    try {
      let permission = await getRecordingPermissionsAsync();
      if (!permission.granted) permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        shouldStreamRef.current = false;
        setPermissionDenied(true);
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: 'mixWithOthers',
      });
      if (!shouldStreamRef.current) return;
      await stream.start();
    } catch (startError) {
      shouldStreamRef.current = false;
      setError(
        startError instanceof Error ? startError.message : String(startError),
      );
      try {
        stream.stop();
      } catch {
        // Nothing else to clean up.
      }
    } finally {
      permissionFlowRef.current = false;
      setStarting(false);
    }
  };

  const stop = useCallback(() => {
    shouldStreamRef.current = false;
    try {
      stream.stop();
    } catch {
      // The native stream may already be released.
    }
    resetAnalysis();
    setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
  }, [resetAnalysis, stream]);

  useFocusEffect(
    useCallback(
      () => () => {
        stop();
      },
      [stop],
    ),
  );

  useHardwareBack(() => {
    if (isStreaming || starting) {
      stop();
      return true;
    }
    router.navigate('/');
    return true;
  });

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      // The Android permission dialog briefly backgrounds the activity. Do not
      // cancel the pending start until the user has answered the prompt.
      if (state !== 'active' && !permissionFlowRef.current) stop();
    });
    return () => subscription.remove();
  }, [stop]);

  const running = isStreaming;
  const inTune = reading?.inTune ?? false;
  const noteBackground = inTune
    ? colors.success
    : reading
      ? colors.primary
      : colors.surfaceMuted;
  const noteColor = inTune
    ? colors.onSuccess
    : reading
      ? colors.onPrimary
      : colors.textSubtle;
  const cents = reading?.cents ?? 0;
  const direction = !reading
    ? null
    : inTune
      ? { label: 'In tune', icon: 'checkmark-circle' as const, color: colors.success }
      : cents < 0
        ? { label: 'Tune up', icon: 'arrow-up-circle' as const, color: colors.accent }
        : { label: 'Tune down', icon: 'arrow-down-circle' as const, color: colors.accent };

  const openSettings = () => {
    Linking.openSettings().catch(() => undefined);
  };

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.lg,
        }}>
        <View style={{ paddingTop: 8, gap: 4 }}>
          <Text style={[typography.caption, { color: colors.textMuted }]}>LISTEN &amp; TUNE</Text>
          <Text style={[typography.display, { color: colors.text }]}>Guitar tuner</Text>
        </View>

        <View
          style={[
            styles.tunerCard,
            {
              backgroundColor: inTune ? colors.successSoft : colors.surface,
              borderColor: inTune ? colors.success : colors.border,
              borderRadius: radii.xl,
              padding: spacing.xl,
              gap: spacing.lg,
            },
          ]}>
          <View style={[styles.statusRow, { gap: spacing.sm }]}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: running ? colors.success : colors.textSubtle },
              ]}
            />
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              {running ? 'LISTENING' : 'TUNER STOPPED'}
            </Text>
            <View style={{ flex: 1 }} />
            <Text style={[typography.small, { color: colors.textSubtle }]}>
              {reading ? `${reading.frequency.toFixed(1)} Hz` : 'Chromatic'}
            </Text>
          </View>

          <View style={{ alignItems: 'center', gap: spacing.xs }}>
            <View
              testID="tuner-note-circle"
              style={[
                styles.noteCircle,
                {
                  backgroundColor: noteBackground,
                  borderColor: inTune ? colors.success : colors.border,
                },
              ]}>
              <View style={styles.noteLine}>
                <Text
                  style={[
                    typography.display,
                    styles.noteText,
                    { color: noteColor },
                  ]}>
                  {reading?.noteName ?? '—'}
                </Text>
                {reading ? (
                  <Text
                    style={[
                      typography.title,
                      styles.octaveText,
                      { color: noteColor },
                    ]}>
                    {reading.octave}
                  </Text>
                ) : null}
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {reading && direction ? (
                <Ionicons name={direction.icon} size={18} color={direction.color} />
              ) : null}
              <Text style={[typography.small, { color: colors.textMuted }]}>
                {!running
                  ? 'Start the tuner to hear your instrument.'
                  : reading
                    ? direction?.label ?? 'Listening…'
                    : 'Listening… play a note close to your phone.'}
              </Text>
            </View>
          </View>

          <CentsMeter cents={cents} active={!!reading} inTune={inTune} />

        </View>

        <View style={{ gap: spacing.sm }}>
          <SectionLabel>Standard tuning</SectionLabel>
          <View style={[styles.stringsRow, { gap: spacing.sm }]}>
            {GUITAR_STRINGS.map((string) => {
              const active = reading?.stringId === string.id;
              const hit = active && inTune;
              return (
                <View
                  key={string.id}
                  style={[
                    styles.stringChip,
                    {
                      backgroundColor: hit
                        ? colors.successSoft
                        : active
                          ? colors.accentSoft
                          : colors.surface,
                      borderColor: hit
                        ? colors.success
                        : active
                          ? colors.accent
                          : colors.border,
                      borderRadius: radii.md,
                      paddingVertical: spacing.sm,
                    },
                  ]}>
                  <Text
                    style={[
                      typography.bodyStrong,
                      {
                        fontSize: 18,
                        color: hit
                          ? colors.success
                          : active
                            ? colors.accent
                            : colors.text,
                      },
                    ]}>
                    {string.label}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {permissionDenied ? (
          <InlineNotice tone="danger" icon="mic-off-outline">
            Microphone access is off. Allow it in Android settings to use the tuner.
          </InlineNotice>
        ) : null}
        {permissionDenied ? (
          <SecondaryButton label="Open settings" onPress={openSettings} icon="settings-outline" />
        ) : null}
        {error ? (
          <InlineNotice tone="danger" icon="alert-circle-outline">
            {error}
          </InlineNotice>
        ) : null}

        {running ? (
          <SecondaryButton label="Stop tuner" onPress={stop} icon="stop-circle-outline" />
        ) : (
          <PrimaryButton
            label={starting ? 'Starting…' : 'Start tuner'}
            onPress={start}
            loading={starting}
            icon="mic-outline"
          />
        )}

        {running && !reading ? (
          <View style={[styles.hintRow, { gap: spacing.sm }]}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={[typography.small, { color: colors.textMuted, flex: 1 }]}>
              Listening for a clear pitch. Play one note at a time.
            </Text>
          </View>
        ) : null}

        <Text style={[typography.small, { color: colors.textSubtle }]}>
            Play a note and tune toward the green. Standard guitar tuning · A4 = 440 Hz.
        </Text>
      </ScrollView>
    </Screen>
  );
}

function CentsMeter({
  cents,
  active,
  inTune,
}: {
  cents: number;
  active: boolean;
  inTune: boolean;
}) {
  const { colors, spacing, typography } = useTheme();
  const clamped = Math.max(-50, Math.min(50, cents));
  const markerPercent = active ? Math.max(4, Math.min(96, clamped + 50)) : 50;
  return (
    <View style={{ gap: spacing.xs }}>
      <View
        style={[
          styles.meterTrack,
          {
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.border,
            borderRadius: 999,
          },
        ]}>
        <View
          style={[
            styles.meterSafe,
            { backgroundColor: inTune ? colors.success : colors.successSoft },
          ]}
        />
        <View style={[styles.meterCenter, { backgroundColor: colors.borderStrong }]} />
        {active ? (
          <View
            style={[
              styles.meterMarker,
              {
                left: `${markerPercent}%`,
                backgroundColor: inTune ? colors.success : colors.primary,
                borderColor: colors.surface,
              },
            ]}
          />
        ) : null}
      </View>
      <View style={styles.meterLabels}>
        <Text style={[typography.caption, { color: colors.textSubtle }]}>−50</Text>
        <Text style={[typography.caption, { color: colors.textSubtle }]}>0</Text>
        <Text style={[typography.caption, { color: colors.textSubtle }]}>+50</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tunerCard: {
    borderWidth: 1,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  noteCircle: {
    width: 174,
    height: 174,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  noteText: {
    fontSize: 66,
    lineHeight: 72,
    letterSpacing: -2,
  },
  octaveText: {
    marginTop: 8,
    marginLeft: 2,
    opacity: 0.74,
    fontSize: 22,
    lineHeight: 26,
  },
  meterTrack: {
    height: 14,
    borderWidth: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  meterSafe: {
    position: 'absolute',
    left: '45%',
    width: '10%',
    top: 0,
    bottom: 0,
    opacity: 0.45,
  },
  meterCenter: {
    position: 'absolute',
    left: '50%',
    width: StyleSheet.hairlineWidth,
    top: 0,
    bottom: 0,
    opacity: 0.8,
  },
  meterMarker: {
    position: 'absolute',
    top: 1,
    bottom: 1,
    width: 10,
    marginLeft: -5,
    borderRadius: 999,
    borderWidth: 1,
  },
  meterLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 1,
  },
  stringsRow: {
    flexDirection: 'row',
  },
  stringChip: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
