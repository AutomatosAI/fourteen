// Settings' rows and words for the voice, pure: Automatic, then the phone's voices, each with its
// quality and accent; and the speed in figures and in words.

import { VOICE_SETTINGS_COPY } from '../strings';
import type { VoiceChoice } from '../voice-choices';

const COPY = VOICE_SETTINGS_COPY;
const NORMAL = 1;

export type VoiceRow = Readonly<{
  key: string;
  title: string;
  summary: string;
  selected: boolean;
  /** What a tap saves: the voice's identifier, null for Automatic. */
  voice: string | null;
}>;

const TIER_IN_NAME = /\s*\((?:premium|enhanced)\)\s*$/i;
const CODED = /^[a-z]{2,3}-([a-z]{2,3})-x-([a-z0-9]+)-local$/i;
const REGION = /^[a-z]{2,3}[-_](?:[a-z]{4}[-_])?([a-z]{2}|\d{3})$/i;

/** iOS may say the quality in the name, which the row says already; Android names a voice by code. */
export function voiceName(name: string): string {
  const trimmed = name.trim();
  const coded = CODED.exec(trimmed);
  if (coded !== null) {
    const [, region = '', code = ''] = coded;
    return COPY.coded(code.toUpperCase(), region.toUpperCase());
  }
  return trimmed.replace(TIER_IN_NAME, '').trim() || trimmed;
}

export const accentOf = (language: string): string =>
  COPY.accent(REGION.exec(language)?.[1]?.toUpperCase() ?? null);

function rowOf(choice: VoiceChoice, saved: string | null, offered: boolean): VoiceRow {
  if (choice.kind === 'automatic') {
    const { automatic: title, automaticSummary: summary } = COPY;
    return Object.freeze({
      key: 'automatic',
      title,
      summary,
      selected: !offered,
      voice: null,
    });
  }
  return Object.freeze({
    key: choice.identifier,
    title: voiceName(choice.name),
    summary: `${COPY.tiers[choice.tier]} · ${accentOf(choice.language)}`,
    selected: choice.identifier === saved,
    voice: choice.identifier,
  });
}

/** One row per choice; exactly one is chosen. */
export function voiceRows(
  choices: readonly VoiceChoice[],
  saved: string | null,
): readonly VoiceRow[] {
  const offered = choices.some((choice) => choice.kind === 'voice' && choice.identifier === saved);
  return Object.freeze(choices.map((choice) => rowOf(choice, saved, offered)));
}

export const chosenName = (rows: readonly VoiceRow[]): string =>
  rows.find((row) => row.selected)?.title ?? COPY.automatic;

export const shownSpeed = (rate: number): string =>
  rate === NORMAL ? COPY.normal : COPY.shownSpeed(rate.toFixed(2));

/** The speed as a screen reader says it. */
export function speedWords(rate: number): string {
  if (rate === NORMAL) return COPY.normal;
  const times = String(Number(rate.toFixed(2)));
  return rate < NORMAL ? COPY.slower(times) : COPY.faster(times);
}
