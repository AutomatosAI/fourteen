// The ports Share as percent runs over, faked for its tests: the phone's kept state, each PUT (with
// its start flag) and DELETE in order, the cached sharing answer's reads held and notes written,
// one set of lanes with a clock the test moves, and requests a test can hold until it lets them go.

import { ApiError } from '../../api/errors';
import { ALWAYS_LIVE } from '../../session/generation';
import { WEIGHT_OFF, withMode, withShare, withTyped, type WeightState } from '../../weight/weight';
import type { Shared } from '../api';
import { createLanes } from '../lanes';
import { firstWeekCounts, type SeasonNow } from '../share';
import type { SharePorts } from '../sync';

export const MAY = '2027-05-01';
export const RUNNING: SeasonNow = { state: 'running', startsOn: MAY };
export const weighed = (start: number, latest: number): WeightState =>
  withTyped(
    withTyped(withMode(WEIGHT_OFF, 'only_me'), 'start', start, 1, MAY),
    'latest',
    latest,
    2,
    MAY,
  );
export const SHARED = withShare(weighed(100, 97.6), 'g-1', {
  season: MAY,
  sent: -2.4,
  counts: -1.6,
});

export const refusal = (status: number, code: string) =>
  new ApiError(status === 403 ? 'forbidden' : 'conflict', { status, code });

type Held = Readonly<{ put?: Promise<void>; stop?: Promise<void> }>;

export function ports(
  first: WeightState,
  answers: Partial<Record<'put' | 'stop', unknown>> = {},
  held: Held = {},
) {
  let state = first;
  let clock = 1_000;
  const puts: { percent: number; groupId: string; start: boolean }[] = [];
  const stops: string[] = [];
  const notes: { groupId: string; counts: number | null }[] = [];
  const order: string[] = [];
  const lanes = createLanes(() => clock);
  const port: SharePorts = {
    entry: { get: () => state, set: (next) => (state = next) },
    put: async (percent, groupId, how) => {
      puts.push({ percent, groupId, start: how.start });
      order.push('put');
      await held.put;
      if (how.signal?.aborted === true) throw new ApiError('network', { status: 0 });
      if (answers.put instanceof Error) throw answers.put;
      return { percent, counts: firstWeekCounts(percent) } satisfies Shared;
    },
    stop: async (groupId) => {
      stops.push(groupId);
      order.push('delete');
      await held.stop;
      if (answers.stop instanceof Error && groupId === 'g-2') throw answers.stop;
    },
    reads: {
      hold: async () => void order.push('hold'),
      note: (groupId, counts) => void notes.push({ groupId, counts }),
    },
    lanes,
    live: ALWAYS_LIVE,
  };
  const tick = () => (clock += 10);
  return { port, puts, stops, notes, order, lanes, tick, now: () => clock, state: () => state };
}

/** Lets every queued step run up to the next held request. */
export const turn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** A request held until the test lets it answer. */
export function gate(): Readonly<{ wait: Promise<void>; open: () => void }> {
  let open = () => undefined as void;
  const wait = new Promise<void>((resolve) => (open = resolve));
  return { wait, open };
}
