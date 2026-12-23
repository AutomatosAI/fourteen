// Settings' sample line, in the chosen voice at the chosen speed. Only the latest tap speaks: one
// made while an earlier one was still finding its voice wins, and stop() cancels one not yet said.
// Pure over the speaker's port.

import { logger } from '../../lib/logger';
import type { VoiceSetting } from '../setting';
import type { Speaker } from '../speaker-core';
import { VOICE_SETTINGS_COPY } from '../strings';

export type Sample = Readonly<{
  play: (language: string, setting: VoiceSetting) => Promise<void>;
  stop: () => void;
}>;

export function createSample(
  speaker: Pick<Speaker, 'voiceFor' | 'say' | 'stop'>,
  now: () => number,
): Sample {
  let plays = 0;
  const voiceOf = async (language: string, saved: string | null) => {
    try {
      return await speaker.voiceFor(language, saved);
    } catch (error) {
      logger.warn('[voice] the sample’s voice was not found', error);
      return undefined;
    }
  };
  return Object.freeze({
    play: async (language: string, { voice: saved, rate }: VoiceSetting) => {
      plays += 1;
      const mine = plays;
      const voice = await voiceOf(language, saved);
      if (mine !== plays) return;
      speaker.stop();
      const as = { language, rate, ...(voice === undefined ? {} : { voice }) };
      speaker.say([{ text: VOICE_SETTINGS_COPY.sampleLine, due: now() }], as);
    },
    stop: () => {
      plays += 1;
      speaker.stop();
    },
  });
}
