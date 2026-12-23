// What is asked for as a list scrolls (PRD-009): only the pictures near the screen, each once.

import { describe, expect, it } from 'vitest';

import { createNearWatch, isNear, NEAR_SCREENS, type Clock, type Look } from '../near';
import { thumbOf, howOf } from '../thumb';
import { moveHelpOf } from '../schemas';
import { answered } from './fixtures';

const SCREEN = 800;
const ROW = { width: 56, height: 56 };

function handClock() {
  let tick: Look | null = null;
  const clock: Clock = {
    every: (each) => {
      tick = each;
      return () => {
        tick = null;
      };
    },
  };
  return { clock, tick: () => tick?.(), running: () => tick !== null };
}

describe('near the screen', () => {
  it('is on it, or within half a screen above or below', () => {
    expect(NEAR_SCREENS).toBe(0.5);
    for (const y of [0, 500, SCREEN + 400, -456]) expect(isNear({ y, ...ROW }, SCREEN)).toBe(true);
    for (const y of [SCREEN + 401, -457, 5_000]) expect(isNear({ y, ...ROW }, SCREEN)).toBe(false);
  });

  it('is never a thing with no size: a page that is hidden', () => {
    expect(isNear({ y: 0, width: 0, height: 0 }, SCREEN)).toBe(false);
  });
});

describe('a list of rows as it scrolls', () => {
  it('asks for each as it comes near, once, and stops looking when none waits', () => {
    const { clock, tick, running } = handClock();
    const watch = createNearWatch(clock);
    let scrolled = 0;
    const asked: number[] = [];
    const rows = Array.from({ length: 40 }, (_, at) => at);
    const stops = new Map<number, Look>();
    for (const row of rows) {
      const stop = watch.wait(() => {
        if (asked.includes(row)) return;
        if (isNear({ y: row * 100 - scrolled, ...ROW }, SCREEN)) asked.push(row);
      });
      stops.set(row, stop);
    }
    // the first screen and half of the next
    expect(asked).toEqual(rows.slice(0, 13));
    asked.forEach((row) => stops.get(row)?.());
    tick();
    expect(asked).toHaveLength(13);
    scrolled = 1_000;
    tick();
    expect(asked).toEqual(rows.slice(0, 23));
    rows.forEach((row) => stops.get(row)?.());
    expect(running()).toBe(false);
  });
});

describe('the square beside a move', () => {
  const help = (over = {}) => moveHelpOf(answered(over))!;

  it('holds the picture and opens it, with its credit beside it in what opens', () => {
    expect(thumbOf(help())).toEqual({ picture: 'p-1', opens: true });
    expect(howOf(help())?.picture?.credit.author).toBe('A Drawer');
  });

  it('holds the number where there is no picture, and still opens steps', () => {
    expect(thumbOf(help({ picture: null }))).toEqual({ picture: null, opens: true });
  });

  it('holds the number and opens nothing with neither', () => {
    expect(thumbOf(null)).toEqual({ picture: null, opens: false });
    expect(thumbOf(help({ picture: null, steps: null, library: 12 }))).toEqual({
      picture: null,
      opens: false,
    });
  });

  it('never shows a picture that has no credit', () => {
    expect(
      thumbOf(help({ credit: { picture: null, steps: null, source: 's' }, library: 3 })),
    ).toEqual({ picture: null, opens: false });
  });
});
