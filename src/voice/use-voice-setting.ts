// The app's voice setting on its encrypted store, and the hook that follows it. Only wiring.

import { useSyncExternalStore } from 'react';

import { appStorage } from '../storage/mmkv';
import type { VoiceSetting } from './setting';
import { createVoiceSettingStore, type VoiceSettingStore } from './setting-store';

export const voiceSettingStore: VoiceSettingStore = createVoiceSettingStore(appStorage);

export function useVoiceSetting(): VoiceSetting {
  const { subscribe, get } = voiceSettingStore;
  return useSyncExternalStore(subscribe, get, get);
}
