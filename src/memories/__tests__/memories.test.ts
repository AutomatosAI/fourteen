// What Auto knows (api.ts, words.ts): the list read with zod, one memory or all forgotten with no
// body, the date on the phone's clock, and what a failed "Forget all" says.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ApiError } from '../../api/errors';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { forgetAllMemories, forgetMemory, readMemories } from '../api';
import { MEMORIES_COPY } from '../strings';
import { forgetAllFailure, memoryDate } from '../words';

const ZONE = process.env.TZ;
beforeEach(() => {
  process.env.TZ = 'Europe/Lisbon';
});
afterEach(() => {
  process.env.TZ = ZONE;
});

const MEMORY = {
  id: 'mem-1',
  text: 'Knee is sore on hills.',
  createdAt: '2027-01-09T10:00:00.000Z',
};

describe('the memories calls', () => {
  it('reads the list, and forgets one or all with no body', async () => {
    const server = fakeServer({
      'GET /v1/memories': { status: 200, body: { memories: [MEMORY] } },
      'DELETE /v1/memories/mem-1': { status: 204 },
      'DELETE /v1/memories': { status: 204 },
    });
    expect(await readMemories(server.client)).toEqual([MEMORY]);
    await forgetMemory(server.client, 'mem-1');
    await forgetAllMemories(server.client);
    expect(server.calls()).toEqual([
      'GET /v1/memories',
      'DELETE /v1/memories/mem-1',
      'DELETE /v1/memories',
    ]);
    expect(server.bodies()).toEqual([undefined, undefined, undefined]);
  });

  it('refuses a list it cannot read', async () => {
    const server = fakeServer({
      'GET /v1/memories': { status: 200, body: { memories: [{ ...MEMORY, id: 'bad id!' }] } },
    });
    await expect(readMemories(server.client)).rejects.toBeInstanceOf(ApiError);
  });

  it('throws a half-done forget-all as the server answered it', async () => {
    const server = fakeServer({ 'DELETE /v1/memories': refused(502, 'automatos_unavailable') });
    await expect(forgetAllMemories(server.client)).rejects.toMatchObject({
      code: 'automatos_unavailable',
    });
  });
});

describe('the memories’ words', () => {
  it('dates a memory on the phone’s clock', () => {
    expect(memoryDate(MEMORY.createdAt)).toBe('9 January');
    expect(memoryDate('2027-01-09T23:30:00.000Z')).toBe('9 January');
    expect(memoryDate('not a time')).toBe('');
  });

  it('says one is running, or some are left with Try again', () => {
    expect(
      forgetAllFailure(new ApiError('conflict', { status: 409, code: 'forget_in_progress' })),
    ).toEqual({
      words: MEMORIES_COPY.busy,
      tryAgain: false,
    });
    expect(
      forgetAllFailure(new ApiError('server', { status: 502, code: 'automatos_unavailable' })),
    ).toEqual({
      words: MEMORIES_COPY.someLeft,
      tryAgain: true,
    });
  });
});
