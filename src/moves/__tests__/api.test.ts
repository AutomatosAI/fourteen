// The two calls (api.ts): what is sent, and which bytes are ever drawn.

import { describe, expect, it } from 'vitest';

import { createApiClient } from '../../api/client';
import { bytesReply, fakeTransport, SERVER } from '../../api/__tests__/fake-transport';
import { fakeServer } from '../../onboarding/__tests__/fake-server';
import { lookUpMoves, PICTURE_MOST_BYTES, pictureUri, readPicture } from '../api';
import { answered } from './fixtures';

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]);

function clientOf(bytes: Uint8Array) {
  const transport = fakeTransport(() => bytesReply(200, bytes));
  const client = createApiClient({ server: SERVER, getToken: async () => 'token', transport });
  return { client, transport };
}

describe('the lookup', () => {
  it('sends the names and nothing else', async () => {
    const server = fakeServer({
      'POST /v1/moves/lookup': { status: 200, body: { moves: [answered()] } },
    });
    const moves = await lookUpMoves(server.client, ['Goblet squat', 'Plank']);
    expect(moves.map((move) => move.name)).toEqual(['Goblet squat']);
    expect(server.bodies()).toEqual([{ names: ['Goblet squat', 'Plank'] }]);
  });

  it('fails on a server that has no such route, for the screen to say nothing about', async () => {
    await expect(lookUpMoves(fakeServer({}).client, ['Plank'])).rejects.toThrow();
  });
});

describe('a picture', () => {
  it('is drawn as a JPEG or a PNG by its first bytes', () => {
    expect(pictureUri(JPEG)).toMatch(/^data:image\/jpeg;base64,/);
    expect(pictureUri(PNG)).toMatch(/^data:image\/png;base64,/);
  });

  it.each(['<svg xmlns="x"/>', '<html></html>', 'GIF89a....', ''])(
    'is never drawn from anything else (%s)',
    (text) => {
      expect(() => pictureUri(new TextEncoder().encode(text))).toThrow();
    },
  );

  it('is asked for by its id on our own server, and refused when too big', async () => {
    const small = clientOf(PNG);
    expect(await readPicture(small.client, 'p-1')).toEqual(PNG);
    expect(new URL(small.transport.calls[0]!.url).pathname).toBe('/v1/moves/pictures/p-1');
    const big = clientOf(new Uint8Array(PICTURE_MOST_BYTES + 1));
    await expect(readPicture(big.client, 'p-1')).rejects.toThrow();
  });
});
