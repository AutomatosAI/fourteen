// One device speaks at a time (PRD-009 US-905, US-908). useVoiceOn says whether this phone's voice
// is on: turned on, and no screen reader to talk over. setWatchSpeaking silences it while the watch
// speaks; it changes nothing the person chose.

import { useSyncExternalStore } from 'react';

import { memoryStore } from '../lib/memory-store';
import type { VoiceSetting } from './setting';
import { useScreenReader } from './use-screen-reader';
import { useVoiceSetting } from './use-voice-setting';

const watch = memoryStore<Readonly<{ speaking: boolean }>>({ speaking: false });

/** Turned on, and the phone has said no screen reader is on. */
export const voiceIsOn = (setting: VoiceSetting, screenReader: boolean | null): boolean =>
  setting.on && screenReader === false;

export function useVoiceOn(): boolean {
  return voiceIsOn(useVoiceSetting(), useScreenReader());
}

export const watchIsSpeaking = (): boolean => watch.get().speaking;

export function setWatchSpeaking(speaking: boolean): void {
  if (speaking !== watchIsSpeaking()) watch.update(() => ({ speaking }));
}

export function useWatchSpeaking(): boolean {
  return useSyncExternalStore(watch.subscribe, watchIsSpeaking, watchIsSpeaking);
}
