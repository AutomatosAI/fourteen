// Share as percent (US-303) when requests cross: one at a time for each group, a stop that aborts
// an update and holds back new ones, sharing answers fetched before the last start or stop never
// taken as the truth, a share turned off on another phone ended here, 409 not_sharing ending it
// quietly, and `start` sent only by the person's own tap (docs/api.md, Share as percent).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { shareOf, WEIGHT_OFF, withShare, withTyped, type WeightState } from '../../weight/weight';
import { followServer } from '../share';
import { WEIGHT_SHARE_COPY } from '../strings';
import { startSharing, stopSharing, updateShare } from '../sync';
import { gate, MAY, ports, refusal, RUNNING, SHARED, turn, weighed } from './share-ports';

describe('one request at a time, and the server is the truth', () => {
  const NEWER = withTyped(SHARED, 'latest', 97, 3, MAY);
  const follow = (state: WeightState, over: Partial<Parameters<typeof followServer>[1]>) =>
    followServer(state, {
      groupIds: ['g-1'],
      groupId: 'g-1',
      season: RUNNING,
      server: undefined,
      serverAt: 0,
      changedAt: 0,
      stopping: false,
      ...over,
    });

  it('a stop during an update aborts it, then sends the DELETE; nothing is kept from the update', async () => {
    const put = gate();
    const run = ports(NEWER, {}, { put: put.wait });
    const updating = updateShare(run.port, 'g-1', RUNNING);
    await turn();
    expect(run.puts).toHaveLength(1);
    const stopping = stopSharing(run.port, ['g-1'], 'only_me');
    await turn();
    expect(run.stops).toEqual([]);
    expect(await updateShare(run.port, 'g-1', RUNNING)).toBe('none');
    put.open();
    expect(await updating).toBe('none');
    expect(await stopping).toEqual({ kind: 'stopped' });
    expect(run.order.filter((step) => step !== 'hold')).toEqual(['put', 'delete']);
    expect(run.puts).toHaveLength(1);
    expect(shareOf(run.state(), 'g-1')).toBeNull();
    expect(run.notes).toEqual([{ groupId: 'g-1', counts: null }]);
  });

  it('a stop first: no update goes while it is in hand, and none after it', async () => {
    const stop = gate();
    const run = ports(NEWER, {}, { stop: stop.wait });
    const stopping = stopSharing(run.port, ['g-1'], 'only_me');
    await turn();
    expect(run.stops).toEqual(['g-1']);
    expect(run.lanes.stopping('g-1')).toBe(true);
    expect(await updateShare(run.port, 'g-1', RUNNING)).toBe('none');
    stop.open();
    expect(await stopping).toEqual({ kind: 'stopped' });
    expect(run.lanes.stopping('g-1')).toBe(false);
    expect(await updateShare(run.port, 'g-1', RUNNING)).toBe('none');
    expect(run.puts).toEqual([]);
  });

  it('a stop cancels sharing reads before and after the DELETE, then clears both in one step', async () => {
    const run = ports(SHARED);
    await stopSharing(run.port, ['g-1'], 'only_me');
    expect(run.order).toEqual(['hold', 'delete', 'hold']);
    expect(run.lanes.changedAt('g-1')).toBe(run.now());
  });

  it('a failed stop leaves the share on, and says it is still on', async () => {
    const run = ports(withShare(SHARED, 'g-2', { season: MAY, sent: -1, counts: -1 }), {
      stop: new Error('offline'),
    });
    expect((await stopSharing(run.port, ['g-2'], 'only_me')).kind).toBe('failed');
    expect(shareOf(run.state(), 'g-2')).not.toBeNull();
    expect(run.lanes.stopping('g-2')).toBe(false);
    expect(WEIGHT_SHARE_COPY.couldNotStop).toContain('still sees the percent');
  });

  it('a late sharing answer fetched before the stop never takes the share up again', async () => {
    const run = ports(SHARED);
    const fetchedAt = run.now();
    run.tick();
    await stopSharing(run.port, ['g-1'], 'only_me');
    const late = { server: { counts: -1.6 }, serverAt: fetchedAt, changedAt: run.now() };
    expect(shareOf(follow(run.state(), late), 'g-1')).toBeNull();
    const fresh = { ...late, serverAt: run.now() + 10 };
    expect(shareOf(follow(run.state(), fresh), 'g-1')).not.toBeNull();
    expect(follow(SHARED, { server: null, serverAt: 10, stopping: true })).toBe(SHARED);
    expect(follow(WEIGHT_OFF, { server: { counts: -1 }, serverAt: 10, stopping: true })).toBe(
      WEIGHT_OFF,
    );
  });

  it('turned off on another phone: an explicit null ends the share here; undefined changes nothing', () => {
    expect(shareOf(follow(SHARED, { server: null, serverAt: 10 }), 'g-1')).toBeNull();
    expect(follow(SHARED, { server: undefined, serverAt: 10 })).toBe(SHARED);
  });

  it('a start writes the cached answer in the same step, and a late null cannot drop it', async () => {
    const run = ports(weighed(100, 97.6));
    const fetchedAt = run.now();
    run.tick();
    expect((await startSharing(run.port, 'g-1', RUNNING)).kind).toBe('on');
    expect(run.order).toEqual(['hold', 'put', 'hold']);
    expect(run.notes).toEqual([{ groupId: 'g-1', counts: -1 }]);
    const late = { server: null, serverAt: fetchedAt, changedAt: run.lanes.changedAt('g-1') };
    expect(shareOf(follow(run.state(), late), 'g-1')).not.toBeNull();
  });

  it('a 409 not_sharing on an update drops the share quietly and sends nothing more', async () => {
    const run = ports(NEWER, { put: refusal(409, 'not_sharing') });
    expect(await updateShare(run.port, 'g-1', RUNNING)).toBe('settled');
    expect(shareOf(run.state(), 'g-1')).toBeNull();
    expect(run.notes).toEqual([{ groupId: 'g-1', counts: null }]);
    expect(await updateShare(run.port, 'g-1', RUNNING)).toBe('none');
    expect(run.puts).toHaveLength(1);
  });

  it('an update waits for the request before it, for the same group', async () => {
    const put = gate();
    const run = ports(weighed(100, 97.6), {}, { put: put.wait });
    const starting = startSharing(run.port, 'g-1', RUNNING);
    await turn();
    const updating = updateShare(run.port, 'g-1', RUNNING);
    put.open();
    await starting;
    expect(await updating).toBe('none');
    expect(run.puts).toEqual([{ percent: -2.4, groupId: 'g-1', start: true }]);
  });
});

describe('no background path ever sends start', () => {
  const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

  it('only startSharing, on the person’s tap, says start: true', () => {
    const sync = read('sync.ts');
    expect(sync.match(/start: true/g)).toHaveLength(1);
    const startFn = sync.slice(sync.indexOf('export async function startSharing'));
    expect(startFn.slice(0, startFn.indexOf('\n}\n'))).toContain('start: true');
    expect(sync).toContain('{ start: false, signal }');
    expect(read('use-weight-share.ts')).not.toMatch(/start:\s*true/);
  });

  it('every update is sent without start', async () => {
    const run = ports(withTyped(SHARED, 'latest', 97, 3, MAY));
    await updateShare(run.port, 'g-1', RUNNING);
    expect(run.puts.every((each) => !each.start)).toBe(true);
  });
});
