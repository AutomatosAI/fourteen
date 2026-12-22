// The store's age signal (PRD-003 US-309): each answer the stores can give, read through the
// platform's reader over a fake of expo-age-range, and what the app does with it. Under 18, 18 and
// over, declined, failed, too old a phone and an app not installed from Play each have a test; only
// under 18 stops, and the phone keeps that and nothing else.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { memoryStorage } from '../../storage/encrypted-storage';
import { createAgeCheck } from '../check';
import { keepUnder18, readUnder18, UNDER_18_STORAGE_KEY } from '../mark';
import { DECLINED_CODE, iosMajor, readApple, readGoogle, readingOf } from '../read';
import { decideAge, decideWithMark, type AgeReading } from '../signal';

const coded = (code: string) => Object.assign(new Error('refused'), { code });

afterEach(() => {
  vi.useRealTimers();
});

describe('on iPhone: Apple’s Declared Age Range', () => {
  it.each([
    ['the gate above the person, as its reference says', { upperBound: 18 }],
    ['the last age of the range, as its sample code and sandbox say', { upperBound: 17 }],
    ['the last age of a range the law sets', { lowerBound: 16, upperBound: 17 }],
    ['the last age of a younger range', { lowerBound: 13, upperBound: 15 }],
  ])('under 18: Apple’s upper bound is %s, and the app stops', async (_what, answer) => {
    const request = vi.fn(async () => answer);
    const reading = await readApple('26.1', request);
    expect(request).toHaveBeenCalledWith({ threshold1: 18 });
    expect(decideAge(reading)).toBe('under-18');
  });

  it('18 and over: Apple answers 18 with no top, and the app carries on', async () => {
    const reading = await readApple('26.0', async () => ({ lowerBound: 18 }));
    expect(reading).toEqual({ kind: 'range', lowerBound: 18, upperBound: null });
    expect(decideAge(reading)).toBe('carry-on');
  });

  it('18 and over: a range that starts at 18 is an adult’s, whatever its top', async () => {
    const reading = await readApple('26.0', async () => ({ lowerBound: 18, upperBound: 18 }));
    expect(decideAge(reading)).toBe('carry-on');
  });

  it('declined: the person said no to Apple’s sheet, which is no answer, never a no', async () => {
    const reading = await readApple('26.0', async () => Promise.reject(coded(DECLINED_CODE)));
    expect(reading).toEqual({ kind: 'declined' });
    expect(decideAge(reading)).toBe('no-answer');
  });

  it('failed: not signed in, or no capability on the App ID, is no answer', async () => {
    const reading = await readApple('26.2', async () =>
      Promise.reject(coded('ERR_AGE_RANGE_NOT_AVAILABLE')),
    );
    expect(reading).toEqual({ kind: 'failed' });
    expect(decideAge(reading)).toBe('no-answer');
  });

  it('too old a phone: before iOS 26 the library makes up 18, so it is never asked', async () => {
    const request = vi.fn(async () => ({ lowerBound: 18 }));
    const reading = await readApple('18.6', request);
    expect(request).not.toHaveBeenCalled();
    expect(reading).toEqual({ kind: 'unsupported' });
    expect(decideAge(reading)).toBe('no-answer');
  });

  it('reads the system’s major version, and an unreadable one as too old', () => {
    expect(iosMajor('26.0.1')).toBe(26);
    expect(iosMajor('17.5')).toBe(17);
    expect(iosMajor(undefined)).toBe(0);
    expect(iosMajor('beta')).toBe(0);
  });
});

describe('on Android: Google’s Play Age Signals', () => {
  it('under 18: a supervised account in a range under 18 stops the app', async () => {
    const reading = await readGoogle(async () => ({ lowerBound: 13, upperBound: 15 }));
    expect(decideAge(reading)).toBe('under-18');
  });

  it('Google’s top is the last age of the range, read as it is: up to 18 is not under 18', async () => {
    const reading = await readGoogle(async () => ({ lowerBound: 16, upperBound: 18 }));
    expect(decideAge(reading)).toBe('no-answer');
  });

  it('18 and over: a verified adult carries on', async () => {
    const reading = await readGoogle(async () => ({ lowerBound: 18, upperBound: null }));
    expect(decideAge(reading)).toBe('carry-on');
  });

  it('not installed from Play: Play’s own error is no answer', async () => {
    const reading = await readGoogle(async () => Promise.reject(coded('-9')));
    expect(reading).toEqual({ kind: 'failed' });
    expect(decideAge(reading)).toBe('no-answer');
  });

  it('a person Play knows nothing about answers nulls: no answer', async () => {
    const reading = await readGoogle(async () => ({ lowerBound: null, upperBound: null }));
    expect(decideAge(reading)).toBe('no-answer');
  });

  it('a Play service that never answers is cut off: no answer', async () => {
    vi.useFakeTimers();
    const pending = readGoogle(() => new Promise(() => undefined), 1_000);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await pending).toEqual({ kind: 'failed' });
  });
});

