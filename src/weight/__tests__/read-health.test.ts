// The season's weights read from Health (read-health.ts): from local midnight two weeks before the
// season's first day, built from the date's parts on the phone's clock; nothing read when the
// store does not allow weight; nothing written when the person left while the read was going.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../lib/logger';
import { advanceGeneration, ALWAYS_LIVE, liveNow, type Live } from '../../session/generation';
import { fakePort } from '../../health/__tests__/fake-port';
import { readWeightFromHealth, seasonStartOf } from '../read-health';
import { WEIGHT_OFF, withMode, type WeightState } from '../weight';

const NOW = new Date(2027, 0, 17, 20, 0).getTime();
const READING = { kg: 87.3, at: new Date(2027, 0, 1, 8, 0) };

function entryOf(first: WeightState) {
  let value = first;
  const writes: WeightState[] = [];
  return {
    writes,
    get: () => value,
    set: (next: WeightState) => {
      writes.push(next);
      value = next;
    },
  };
}

async function read(
  port: ReturnType<typeof fakePort>,
  live: Live = ALWAYS_LIVE,
  seasonStartsOn = '2027-01-01',
) {
  const entry = entryOf(withMode(WEIGHT_OFF, 'only_me'));
  await readWeightFromHealth({ port, entry, seasonStartsOn, nowMs: NOW, live });
  return entry;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('reading the season’s weights', () => {
  it('keeps the start and the latest from Health', async () => {
    const entry = await read(fakePort({ weights: [READING] }));
    expect(entry.get()).toMatchObject({ starts: { '2027-01-01': { kg: 87.3, source: 'health' } } });
  });

  it('reads nothing when the store does not allow weight', async () => {
    const port = fakePort({ weights: [READING] });
    port.allowed.delete('weight');
    const entry = await read(port);
    expect(entry.writes).toEqual([]);
  });

  it('a read that resolves after a leave writes nothing (review)', async () => {
    const port = fakePort({ weights: [READING] });
    const live = liveNow();
    const leaving = {
      ...port,
      weights: async (from: Date, to: Date) => {
        const found = await port.weights(from, to);
        advanceGeneration();
        return found;
      },
    };
    const entry = entryOf(withMode(WEIGHT_OFF, 'only_me'));
    await readWeightFromHealth({
      port: leaving,
      entry,
      seasonStartsOn: '2027-01-01',
      nowMs: NOW,
      live,
    });
    expect(entry.writes).toEqual([]);
  });

  it('a store that fails is logged by its class only', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const port = { ...fakePort(), weights: async () => Promise.reject(new RangeError('87.3')) };
    const entry = entryOf(withMode(WEIGHT_OFF, 'only_me'));
    await readWeightFromHealth({
      port,
      entry,
      seasonStartsOn: '2027-01-01',
      nowMs: NOW,
      live: ALWAYS_LIVE,
    });
    expect(warn).toHaveBeenCalledWith('[weight] could not read from Health', 'RangeError');
    expect(entry.writes).toEqual([]);
  });
});

describe('the season’s first moment, built from its parts (review item 9)', () => {
  it('is local midnight on the phone’s clock, in any zone, across a clock change', () => {
    const zone = process.env.TZ;
    try {
      for (const name of ['Europe/Lisbon', 'America/New_York', 'Pacific/Auckland', 'UTC']) {
        process.env.TZ = name;
        const start = seasonStartOf('2027-03-28');
        expect([start.getFullYear(), start.getMonth(), start.getDate()]).toEqual([2027, 2, 28]);
        expect([start.getHours(), start.getMinutes()]).toEqual([0, 0]);
      }
    } finally {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });

  it('reads from local midnight two weeks before the season', async () => {
    const port = fakePort({ weights: [READING] });
    const ranges: Date[] = [];
    const watching = {
      ...port,
      weights: async (from: Date, to: Date) => {
        ranges.push(from);
        return port.weights(from, to);
      },
    };
    const entry = entryOf(withMode(WEIGHT_OFF, 'only_me'));
    await readWeightFromHealth({
      port: watching,
      entry,
      seasonStartsOn: '2027-01-01',
      nowMs: NOW,
      live: ALWAYS_LIVE,
    });
    expect(ranges).toEqual([new Date(2026, 11, 18)]);
  });
});
