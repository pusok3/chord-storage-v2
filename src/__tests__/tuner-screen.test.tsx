/* eslint-disable @typescript-eslint/no-require-imports */
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import TunerScreen from '@/app/(tabs)/tuner';
import { lightColors } from '@/theme/tokens';
import { ThemeProvider } from '@/theme/ThemeProvider';

const mockAudio: {
  options: { onBuffer?: (buffer: unknown) => void } | null;
  stream: unknown;
} = { options: null, stream: null };

jest.mock('expo-audio', () => {
  const React = require('react');
  return {
    getRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
    requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
    setAudioModeAsync: jest.fn(async () => undefined),
    useAudioStream: (options: { onBuffer?: (buffer: unknown) => void }) => {
      mockAudio.options = options;
      const [isStreaming, setIsStreaming] = React.useState(false);
      const stream = React.useMemo(() => {
        const value = {
          isStreaming: false,
          start: async () => {
            value.isStreaming = true;
            setIsStreaming(true);
          },
          stop: () => {
            value.isStreaming = false;
            setIsStreaming(false);
          },
        };
        return value;
      }, []);
      mockAudio.stream = stream;
      return { stream, isStreaming };
    },
  };
});

jest.mock('expo-router', () => {
  const React = require('react');
  return {
    useFocusEffect: (callback: () => (() => void) | undefined) => {
      React.useEffect(() => callback(), [callback]);
    },
  };
});

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View };
});

jest.mock('expo-navigation-bar', () => ({ setStyle: jest.fn() }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));

function guitarTone(frequency: number) {
  const sampleRate = 48000;
  const samples = new Float32Array(4096);
  for (let index = 0; index < samples.length; index += 1) {
    const time = index / sampleRate;
    samples[index] =
      0.28 * Math.sin(2 * Math.PI * frequency * time) +
      0.08 * Math.sin(4 * Math.PI * frequency * time);
  }
  return { data: samples.buffer, sampleRate, channels: 1, timestamp: 0 };
}


async function renderAndStartTuner() {
  await render(
    <ThemeProvider mode="light">
      <TunerScreen />
    </ThemeProvider>,
  );
  await act(async () => {
    fireEvent.press(screen.getByText('Start tuner'));
  });
  await waitFor(() => expect(screen.getByText('Stop tuner')).toBeTruthy());
}

afterEach(cleanup);

describe('Tuner screen', () => {
  it('shows the green in-tune state for a detected low E', async () => {
    await renderAndStartTuner();

    await act(async () => {
      mockAudio.options?.onBuffer?.(guitarTone(82.4069));
    });

    await waitFor(() => expect(screen.getAllByText('In tune').length).toBeGreaterThan(0));
    const circle = screen.getByTestId('tuner-note-circle');
    expect(StyleSheet.flatten(circle.props.style).backgroundColor).toBe(
      lightColors.success,
    );
    expect(screen.getAllByText('E').length).toBeGreaterThan(0);
    expect(screen.getByText('82.4 Hz')).toBeTruthy();
  });

  it('shows a sharp note as Tune down', async () => {
    await renderAndStartTuner();
    await act(async () => {
      mockAudio.options?.onBuffer?.(guitarTone(84));
    });
    await waitFor(() => expect(screen.getAllByText('Tune down').length).toBeGreaterThan(0));
    const circle = screen.getByTestId('tuner-note-circle');
    expect(StyleSheet.flatten(circle.props.style).backgroundColor).not.toBe(
      lightColors.success,
    );
  });

  it('shows a flat note as Tune up', async () => {
    await renderAndStartTuner();
    await act(async () => {
      mockAudio.options?.onBuffer?.(guitarTone(81));
    });
    await waitFor(() => expect(screen.getAllByText('Tune up').length).toBeGreaterThan(0));
  });
});
