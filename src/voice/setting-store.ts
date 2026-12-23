// The voice's setting over the phone's store (setting.ts). Read from the store each time and parsed
// again only when its text has changed, so an entry taken away by leaving reads as off at once, in
// the same launch. A write the store refuses still holds until the app closes. Pure over its
// storage port.

import { logger } from '../lib/logger';
import type { KeyValueStorage } from '../storage/encrypted-storage';
import {
  DEFAULT_VOICE_SETTING,
  parseVoiceSetting,
  serialiseVoiceSetting,
  settleSetting,
  VOICE_STORAGE_KEY,
  type VoiceSetting,
} from './setting';

type Storage = Pick<KeyValueStorage, 'getItem' | 'setItem'>;

export type VoiceSettingStore = Readonly<{
  get: () => VoiceSetting;
  subscribe: (listener: () => void) => () => void;
  /** False when the save failed (logged). */
  set: (setting: VoiceSetting) => boolean;
}>;

type Seen = Readonly<{ text: string | null; value: VoiceSetting }>;

function textIn(storage: () => Storage): string | null {
  try {
    return storage().getItem(VOICE_STORAGE_KEY);
  } catch (error) {
    logger.warn('[voice] could not read the voice setting', error);
    return null;
  }
}

function written(storage: () => Storage, text: string): boolean {
  try {
    storage().setItem(VOICE_STORAGE_KEY, text);
    return true;
  } catch (error) {
    logger.warn('[voice] could not save the voice setting; it holds until the app closes', error);
    return false;
  }
}

export function createVoiceSettingStore(storage: () => Storage): VoiceSettingStore {
  let seen: Seen = { text: null, value: DEFAULT_VOICE_SETTING };
  let listeners: readonly (() => void)[] = [];
  const get = (): VoiceSetting => {
    const text = textIn(storage);
    if (text !== seen.text) seen = { text, value: parseVoiceSetting(text) };
    return seen.value;
  };
  return Object.freeze({
    get,
    subscribe: (listener: () => void) => {
      listeners = [...listeners, listener];
      return () => {
        listeners = listeners.filter((each) => each !== listener);
      };
    },
    set: (setting: VoiceSetting) => {
      const value = settleSetting(setting);
      const text = serialiseVoiceSetting(value);
      const saved = written(storage, text);
      // a refused write leaves the old text in the store: the choice stands over it
      seen = { text: saved ? text : textIn(storage), value };
      listeners.forEach((listener) => listener());
      return saved;
    },
  });
}
