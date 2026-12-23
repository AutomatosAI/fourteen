// Training together's calls: what each asks, and how its answer is read.

import { describe, expect, it } from 'vitest';

import examples from '../../../server/contract/together.json';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { joinRoom, leaveRoom, openRoom, readRoom, sendProgress, startRoom } from '../api';

const { waiting } = examples.rooms;
const DONE = { status: 204, body: undefined };

describe('a room’s calls', () => {
  it('open one with which workout alone, and join it', async () => {
    const server = fakeServer({
      'POST /v1/together': { status: 201, body: { together: waiting } },
      'POST /v1/together/r-1/join': { status: 200, body: { together: waiting } },
    });
    const source = { type: 'library', id: 'trainer-full-body-twenty' } as const;
    expect(await openRoom(server.client, source)).toEqual(waiting);
    expect(await joinRoom(server.client, 'r-1')).toEqual(waiting);
    expect(server.bodies()).toEqual([{ workout: source }, undefined]);
  });

  it('read the group’s room, or that there is none', async () => {
    const server = fakeServer({
      'GET /v1/together/current': { status: 200, body: { together: null } },
    });
    expect(await readRoom(server.client)).toEqual({ together: null });
  });

  it('start it, say how far the person is, and leave it', async () => {
    const server = fakeServer({
      'POST /v1/together/r-1/start': DONE,
      'POST /v1/together/r-1/progress': DONE,
      'POST /v1/together/r-1/leave': DONE,
    });
    await startRoom(server.client, 'r-1');
    await sendProgress(server.client, 'r-1', { state: 'going', step: 6 });
    await leaveRoom(server.client, 'r-1');
    expect(server.bodies()).toEqual([undefined, { state: 'going', step: 6 }, undefined]);
  });

  it('leave one that is not there any more: it is over, so there is nothing to say', async () => {
    const gone = fakeServer({ 'POST /v1/together/r-1/leave': refused(404, 'not_found') });
    await expect(leaveRoom(gone.client, 'r-1')).resolves.toBeUndefined();
    const down = fakeServer({ 'POST /v1/together/r-1/leave': refused(503, 'not_ready') });
    await expect(leaveRoom(down.client, 'r-1')).rejects.toMatchObject({ code: 'not_ready' });
  });

  it('fail with the server’s own code', async () => {
    const server = fakeServer({ 'POST /v1/together/r-1/join': refused(409, 'too_late') });
    await expect(joinRoom(server.client, 'r-1')).rejects.toMatchObject({ code: 'too_late' });
  });
});
