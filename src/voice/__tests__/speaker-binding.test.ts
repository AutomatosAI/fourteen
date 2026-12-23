// speaker.ts binds expo-speech, and is the only file that imports it.

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({
  platform: { OS: 'ios' as string },
  speech: {
    speak: vi.fn(),
    stop: vi.fn(async () => undefined),
    getAvailableVoicesAsync: vi.fn(async () => []),
  },
}));
vi.mock('expo-speech', () => native.speech);
vi.mock('react-native', () => ({ Platform: native.platform }));

const { speaker } = await import('../speaker');

const SRC = path.join(__dirname, '..', '..');
/** Reading every source file outgrows vitest's 5 s on a busy machine, as the release audits do. */
const WHOLE_TREE_MS = 30_000;

function sources(folder: string): readonly string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const at = path.join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(at);
    return /\.tsx?$/.test(entry.name) ? [at] : [];
  });
}

beforeEach(() => vi.clearAllMocks());

describe('the phone’s voice', () => {
  it('speaks and stops through expo-speech', () => {
    speaker.say([{ text: 'Squats. 12.', due: Date.now() }], { language: 'en-GB', rate: 0.9 });
    expect(native.speech.speak).toHaveBeenCalledWith(
      'Squats. 12.',
      expect.objectContaining({
        language: 'en-GB',
        rate: 0.9,
        useApplicationAudioSession: false,
      }),
    );
    speaker.stop();
    expect(native.speech.stop).toHaveBeenCalledTimes(1);
  });

  it('is imported by one file, and nothing listens', { timeout: WHOLE_TREE_MS }, () => {
    const importing = sources(SRC).filter((file) =>
      /from 'expo-speech'/.test(readFileSync(file, 'utf8')),
    );
    expect(importing.map((file) => path.relative(SRC, file))).toEqual(['voice/speaker.ts']);
    const own = [...sources(path.join(SRC, 'voice')), ...sources(path.join(SRC, 'workouts/voice'))];
    for (const file of own) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/speech-recognition|expo-audio|fetch\(/);
    }
  });
});
