// The library's three calls (api.ts): what is sent, and where.

import { describe, expect, it } from 'vitest';

import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { readFilters, readLibraryMove, searchLibrary } from '../api';
import { libraryMove, summary } from './fixtures';

describe('the search', () => {
  it('sends the words in a body, trimmed, blank as none, with the filters and the place to start', async () => {
    const server = fakeServer({
      'POST /v1/moves/library/search': { status: 200, body: { moves: [summary()], next: null } },
    });
    const page = await searchLibrary(
      server.client,
      { search: '  squat ', muscle: 'Quads', kit: null },
      40,
    );
    expect(page.moves.map((move) => move.name)).toEqual(['Goblet squat']);
    await searchLibrary(server.client, { search: '   ', muscle: null, kit: 'Bench' }, 0);
    expect(server.bodies()).toEqual([
      { search: 'squat', muscle: 'Quads', kit: null, from: 40 },
      { search: null, muscle: null, kit: 'Bench', from: 0 },
    ]);
  });
});

describe('the filters and one move', () => {
  it('are read from the server’s own routes', async () => {
    const server = fakeServer({
      'GET /v1/moves/library/filters': { status: 200, body: { muscles: ['Quads'], kit: [] } },
      'GET /v1/moves/library/3': { status: 200, body: { move: libraryMove() } },
    });
    expect(await readFilters(server.client)).toEqual({ muscles: ['Quads'], kit: [] });
    expect((await readLibraryMove(server.client, 3)).name).toBe('Goblet squat');
    expect(server.calls()).toEqual(['GET /v1/moves/library/filters', 'GET /v1/moves/library/3']);
  });

  it('fail on a move that may not be shown, or one the server does not have', async () => {
    const server = fakeServer({
      'GET /v1/moves/library/3': { status: 200, body: { move: libraryMove({ name: '' }) } },
      'GET /v1/moves/library/4': refused(404, 'not_found'),
    });
    await expect(readLibraryMove(server.client, 3)).rejects.toMatchObject({
      kind: 'invalid_response',
    });
    await expect(readLibraryMove(server.client, 4)).rejects.toMatchObject({ kind: 'not_found' });
  });
});
