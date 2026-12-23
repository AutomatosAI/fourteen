// The website's dot board is drawn as the app draws its lit dots (src/charts/lamps-model.ts): a lamp
// brightest near its top, and a hole whose lip catches the light from straight above.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const anyFunction = <T>() => z.custom<T>((value) => typeof value === 'function');
type Pair = Readonly<{ top: string; low: string }>;
type Hole = Readonly<{ top: string; well: string; edge: string }>;
const lamps = z
  .object({
    lampOf: anyFunction<(pair: Pair) => unknown>(),
    holeOf: anyFunction<(hole: Hole, night: boolean) => unknown>(),
  })
  .parse(await import(new URL('../../site/js/lamps.js', import.meta.url).href));

type Gradient = { kind: string; at: number[]; stops: [number, string][] };

/** A canvas that draws nothing and remembers the gradients asked of it. */
function recorder(): Gradient[] {
  const made: Gradient[] = [];
  const gradient = (kind: string, at: number[]) => {
    const one: Gradient = { kind, at, stops: [] };
    made.push(one);
    return { addColorStop: (offset: number, colour: string) => one.stops.push([offset, colour]) };
  };
  const context = {
    createRadialGradient: (...at: number[]) => gradient('radial', at),
    createLinearGradient: (...at: number[]) => gradient('linear', at),
    beginPath: () => {},
    arc: () => {},
    fill: () => {},
    stroke: () => {},
  };
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  return made;
}

afterEach(() => vi.unstubAllGlobals());

describe('the dot board’s dots', () => {
  it('draws a lamp from its top colour to its low one, lit from above its middle', () => {
    const made = recorder();
    lamps.lampOf({ top: '#FFD877', low: '#FFC83D' });
    const [lamp] = made;
    expect(lamp?.kind).toBe('radial');
    expect(lamp?.stops).toEqual([[0, '#FFD877'], [1, '#FFC83D']]);
    expect(lamp?.at[1]).toBeLessThan(32);
  });

  it('cuts a hole, dark at its top, with the lip lit below by night and above by day', () => {
    const hole = { top: '#04060E', well: '#090E1F', edge: '#7782A2' };
    for (const [night, lip] of [
      [true, [[0.35, '#7782A200'], [1, '#7782A2']]],
      [false, [[0, '#7782A2'], [0.65, '#7782A200']]],
    ] as const) {
      const made = recorder();
      lamps.holeOf(hole, night);
      expect(made.map((gradient) => gradient.kind)).toEqual(['linear', 'linear']);
      expect(made[0]?.stops[0]).toEqual([0, '#04060E']);
      expect(made[0]?.stops[1]?.[1]).toBe('#090E1F');
      expect(made[1]?.stops).toEqual(lip);
    }
  });
});
