// The phone's text to speech over a port, cut down from Automatos Go's phone voice
// (src/voice/speech/speaker-core.ts): speaker.ts binds it to expo-speech, the tests to a spy. Pure.
//   One utterance is in the engine at a time, the rest wait here, so a line that has waited longer
//   than CUE_LATE_MS past its moment is dropped instead of being said late.
//   stop() cuts the utterance in the middle of a word and forgets the waiting ones; the callbacks of
//   what it cut are ignored. A line's `said` is called only when it was heard to its end.
//   The phone's voices are read once per launch, and afresh for Settings' list.

import { z } from 'zod';

import { logger } from '../lib/logger';
import { CUE_LATE_MS, SPEECH_PITCH } from './config';
import { resolveVoice, voiceChoices, type VoiceChoice } from './voice-choices';
import type { SpeechVoice, VoicePlatform } from './voice-pick';

/** One thing to say, and the moment it was due. */
export type Line = Readonly<{ text: string; due: number; said?: () => void }>;

export type SpeakAs = Readonly<{ language: string; voice?: string; rate: number }>;

/** The expo-speech options each utterance is spoken with. */
export type SpeakRequest = Readonly<{
  language: string;
  voice?: string;
  rate: number;
  pitch: number;
  useApplicationAudioSession: boolean;
  onDone: () => void;
  onStopped: () => void;
  onError: (error: Error) => void;
}>;

export type SpeechPort = Readonly<{
  speak: (text: string, request: SpeakRequest) => void;
  stop: () => Promise<void>;
  getVoices: () => Promise<unknown>;
}>;

export type Speaker = Readonly<{
  voiceFor: (locale: string, saved: string | null) => Promise<string | undefined>;
  choicesFor: (locale: string) => Promise<readonly VoiceChoice[]>;
  say: (lines: readonly Line[], as: SpeakAs) => void;
  stop: () => void;
}>;

const VoiceSchema = z.object({
  identifier: z.string(),
  name: z.string(),
  quality: z.string(),
  language: z.string(),
});

/** Each voice parsed on its own: one that does not parse is dropped. */
function parseVoices(payload: unknown): readonly SpeechVoice[] {
  if (!Array.isArray(payload)) return [];
  return payload.flatMap((entry: unknown) => {
    const parsed = VoiceSchema.safeParse(entry);
    return parsed.success ? [Object.freeze(parsed.data)] : [];
  });
}

/** The phone's voices, read once per launch; a failed read is tried again next time. */
function voiceCache(port: SpeechPort) {
  let list: Promise<readonly SpeechVoice[]> | null = null;
  const read = async (): Promise<readonly SpeechVoice[]> => {
    try {
      return parseVoices(await port.getVoices());
    } catch (error) {
      logger.warn('[voice] the voices did not load', error);
      list = null;
      return [];
    }
  };
  return {
    get: () => (list ??= read()),
    refresh: () => (list = read()),
  };
}

/** Android's engine takes a language alone: given 'en-GB' as one word it falls back to its own. */
const languageFor = (language: string, platform: VoicePlatform) =>
  platform === 'android' ? (language.split('-')[0] ?? language) : language;

type Waiting = Readonly<{ line: Line; as: SpeakAs }>;

function requestOf(as: SpeakAs, platform: VoicePlatform, ended: (heard: boolean) => void) {
  return {
    language: languageFor(as.language, platform),
    ...(as.voice === undefined ? {} : { voice: as.voice }),
    rate: as.rate,
    pitch: SPEECH_PITCH,
    // iOS: a session of the system's own for speech, which lowers other sound while it speaks
    useApplicationAudioSession: false,
    onDone: () => ended(true),
    onStopped: () => ended(false),
    onError: (error: Error) => {
      logger.warn('[voice] an utterance failed', error);
      ended(false);
    },
  };
}

type Port = Readonly<{ port: SpeechPort; platform: VoicePlatform; now: () => number }>;

/** The lines waiting and the one in the engine. */
function createQueue({ port, platform, now }: Port) {
  let waiting: readonly Waiting[] = [];
  let busy = false;
  let run = 0;

  function next(): void {
    while (!busy && waiting.length > 0) {
      const [first, ...rest] = waiting as readonly [Waiting, ...Waiting[]];
      waiting = rest;
      if (now() - first.line.due <= CUE_LATE_MS) hand(first);
    }
  }

  function hand({ line, as }: Waiting): void {
    const mine = run;
    const ended = (heard: boolean): void => {
      if (mine !== run || !busy) return;
      busy = false;
      if (heard) line.said?.();
      next();
    };
    busy = true;
    try {
      port.speak(line.text, requestOf(as, platform, ended));
    } catch (error) {
      logger.warn('[voice] an utterance was not queued', error);
      busy = false;
    }
  }

  return {
    say: (lines: readonly Line[], as: SpeakAs): void => {
      waiting = [...waiting, ...lines.map((line) => ({ line, as }))];
      next();
    },
    stop: (): void => {
      const speaking = busy;
      waiting = [];
      busy = false;
      run += 1;
      // nothing in the engine, nothing to ask of it (on Android, asking would start it)
      if (speaking) {
        port.stop().catch((error: unknown) => logger.warn('[voice] speech did not stop', error));
      }
    },
  };
}

export function createSpeaker(
  port: SpeechPort,
  platform: VoicePlatform,
  now: () => number,
): Speaker {
  const voices = voiceCache(port);
  const queue = createQueue({ port, platform, now });
  return Object.freeze({
    voiceFor: async (locale: string, saved: string | null) =>
      resolveVoice(await voices.get(), locale, platform, saved),
    choicesFor: async (locale: string) => voiceChoices(await voices.refresh(), locale, platform),
    say: queue.say,
    stop: queue.stop,
  });
}
