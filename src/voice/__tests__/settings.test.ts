// Settings' rows, the sample, the language and when the voice counts as on.

import { describe, expect, it, vi } from 'vitest';

import { englishLocale, FALLBACK_ENGLISH } from '../language';
import { voiceIsOn } from '../one-device';
import { createSample } from '../settings/sample';
import {
  accentOf,
  chosenName,
  shownSpeed,
  speedWords,
  voiceName,
  voiceRows,
} from '../settings/view-model';
import { VOICE_SETTINGS_COPY } from '../strings';
import { resolveVoice, voiceChoices } from '../voice-choices';

vi.mock('react-native', () => ({ AccessibilityInfo: {}, Platform: { OS: 'ios' } }));
vi.mock('../../storage/mmkv', () => ({ appStorage: () => ({}) }));

const voice = (identifier: string, language: string, quality = 'Default') => ({
  identifier,
  name: identifier.split('.').at(-1) ?? identifier,
  quality,
  language,
});
const VOICES = [
  voice('com.apple.voice.compact.en-US.Samantha', 'en-US'),
  voice('com.apple.voice.compact.en-GB.Daniel', 'en-GB'),
  voice('com.apple.voice.premium.en-US.Zoe', 'en-US'),
  voice('com.apple.eloquence.en-GB.Grandma', 'en-GB'),
  voice('com.apple.voice.compact.pt-PT.Joana', 'pt-PT'),
];

describe('the voices offered', () => {
  const choices = voiceChoices(VOICES, 'en-GB', 'ios');

  it('are Apple’s own English ones, the best first, after Automatic', () => {
    const rows = voiceRows(choices, null);
    expect(rows.map((row) => row.title)).toEqual(['Automatic', 'Zoe', 'Daniel', 'Samantha']);
    expect(rows[1]?.summary).toBe('Premium · English (US)');
    expect(rows.filter((row) => row.selected).map((row) => row.title)).toEqual(['Automatic']);
    expect(chosenName(rows)).toBe('Automatic');
  });

  it('mark the saved one, or Automatic when the phone has lost it', () => {
    const daniel = 'com.apple.voice.compact.en-GB.Daniel';
    expect(chosenName(voiceRows(choices, daniel))).toBe('Daniel');
    expect(chosenName(voiceRows(choices, 'com.apple.voice.gone'))).toBe('Automatic');
    expect(resolveVoice(VOICES, 'en-GB', 'ios', null)).toBe(daniel);
    expect(resolveVoice(VOICES, 'en-GB', 'ios', 'com.apple.voice.gone')).toBe(daniel);
  });

  it('are the ones on the phone on Android', () => {
    const android = [
      voice('en-gb-x-gbb-network', 'en-GB', 'Enhanced'),
      voice('en-gb-x-gbb-local', 'en-GB'),
    ];
    expect(resolveVoice(android, 'en-GB', 'android', null)).toBe('en-gb-x-gbb-local');
    expect(voiceName('en-gb-x-gbb-local')).toBe('Voice GBB (GB)');
    expect(voiceName('Ava (Premium)')).toBe('Ava');
    expect(accentOf('en')).toBe('English');
  });

  it('say the speed in figures and in words', () => {
    expect([shownSpeed(1), shownSpeed(0.9)]).toEqual(['Normal', '0.90×']);
    expect([speedWords(1), speedWords(0.9), speedWords(1.15)]).toEqual([
      'Normal',
      'Slower, 0.9 times',
      'Faster, 1.15 times',
    ]);
  });
});

describe('the sample', () => {
  const setUp = () => {
    const speaker = {
      voiceFor: vi.fn(async (_locale: string, saved: string | null) => saved ?? 'picked'),
      say: vi.fn(),
      stop: vi.fn(),
    };
    return { speaker, sample: createSample(speaker, () => 5) };
  };

  it('is said in the chosen voice at the chosen speed', async () => {
    const { speaker, sample } = setUp();
    await sample.play('en-GB', { on: false, voice: 'mine', rate: 1.1 });
    expect(speaker.say).toHaveBeenCalledWith([{ text: VOICE_SETTINGS_COPY.sampleLine, due: 5 }], {
      language: 'en-GB',
      voice: 'mine',
      rate: 1.1,
    });
  });

  it('is not said once stopped, and only the latest tap speaks', async () => {
    const { speaker, sample } = setUp();
    const stopped = sample.play('en-GB', { on: false, voice: null, rate: 1 });
    sample.stop();
    await stopped;
    expect(speaker.say).not.toHaveBeenCalled();
    await Promise.all([
      sample.play('en-GB', { on: false, voice: 'first', rate: 1 }),
      sample.play('en-GB', { on: false, voice: 'second', rate: 1 }),
    ]);
    expect(speaker.say).toHaveBeenCalledTimes(1);
  });
});

describe('the language and when the voice is on', () => {
  it('speaks the phone’s English, and British English for any other phone', () => {
    expect(englishLocale(() => 'en-AU')).toBe('en-AU');
    expect(englishLocale(() => 'en-Latn-US-u-ca-gregory')).toBe('en-US');
    expect(englishLocale(() => 'pt-PT')).toBe(FALLBACK_ENGLISH);
    expect(englishLocale(() => 'en')).toBe(FALLBACK_ENGLISH);
  });

  it('is on only when turned on and the phone has said no screen reader is', () => {
    const on = { on: true, voice: null, rate: 1 };
    expect(voiceIsOn(on, false)).toBe(true);
    expect(voiceIsOn(on, true)).toBe(false);
    expect(voiceIsOn(on, null)).toBe(false);
    expect(voiceIsOn({ ...on, on: false }, false)).toBe(false);
  });
});
