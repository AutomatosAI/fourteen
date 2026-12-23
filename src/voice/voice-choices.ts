// The voices Settings offers and the one a workout speaks with, copied from Automatos Go's phone
// voice (src/voice/speech/voice-choices.ts): Automatic first, then every usable voice for the
// language, the best first, the phone's region first within a tier, then by name. A saved voice the
// phone no longer has falls back to Automatic without touching what is saved. Pure.

import {
  inRegion,
  languageVoices,
  pickVoice,
  TIER_RANK,
  voiceTier,
  type SpeechVoice,
  type VoicePlatform,
  type VoiceTier,
} from './voice-pick';

export type ListedVoice = Readonly<{
  kind: 'voice';
  identifier: string;
  name: string;
  tier: VoiceTier;
  language: string;
  inRegion: boolean;
}>;

export type VoiceChoice = Readonly<{ kind: 'automatic' }> | ListedVoice;

export const AUTOMATIC_VOICE: VoiceChoice = Object.freeze({ kind: 'automatic' });

function byTierRegionName(a: ListedVoice, b: ListedVoice): number {
  const tier = TIER_RANK[b.tier] - TIER_RANK[a.tier];
  if (tier !== 0) return tier;
  if (a.inRegion !== b.inRegion) return a.inRegion ? -1 : 1;
  return a.name.localeCompare(b.name) || a.identifier.localeCompare(b.identifier);
}

export function voiceChoices(
  voices: readonly SpeechVoice[],
  locale: string,
  platform: VoicePlatform,
): readonly VoiceChoice[] {
  const offered = languageVoices(voices, locale, platform).map((voice): ListedVoice =>
    Object.freeze({
      kind: 'voice',
      identifier: voice.identifier,
      name: voice.name,
      tier: voiceTier(voice, platform),
      language: voice.language,
      inRegion: inRegion(voice, locale),
    }),
  );
  return Object.freeze([AUTOMATIC_VOICE, ...offered.sort(byTierRegionName)]);
}

/** The saved voice while the phone offers it, else the phone's best; undefined: the engine's own. */
export function resolveVoice(
  voices: readonly SpeechVoice[],
  locale: string,
  platform: VoicePlatform,
  saved: string | null,
): string | undefined {
  const offered = languageVoices(voices, locale, platform);
  if (saved !== null && offered.some((voice) => voice.identifier === saved)) return saved;
  return pickVoice(voices, locale, platform);
}
