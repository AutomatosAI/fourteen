// A private turn's call (api.ts): the coach in the path, the body exactly `{ text }`, and a
// refusal before the stream thrown as the server answered it.

import { describe, expect, it } from 'vitest';

import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { sendTurn } from '../api';
import { coachOf, coachParam, threadPath } from '../coaches';

describe('a private turn', () => {
  it('posts { text } to the coach’s path', async () => {
    const server = fakeServer({ 'POST /v1/coaches/chef/turns': { status: 200, body: {} } });
    await sendTurn(server.client, 'chef', 'Dinner ideas?');
    expect(server.calls()).toEqual(['POST /v1/coaches/chef/turns']);
    expect(server.bodies()).toEqual([{ text: 'Dinner ideas?' }]);
  });

  it('throws a refusal before the stream', async () => {
    const server = fakeServer({ 'POST /v1/coaches/auto/turns': refused(429, 'limit_reached') });
    await expect(sendTurn(server.client, 'auto', 'Hi')).rejects.toMatchObject({ kind: 'limit' });
  });
});

describe('the coaches by name', () => {
  it('reads only the five coaches from a route', () => {
    expect(coachOf('physio')).toBe('physio');
    expect(coachOf('sleep')).toBe('sleep');
    expect(coachOf('trainer')).toBe('trainer');
    expect(coachOf('agent-9')).toBeNull();
    expect(coachParam({ coach: 'auto' })).toBe('auto');
    expect(coachParam({ coach: ['auto'] })).toBeNull();
    expect(threadPath('chef')).toBe('/coaches/chef');
  });
});
