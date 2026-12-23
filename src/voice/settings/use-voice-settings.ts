// Settings' wiring for the voice: the phone's English voices (read on open and on each return to the
// app, as one may have been downloaded meanwhile), what is saved, and the sample, which stops when
// the screen or the app is left. A tap on a voice, and letting go of the speed, save and play it.

import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { logger } from '../../lib/logger';
import { englishLocale } from '../language';
import type { VoiceSetting } from '../setting';
import { speaker } from '../speaker';
import { useVoiceSetting, voiceSettingStore } from '../use-voice-setting';
import { AUTOMATIC_VOICE, type VoiceChoice } from '../voice-choices';
import { createSample, type Sample } from './sample';

const ACTIVE = 'active';

function useChoices(language: string): readonly VoiceChoice[] {
  const [choices, setChoices] = useState<readonly VoiceChoice[]>([AUTOMATIC_VOICE]);
  useEffect(() => {
    let here = true;
    const load = () => {
      speaker.choicesFor(language).then(
        (found) => {
          if (here) setChoices(found);
        },
        (error: unknown) => logger.warn('[voice] the voice list did not load', error),
      );
    };
    load();
    const listening = AppState.addEventListener('change', (state) => {
      if (state === ACTIVE) load();
    });
    return () => {
      here = false;
      listening.remove();
    };
  }, [language]);
  return choices;
}

function useSample(): Sample {
  const [sample] = useState(() => createSample(speaker, () => Date.now()));
  useFocusEffect(useCallback(() => () => sample.stop(), [sample]));
  useEffect(() => {
    const listening = AppState.addEventListener('change', (state) => {
      if (state !== ACTIVE) sample.stop();
    });
    return () => {
      listening.remove();
      sample.stop();
    };
  }, [sample]);
  return sample;
}

export function useVoiceSettings() {
  const [language] = useState(() => englishLocale());
  const saved = useVoiceSetting();
  const choices = useChoices(language);
  const sample = useSample();
  const [moving, setMoving] = useState<number | null>(null);
  const play = () => void sample.play(language, voiceSettingStore.get());
  const save = (change: Partial<VoiceSetting>) => {
    voiceSettingStore.set({ ...voiceSettingStore.get(), ...change });
    play();
  };
  return {
    saved,
    choices,
    rate: moving ?? saved.rate,
    play,
    choose: (voice: string | null) => save({ voice }),
    slide: setMoving,
    release: (rate: number) => {
      setMoving(null);
      save({ rate });
    },
  };
}
