// The voice as this phone keeps it (PRD-009 US-905): on or off, which voice and how fast. Off until
// the person turns it on. Kept in the encrypted store (setting-store.ts), so it goes with everything
// else of theirs when they leave (src/session/leave.ts); never sent. Anything the parser cannot read
// is the default. Pure.

import { z } from 'zod';

import { clampValue, sliderRange } from '../ui/slider-model';
import { SPEECH_RATE, SPEECH_RATE_LIMITS } from './config';

export const VOICE_STORAGE_KEY = 'fourteen.voice';

export type VoiceSetting = Readonly<{
  /** Whether the voice speaks in a workout. */
  on: boolean;
  /** The chosen voice's identifier (expo-speech's); null for Automatic. */
  voice: string | null;
  rate: number;
}>;

export const DEFAULT_VOICE_SETTING: VoiceSetting = Object.freeze({
  on: false,
  voice: null,
  rate: SPEECH_RATE,
});

const VERSION = 1;
/** Longer than any voice identifier the phones report. */
const IDENTIFIER_MOST = 256;
/** Kept to two places, so three steps of 0.05 from 0.8 is 0.95 exactly. */
const PLACES = 100;

const StoredSchema = z.object({
  v: z.literal(VERSION),
  on: z.boolean(),
  voice: z.string().max(IDENTIFIER_MOST).nullable(),
  rate: z.number().finite(),
});

/** The nearest whole step of the speed, inside its range. */
export function settleRate(rate: number): number {
  return Math.round(clampValue(rate, sliderRange(SPEECH_RATE_LIMITS)) * PLACES) / PLACES;
}

/** The setting with its speed in range and a blank voice as Automatic. */
export function settleSetting({ on, voice, rate }: VoiceSetting): VoiceSetting {
  return Object.freeze({ on, voice: voice?.trim() || null, rate: settleRate(rate) });
}

export function serialiseVoiceSetting(setting: VoiceSetting): string {
  return JSON.stringify({ v: VERSION, ...settleSetting(setting) });
}

function parsedJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

/** The stored string back to a setting; anything unreadable is the default: off. */
export function parseVoiceSetting(raw: unknown): VoiceSetting {
  if (typeof raw !== 'string') return DEFAULT_VOICE_SETTING;
  const read = StoredSchema.safeParse(parsedJson(raw));
  return read.success ? settleSetting(read.data) : DEFAULT_VOICE_SETTING;
}
