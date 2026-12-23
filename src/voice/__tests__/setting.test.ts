// What the voice keeps on the phone (PRD-009 US-905): off until turned on, remembered, and gone with
// the person when they leave. Nothing of it is sent anywhere.

import { describe, expect, it, vi } from 'vitest';

import { PHONE_CHOICES } from '../../session/leave';
import { memoryStorage } from '../../storage/encrypted-storage';
import {
  DEFAULT_VOICE_SETTING,
  parseVoiceSetting,
  serialiseVoiceSetting,
  VOICE_STORAGE_KEY,
} from '../setting';
import { createVoiceSettingStore } from '../setting-store';

describe('what is kept', () => {
  it('is off until turned on, with the automatic voice at its own speed', () => {
    const store = createVoiceSettingStore(() => memoryStorage());
    expect(store.get()).toEqual({ on: false, voice: null, rate: 1 });
    expect(DEFAULT_VOICE_SETTING.on).toBe(false);
  });

  it('is remembered on the phone', () => {
    const storage = memoryStorage();
    const first = createVoiceSettingStore(() => storage);
    first.set({ on: true, voice: 'com.apple.voice.compact.en-GB.Daniel', rate: 1.1 });
    const next = createVoiceSettingStore(() => storage);
    expect(next.get()).toEqual({
      on: true,
      voice: 'com.apple.voice.compact.en-GB.Daniel',
      rate: 1.1,
    });
  });

  it('is off again once leaving has emptied the store, in the same launch', () => {
    const storage = memoryStorage();
    const store = createVoiceSettingStore(() => storage);
    store.set({ on: true, voice: null, rate: 1 });
    expect(store.get().on).toBe(true);
    expect(PHONE_CHOICES).not.toContain(VOICE_STORAGE_KEY);
    storage.removeItem(VOICE_STORAGE_KEY);
    expect(store.get()).toEqual(DEFAULT_VOICE_SETTING);
  });

  it('keeps only these three things', () => {
    const extra = { on: true, voice: null, rate: 1, words: 'Squats', name: 'Bob' };
    expect(JSON.parse(serialiseVoiceSetting(extra))).toEqual({
      v: 1,
      on: true,
      voice: null,
      rate: 1,
    });
  });

  it('reads anything it cannot as off', () => {
    for (const raw of [null, 'nonsense', '{"v":2,"on":true}', '{"v":1,"on":"yes"}']) {
      expect(parseVoiceSetting(raw)).toEqual(DEFAULT_VOICE_SETTING);
    }
  });

  it('holds the speed inside its range, in whole steps', () => {
    expect(parseVoiceSetting('{"v":1,"on":true,"voice":null,"rate":9}').rate).toBe(1.2);
    expect(parseVoiceSetting('{"v":1,"on":true,"voice":"  ","rate":0.1}')).toEqual({
      on: true,
      voice: null,
      rate: 0.8,
    });
    expect(parseVoiceSetting('{"v":1,"on":true,"voice":null,"rate":0.93}').rate).toBe(0.95);
  });

  it('tells its readers of a change, and holds a choice the store refused', () => {
    const storage = memoryStorage();
    const refusing = {
      getItem: storage.getItem,
      setItem: () => {
        throw new Error('full');
      },
    };
    const store = createVoiceSettingStore(() => refusing);
    const heard = vi.fn();
    const stop = store.subscribe(heard);
    expect(store.set({ on: true, voice: null, rate: 1 })).toBe(false);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(store.get().on).toBe(true);
    stop();
    store.set({ on: false, voice: null, rate: 1 });
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
