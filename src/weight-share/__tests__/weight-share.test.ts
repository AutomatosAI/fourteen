// Share as percent (US-303) on the phone: the one request carries the percent alone, for the group
// named; the choice shows what the group really sees; the figure is sent when it is turned on and
// when it changes while the season runs, never more often; Only me and Off stop it on the server
// first and change nothing when that fails; a group left, a new season and a share the server holds
// keep the phone right; the board's first week and the two figures the person sees.

import { describe, expect, it } from 'vitest';

import { createApiClient } from '../../api/client';
import { fakeTransport, jsonReply, reply, SERVER } from '../../api/__tests__/fake-transport';
import { ApiError } from '../../api/errors';
import { ALWAYS_LIVE } from '../../session/generation';
import {
  shareOf,
  WEIGHT_OFF,
  withMode,
  withShare,
  withTyped,
  type WeightState,
} from '../../weight/weight';
import { deleteWeightShare, putWeightShare, type Shared } from '../api';
import {
  blockerOf,
  bothFigures,
  choiceOf,
  firstWeekCounts,
  followServer,
  percentToSend,
  type SeasonNow,
} from '../share';
import { startSharing, stopSharing, updateShare, type SharePorts } from '../sync';

const MAY = '2027-05-01';
const RUNNING: SeasonNow = { state: 'running', startsOn: MAY };
const weighed = (start: number, latest: number): WeightState =>
  withTyped(
    withTyped(withMode(WEIGHT_OFF, 'only_me'), 'start', start, 1, MAY),
    'latest',
    latest,
    2,
    MAY,
  );
const SHARED = withShare(weighed(100, 97.6), 'g-1', { season: MAY, sent: -2.4, counts: -1.6 });

const refusal = (status: number, code: string) =>
  new ApiError(status === 403 ? 'forbidden' : 'conflict', { status, code });

function ports(first: WeightState, answers: Partial<Record<'put' | 'stop', unknown>> = {}) {
  let state = first;
  const puts: { percent: number; groupId: string }[] = [];
  const stops: string[] = [];
  const port: SharePorts = {
    entry: { get: () => state, set: (next) => (state = next) },
    put: async (percent, groupId) => {
      puts.push({ percent, groupId });
      if (answers.put instanceof Error) throw answers.put;
      return { percent, counts: firstWeekCounts(percent) } satisfies Shared;
    },
    stop: async (groupId) => {
      stops.push(groupId);
      if (answers.stop instanceof Error && groupId === 'g-2') throw answers.stop;
    },
    live: ALWAYS_LIVE,
  };
  return { port, puts, stops, state: () => state };
}

describe('the one request', () => {
  it('PUT carries { percent } alone, for the group named; DELETE carries nothing', async () => {
    const transport = fakeTransport((request) =>
      request.method === 'PUT' ? jsonReply(200, { percent: -2.4, counts: -1.6 }) : reply(204),
    );
    const client = createApiClient({ server: SERVER, getToken: async () => 't', transport });
    expect(await putWeightShare(client, -2.4, 'g-1')).toEqual({ percent: -2.4, counts: -1.6 });
    await deleteWeightShare(client, 'g-1');
    const [put, stop] = transport.calls;
    expect(JSON.parse(String(put?.body))).toEqual({ percent: -2.4 });
    expect(new URL(String(put?.url)).pathname).toBe('/v1/me/weight-share');
    expect(new URL(String(put?.url)).searchParams.get('group')).toBe('g-1');
    expect(stop?.method).toBe('DELETE');
    expect(stop?.body).toBeUndefined();
    expect(new URL(String(stop?.url)).searchParams.get('group')).toBe('g-1');
  });
});

describe('the choice', () => {
  it('is Off, Only me, or Share as percent for the group on screen', () => {
    expect(choiceOf(WEIGHT_OFF, 'g-1', null)).toBe('off');
    expect(choiceOf(weighed(100, 98), 'g-1', null)).toBe('only_me');
    expect(choiceOf(SHARED, 'g-1', null)).toBe('share');
    expect(choiceOf(SHARED, 'g-2', null)).toBe('only_me');
  });

  it('says Share whenever the server holds one, so it never hides what the group sees', () => {
    expect(choiceOf(WEIGHT_OFF, 'g-1', { counts: -1 })).toBe('share');
  });

  it('is not offered before the season runs or without both weights', () => {
    expect(blockerOf(weighed(100, 98), { state: 'before', startsOn: MAY })).toBe('season');
    expect(blockerOf(weighed(100, 98), null)).toBe('season');
    expect(blockerOf(withMode(WEIGHT_OFF, 'only_me'), RUNNING)).toBe('weights');
    expect(blockerOf(weighed(100, 98), RUNNING)).toBeNull();
  });
});

