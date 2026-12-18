// A change to the week's dinners and the cache: its answer is written while the person who made it is
// on the phone, and never once they have left it.

import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { queryKeys } from '../../api/query-keys';
import { advanceGeneration } from '../../session/generation';
import { NO_DINNERS } from '../schemas';
import { weekChangeOf } from '../use-dinners';

vi.mock('../../app-state/session', () => ({ useApiClient: vi.fn() }));
vi.mock('../../onboarding/use-me', () => ({ useMe: vi.fn() }));

const WEEK = '2027-01-18';

describe("a change to the week's dinners", () => {
  it('writes what the server answered while the person is still here', async () => {
    const cache = new QueryClient();
    cache.setQueryData(queryKeys.dinners(WEEK), 'what was there');
    const change = weekChangeOf(cache, WEEK);
    change.write(await change.onMutate(), NO_DINNERS);
    expect(cache.getQueryData(queryKeys.dinners(WEEK))).toEqual(NO_DINNERS);
  });

  it('makes nothing in a cache that leaving has just cleared', async () => {
    const cache = new QueryClient();
    const change = weekChangeOf(cache, WEEK);
    change.write(await change.onMutate(), NO_DINNERS);
    expect(cache.getQueryData(queryKeys.dinners(WEEK))).toBeUndefined();
  });

  it('writes and reads nothing once the person has left', async () => {
    const cache = new QueryClient();
    const again = vi.spyOn(cache, 'invalidateQueries');
    const change = weekChangeOf(cache, WEEK);
    const live = await change.onMutate();
    advanceGeneration();
    change.write(live, NO_DINNERS);
    await change.onError(new Error('late'), undefined, live);
    expect(cache.getQueryData(queryKeys.dinners(WEEK))).toBeUndefined();
    expect(again).not.toHaveBeenCalled();
  });
});
