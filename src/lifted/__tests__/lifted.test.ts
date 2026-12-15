// What you lifted (PRD-002 US-204): kept by the move's name, shown as last time's in the next
// workout, replaced within the same workout, the oldest moves going past the most kept.

import { describe, expect, it } from 'vitest';

import {
  kilosWords,
  lastTime,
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
    expect(monday.moves.row?.kg).toBe(20);
  });

  it('keeps at most the newest moves', () => {
    let lifted = NOTHING_LIFTED;
    for (let at = 0; at <= MOVES_MOST; at += 1) {
      lifted = withLifted(lifted, `Move ${at}`, 10, { now: at + 1, startedAt: 0 });
    }
    expect(Object.keys(lifted.moves)).toHaveLength(MOVES_MOST);
    expect(lifted.moves['move 0']).toBeUndefined();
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
