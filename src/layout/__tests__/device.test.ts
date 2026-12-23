// The device's own word (iPad standard T8): one function gives it, an iPhone or iPad asks the
// system, and what is kept on the device says so on an iPad. No sentence types "this phone".

import { describe, expect, it, vi } from 'vitest';

import { appCopy } from '../../release/__tests__/support/copy-text';

const platform = vi.hoisted(() => ({ OS: 'ios', isPad: false }));
vi.mock('react-native', () => ({ Platform: platform }));

// read once, as the store's audit does: it parses every source file
const copy = appCopy();

describe('one function gives the word', () => {
  it('says phone wherever there is no iPad to ask about', async () => {
    const { deviceWord } = await import('../device');
    expect(deviceWord()).toBe('phone');
  });

  it('asks the system on Apple’s: iPad on an iPad, phone on an iPhone', async () => {
    const { deviceWord } = await import('../device.ios');
    Object.assign(platform, { isPad: false });
    expect(deviceWord()).toBe('phone');
    Object.assign(platform, { isPad: true });
    expect(deviceWord()).toBe('iPad');
  });
});

describe('no sentence types it (T8)', () => {
  // "another phone" and "every phone" are other devices, not this one
  const typed = /\b(?:this|your|a|new|the) phone\b/i;
  const logs = /^\[[a-z-]+\]/;

  it('finds no copy that types the word for the device in hand', () => {
    const found = copy
      .filter(({ text }) => typed.test(text) && !logs.test(text))
      .map(({ file, text }) => `${file}: ${text}`);
    expect(found).toEqual([]);
  });

  it('catches one that does (the guard itself)', () => {
    expect(typed.test('Kept on this phone only.')).toBe(true);
    expect(typed.test('the same on every phone')).toBe(false);
  });
});