describe('the decision', () => {
  it.each<[AgeReading, string]>([
    [{ kind: 'range', lowerBound: 0, upperBound: 12 }, 'under-18'],
    [{ kind: 'range', lowerBound: 16, upperBound: 17 }, 'under-18'],
    [{ kind: 'range', lowerBound: 18, upperBound: null }, 'carry-on'],
    [{ kind: 'range', lowerBound: 21, upperBound: 99 }, 'carry-on'],
    [{ kind: 'range', lowerBound: null, upperBound: null }, 'no-answer'],
    [{ kind: 'range', lowerBound: 13, upperBound: null }, 'no-answer'],
    [{ kind: 'declined' }, 'no-answer'],
    [{ kind: 'failed' }, 'no-answer'],
    [{ kind: 'unsupported' }, 'no-answer'],
  ])('%j is %s', (reading, decision) => {
    expect(decideAge(reading)).toBe(decision);
  });

  it.each<[AgeReading, string]>([
    [{ kind: 'range', lowerBound: 18, upperBound: null }, 'carry-on'],
    [{ kind: 'range', lowerBound: 16, upperBound: 17 }, 'under-18'],
    [{ kind: 'range', lowerBound: null, upperBound: null }, 'under-18'],
    [{ kind: 'range', lowerBound: 13, upperBound: null }, 'under-18'],
    [{ kind: 'declined' }, 'under-18'],
    [{ kind: 'failed' }, 'under-18'],
    [{ kind: 'unsupported' }, 'under-18'],
  ])('on a phone already stopped, %j is %s', (reading, decision) => {
    expect(decideWithMark(reading, true)).toBe(decision);
    expect(decideWithMark(reading, false)).toBe(decideAge(reading));
  });

  it('reads a malformed answer as a range with no bounds', () => {
    expect(readingOf(null)).toEqual({ kind: 'range', lowerBound: null, upperBound: null });
    expect(readingOf({ lowerBound: '18', upperBound: Number.NaN })).toEqual({
      kind: 'range',
      lowerBound: null,
      upperBound: null,
    });
  });
});

describe('what the phone keeps: "under 18", or nothing', () => {
  const reader = (...readings: AgeReading[]) => {
    const queue = [...readings];
    return vi.fn(async () => queue.shift() ?? { kind: 'failed' as const });
  };
  const UNDER: AgeReading = { kind: 'range', lowerBound: 13, upperBound: 17 };
  const ADULT: AgeReading = { kind: 'range', lowerBound: 18, upperBound: null };

  it('under 18 keeps the mark and only the mark', async () => {
    const storage = memoryStorage();
    const check = createAgeCheck({ read: reader(UNDER), storage: () => storage });
    expect(await check.beforeSignUp()).toBe('under-18');
    expect(storage.keys()).toEqual([UNDER_18_STORAGE_KEY]);
    expect(check.marked()).toBe(true);
  });

  it('an answer that carries on is read once a launch, and keeps nothing', async () => {
    const storage = memoryStorage();
    const read = reader({ kind: 'declined' });
    const check = createAgeCheck({ read, storage: () => storage });
    expect(await check.beforeSignUp()).toBe('no-answer');
    expect(await check.beforeSignUp()).toBe('no-answer');
    expect(read).toHaveBeenCalledOnce();
    expect(storage.keys()).toEqual([]);
  });

  it('reads again at the next open: under 18 keeps the mark, 18 or over takes it away', async () => {
    const storage = memoryStorage();
    keepUnder18(storage, true);
    const check = createAgeCheck({ read: reader(UNDER, ADULT), storage: () => storage });
    expect(await check.readAgain()).toBe(true);
    expect(check.marked()).toBe(true);
    expect(await check.readAgain()).toBe(false);
    expect(check.marked()).toBe(false);
  });

  it('once stopped, no answer does not lift it: only 18 or over does', async () => {
    const storage = memoryStorage();
    keepUnder18(storage, true);
    const silent: AgeReading[] = [
      { kind: 'declined' },
      { kind: 'failed' },
      { kind: 'unsupported' },
    ];
    const check = createAgeCheck({ read: reader(...silent, ADULT), storage: () => storage });
    for (const answer of silent) {
      expect(await check.readAgain(), answer.kind).toBe(true);
      expect(storage.keys()).toEqual([UNDER_18_STORAGE_KEY]);
    }
    expect(await check.readAgain()).toBe(false);
    expect(storage.keys()).toEqual([]);
  });

  it('a reader that throws is no answer, and a store that cannot be read is not marked', async () => {
    const storage = memoryStorage();
    const check = createAgeCheck({
      read: async () => Promise.reject(new Error('boom')),
      storage: () => storage,
    });
    expect(await check.beforeSignUp()).toBe('no-answer');
    const broken = {
      getItem: () => {
        throw new Error('locked');
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    expect(readUnder18(broken)).toBe(false);
  });
});
