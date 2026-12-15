// What you lifted (PRD-002 US-204): kept by the move's name, shown as last time's in the next
// workout, replaced within the same workout, the oldest moves going past the most kept.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { readKept, writeKept } from '../../lib/kept';
import { memoryStorage } from '../../storage/encrypted-storage';
import {
  kilosTyping,
  kilosWords,
  lastTime,
  LIFTED_STORAGE_KEY,
  LiftedSchema,
  MOVES_MOST,
  moveKey,
  NOTHING_LIFTED,
  thisTime,
  typedKilos,
  withLifted,
} from '../lifted';

const MONDAY = 1_000_000;
const WEDNESDAY = 2_000_000;

describe('what you lifted', () => {
  it('shows Monday’s as last time on Wednesday, whatever the name’s spacing or case', () => {
    const monday = withLifted(NOTHING_LIFTED, 'Goblet squat', 16, {
      now: MONDAY + 5,
      startedAt: MONDAY,
    });
    expect(lastTime(monday, 'Goblet squat', MONDAY)).toBeNull();
    expect(thisTime(monday, 'Goblet squat', MONDAY)).toBe(16);
    expect(lastTime(monday, '  goblet   SQUAT ', WEDNESDAY)).toEqual({ kg: 16, at: MONDAY + 5 });
    expect(moveKey('  Goblet   Squat ')).toBe('goblet squat');
  });

  it('replaces this time’s when typed again, and keeps last time’s', () => {
    const monday = withLifted(NOTHING_LIFTED, 'Row', 20, { now: MONDAY + 5, startedAt: MONDAY });
    const first = withLifted(monday, 'Row', 22.5, { now: WEDNESDAY + 5, startedAt: WEDNESDAY });
    const again = withLifted(first, 'Row', 24, { now: WEDNESDAY + 9, startedAt: WEDNESDAY });
    expect(thisTime(again, 'Row', WEDNESDAY)).toBe(24);
    expect(lastTime(again, 'Row', WEDNESDAY)).toEqual({ kg: 20, at: MONDAY + 5 });
    expect(monday.moves['move:row']?.kg).toBe(20);
  });

  it('keeps at most the newest moves', () => {
    let lifted = NOTHING_LIFTED;
    for (let at = 0; at <= MOVES_MOST; at += 1) {
      lifted = withLifted(lifted, `Move ${at}`, 10, { now: at + 1, startedAt: 0 });
    }
    expect(Object.keys(lifted.moves)).toHaveLength(MOVES_MOST);
    expect(lifted.moves['move:move 0']).toBeUndefined();
  });

  it('keeps a move called "constructor" or "__proto__" like any other (review)', () => {
    expect(lastTime(NOTHING_LIFTED, 'constructor', WEDNESDAY)).toBeNull();
    expect(thisTime(NOTHING_LIFTED, '__proto__', WEDNESDAY)).toBeNull();
    let lifted = withLifted(NOTHING_LIFTED, 'Row', 20, { now: MONDAY + 1, startedAt: MONDAY });
    for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      lifted = withLifted(lifted, name, 12, { now: MONDAY + 2, startedAt: MONDAY });
    }
    const store = memoryStorage();
    expect(writeKept(store, LIFTED_STORAGE_KEY, lifted)).toBe(true);
    const read = readKept(store, LIFTED_STORAGE_KEY, LiftedSchema, NOTHING_LIFTED);
    expect(read).not.toBe(NOTHING_LIFTED);
    for (const name of ['Row', 'constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect(lastTime(read, name, WEDNESDAY)?.kg).toBe(name === 'Row' ? 20 : 12);
    }
    expect(Object.getPrototypeOf(read.moves)).toBe(Object.prototype);
  });

  it('reads kilos as typed, a comma too, and refuses a slip', () => {
    expect(typedKilos('22,5')).toBe(22.5);
    expect(typedKilos(' 20 ')).toBe(20);
    expect(typedKilos('2000')).toBeNull();
    expect(typedKilos('0')).toBeNull();
    expect(typedKilos('twenty')).toBeNull();
    expect(kilosWords(22.5)).toBe('22.5 kg');
  });
});

describe('the kilos field as it is typed', () => {
  it('keeps a valid value at once, before the field is left, so Done loses nothing', () => {
    expect(kilosTyping('22.5', false)).toEqual({ keep: 22.5, wrong: false });
    expect(kilosTyping('2', false)).toEqual({ keep: 2, wrong: false });
  });

  it('says a value is not one only once the field is left, and nothing for an empty field', () => {
    expect(kilosTyping('22.', false)).toEqual({ keep: null, wrong: false });
    expect(kilosTyping('2000', true)).toEqual({ keep: null, wrong: true });
    expect(kilosTyping('  ', true)).toEqual({ keep: null, wrong: false });
  });

  it('is what the field keeps with as each character is typed', () => {
    const field = readFileSync(join(__dirname, '..', 'KilosField.tsx'), 'utf8');
    expect(field).toMatch(/onChangeText=\{onType\}/);
    expect(field).toMatch(/const onType = [^;]*\n[^]*?take\(text, false\)/);
  });
});
