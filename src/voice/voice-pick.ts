// Which of the phone's own voices speaks, copied from Automatos Go's phone voice
// (src/voice/speech/voice-pick.ts). The voices for the exact locale first, then for its language;
// within them the best quality first; none → undefined, and the engine speaks with its default.
// iOS: Apple's own voices only, not the novelty ones; Premium before Enhanced before the rest.
// Android: the voices on the phone ('local' in the name, never 'network'). Pure.

export type VoicePlatform = 'ios' | 'android';

/** The fields of expo-speech's Voice this picks by. */
export type SpeechVoice = Readonly<{
  identifier: string;
  name: string;
  quality: string;
  language: string;
}>;

export type VoiceTier = 'premium' | 'enhanced' | 'standard';

export const TIER_RANK: Readonly<Record<VoiceTier, number>> = Object.freeze({
  premium: 2,
  enhanced: 1,
  standard: 0,
});

const ENHANCED = 'Enhanced';
const APPLE_VOICES: readonly string[] = ['com.apple.voice.', 'com.apple.ttsbundle.'];
const APPLE_PREMIUM = '.premium.';
const REGION = /^(?:[a-z]{2}|\d{3})$/;

/** 'en_GB', 'EN-gb' and 'en-Latn-GB' alike → en and gb. */
function localeKey(tag: string): Readonly<{ language: string; region: string }> {
  const [language = '', ...rest] = tag.trim().replace(/_/g, '-').toLowerCase().split('-');
  return { language, region: rest.find((part) => REGION.test(part)) ?? '' };
}

function usable(voice: SpeechVoice, platform: VoicePlatform): boolean {
  if (platform === 'android') {
    const name = voice.name.toLowerCase();
    return name.includes('local') && !name.includes('network');
  }
  return APPLE_VOICES.some((prefix) => voice.identifier.startsWith(prefix));
}

export function voiceTier(voice: SpeechVoice, platform: VoicePlatform): VoiceTier {
  if (platform === 'ios' && voice.identifier.includes(APPLE_PREMIUM)) return 'premium';
  return voice.quality === ENHANCED ? 'enhanced' : 'standard';
}

/** The voice speaks the locale's own region, not just its language. */
export function inRegion(voice: SpeechVoice, locale: string): boolean {
  const wanted = localeKey(locale);
  const key = localeKey(voice.language);
  return key.language === wanted.language && key.region === wanted.region;
}

/** Every usable voice for the locale's language, any region, in the phone's order. */
export function languageVoices(
  voices: readonly SpeechVoice[],
  locale: string,
  platform: VoicePlatform,
): readonly SpeechVoice[] {
  const { language } = localeKey(locale);
  return voices.filter(
    (voice) => usable(voice, platform) && localeKey(voice.language).language === language,
  );
}

/** The identifier of the phone's best voice for the locale, else undefined. */
export function pickVoice(
  voices: readonly SpeechVoice[],
  locale: string,
  platform: VoicePlatform,
): string | undefined {
  const same = languageVoices(voices, locale, platform);
  const exact = same.filter((voice) => inRegion(voice, locale));
  const rank = (voice: SpeechVoice) => TIER_RANK[voiceTier(voice, platform)];
  const offered = exact.length > 0 ? exact : same;
  return [...offered].sort((a, b) => rank(b) - rank(a))[0]?.identifier;
}