describe('what is sent, and when', () => {
  it('only while the season runs, for the share’s season, and only when the figure changed', () => {
    expect(percentToSend(SHARED, 'g-1', RUNNING)).toBeNull();
    const newer = withTyped(SHARED, 'latest', 97, 3, MAY);
    expect(percentToSend(newer, 'g-1', RUNNING)).toBe(-3);
    expect(percentToSend(newer, 'g-1', { state: 'ended', startsOn: MAY })).toBeNull();
    expect(percentToSend(newer, 'g-1', { state: 'running', startsOn: '2027-06-01' })).toBeNull();
    expect(percentToSend(newer, 'g-2', RUNNING)).toBeNull();
  });

  it('turning it on sends the percent once and keeps the share, never kilos', async () => {
    const run = ports(weighed(100, 97.6));
    expect(await startSharing(run.port, 'g-1', RUNNING)).toEqual({ kind: 'on', counts: -1 });
    expect(run.puts).toEqual([{ percent: -2.4, groupId: 'g-1' }]);
    expect(shareOf(run.state(), 'g-1')).toEqual({ season: MAY, sent: -2.4, counts: -1 });
    expect(await updateShare(run.port, 'g-1', RUNNING)).toBe('none');
    expect(run.puts).toHaveLength(1);
  });

  it('a newer weight sends the new figure once; a failure is tried again later', async () => {
    const run = ports(withTyped(SHARED, 'latest', 97, 3, MAY));
    expect(await updateShare(run.port, 'g-1', RUNNING)).toBe('sent');
    expect(await updateShare(run.port, 'g-1', RUNNING)).toBe('none');
    expect(run.puts).toEqual([{ percent: -3, groupId: 'g-1' }]);
    const failing = ports(withTyped(SHARED, 'latest', 97, 3, MAY), { put: new Error('offline') });
    expect(await updateShare(failing.port, 'g-1', RUNNING)).toBe('retry');
    expect(shareOf(failing.state(), 'g-1')?.sent).toBe(-2.4);
  });

  it('a group no longer theirs ends the share; a season not running is not tried again', async () => {
    const gone = ports(withTyped(SHARED, 'latest', 97, 3, MAY), { put: refusal(404, 'no_group') });
    expect(await updateShare(gone.port, 'g-1', RUNNING)).toBe('settled');
    expect(shareOf(gone.state(), 'g-1')).toBeNull();
    const ended = ports(withTyped(SHARED, 'latest', 97, 3, MAY), {
      put: refusal(409, 'not_in_season'),
    });
    expect(await updateShare(ended.port, 'g-1', RUNNING)).toBe('settled');
  });

  it('a 403 health_consent_required shows the consent step and keeps nothing', async () => {
    const run = ports(weighed(100, 97.6), { put: refusal(403, 'health_consent_required') });
    expect(await startSharing(run.port, 'g-1', RUNNING)).toEqual({ kind: 'consent' });
    expect(shareOf(run.state(), 'g-1')).toBeNull();
  });

  it('nothing is sent without both weights or a running season', async () => {
    const run = ports(withMode(WEIGHT_OFF, 'only_me'));
    expect(await startSharing(run.port, 'g-1', RUNNING)).toEqual({
      kind: 'blocked',
      blocker: 'weights',
    });
    expect(run.puts).toEqual([]);
  });
});

describe('stopping: the DELETE first', () => {
  it('Only me stops it on the server, then forgets the share and keeps the kilos', async () => {
    const run = ports(SHARED);
    expect(await stopSharing(run.port, ['g-1'], 'only_me')).toEqual({ kind: 'stopped' });
    expect(run.stops).toEqual(['g-1']);
    expect(shareOf(run.state(), 'g-1')).toBeNull();
    expect(run.state().latest?.kg).toBe(97.6);
  });

  it('Off stops every group’s share, then forgets everything', async () => {
    const two = withShare(SHARED, 'g-2', { season: '2027-05-10', sent: -1, counts: -1 });
    const run = ports(two);
    await stopSharing(run.port, ['g-1', 'g-2'], 'off');
    expect(run.stops).toEqual(['g-1', 'g-2']);
    expect(run.state()).toEqual(WEIGHT_OFF);
  });

  it('a DELETE that fails changes nothing more and says so', async () => {
    const two = withShare(SHARED, 'g-2', { season: MAY, sent: -1, counts: -1 });
    const run = ports(two, { stop: new Error('offline') });
    const outcome = await stopSharing(run.port, ['g-1', 'g-2'], 'off');
    expect(outcome.kind).toBe('failed');
    expect(shareOf(run.state(), 'g-2')).not.toBeNull();
    expect(run.state().mode).toBe('only_me');
  });
});

describe('the phone kept right', () => {
  const follow = (state: WeightState, over: Partial<Parameters<typeof followServer>[1]>) =>
    followServer(state, {
      groupIds: ['g-1'],
      groupId: 'g-1',
      season: RUNNING,
      server: null,
      ...over,
    });

  it('a group left takes its share', () => {
    expect(shareOf(follow(SHARED, { groupIds: [] }), 'g-1')).toBeNull();
  });

  it('a new season ends the share (the server drops it then too)', () => {
    const next = follow(SHARED, { season: { state: 'before', startsOn: '2027-06-01' } });
    expect(shareOf(next, 'g-1')).toBeNull();
    expect(follow(SHARED, {})).toBe(SHARED);
  });

  it('a share the server holds and this phone does not is taken up, while weight is on', () => {
    const adopted = follow(weighed(100, 98), { server: { counts: -1.6 } });
    expect(shareOf(adopted, 'g-1')).toEqual({ season: MAY, sent: null, counts: -1.6 });
    expect(percentToSend(adopted, 'g-1', RUNNING)).toBe(-2);
    expect(follow(WEIGHT_OFF, { server: { counts: -1.6 } })).toEqual(WEIGHT_OFF);
  });
});

describe('the figures the person sees (PRD-003 US-303)', () => {
  it('the board starts from 0 and counts at most 1% in the first week; a rise in full', () => {
    expect(firstWeekCounts(-0.6)).toBe(-0.6);
    expect(firstWeekCounts(-2.4)).toBe(-1);
    expect(firstWeekCounts(0.8)).toBe(0.8);
  });

  it('shows both figures, in the PRD’s words', () => {
    expect(bothFigures(-2.4, -1.6, MAY)).toBe(
      '−2.4% since 1 May. On the board: −1.6%. At most 1% a week counts.',
    );
    expect(bothFigures(null, -1.6, MAY)).toContain('On the board: −1.6%.');
    expect(bothFigures(null, null, MAY)).toBeNull();
  });
});
