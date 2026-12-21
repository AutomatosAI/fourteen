// What the library asks the copy for (client.ts), and what it takes from the answers.

import { describe, expect, it } from 'vitest';

import { WgerError } from '../../moves/transport.js';
import { png } from '../../moves/__tests__/pictures.js';
import { createLibraryCopy, PAGE_SIZE } from '../client.js';
import { BASE, fakeCopy, libraryExercise } from './fake-copy.js';

function copyOf(count: number) {
  const { world, get } = fakeCopy();
  world.exercises = Array.from({ length: count }, (_, at) => libraryExercise(at + 1));
  return { world, copy: createLibraryCopy({ baseUrl: BASE, get }) };
}

const kindOf = async (run: Promise<unknown>): Promise<string> => run.then(() => 'none', (error: unknown) => (error as WgerError).kind);

describe('a page', () => {
  it('asks for one page by its offset, in the order of numbers, and the licences', async () => {
    const { world, copy } = copyOf(PAGE_SIZE + 3);
    const first = await copy.page(0);
    expect([first.moves.length, first.more]).toEqual([PAGE_SIZE, true]);
    expect(world.asked).toEqual([`${BASE}/api/v2/exerciseinfo/?limit=${PAGE_SIZE}&offset=0&ordering=id`, `${BASE}/api/v2/license/`]);
    const last = await copy.page(PAGE_SIZE);
    expect([last.moves.map((move) => move.id), last.more]).toEqual([[PAGE_SIZE + 1, PAGE_SIZE + 2, PAGE_SIZE + 3], false]);
  });

  it('never follows the address the page names for the next one', async () => {
    const { world, copy } = copyOf(PAGE_SIZE + 1);
    await copy.page(0);
    expect(world.asked.some((url) => url.includes('elsewhere'))).toBe(false);
  });

  it('leaves out an exercise it cannot read, and keeps the others', async () => {
    const { world, copy } = copyOf(3);
    world.exercises = [world.exercises[0], { id: 'x' }, null, world.exercises[2]];
    expect((await copy.page(0)).moves.map((move) => move.id)).toEqual([1, 3]);
  });

  it('fails as the copy fails, and on an answer that is not a page', async () => {
    const { world, copy } = copyOf(3);
    world.failing = new WgerError('timeout');
    expect(await kindOf(copy.page(0))).toBe('timeout');
    world.failing = null;
    world.exercises = Array.from({ length: PAGE_SIZE * 2 }, (_, at) => libraryExercise(at + 1));
    const tooMany = createLibraryCopy({
      baseUrl: BASE,
      get: () => Promise.resolve({ type: 'application/json', bytes: Buffer.from(JSON.stringify({ next: null, results: world.exercises })) }),
    });
    expect(await kindOf(tooMany.page(0))).toBe('unreadable');
  });

  it('fails as unreadable on a first page with no exercises at all, never as a copy with no moves', async () => {
    const { copy } = copyOf(0);
    expect(await kindOf(copy.page(0))).toBe('unreadable');
    const { copy: full } = copyOf(PAGE_SIZE);
    expect(await full.page(PAGE_SIZE)).toEqual({ moves: [], more: false });
  });
});

describe('a picture', () => {
  it('is read from its address on the copy and checked as a picture', async () => {
    const { world, copy } = copyOf(1);
    expect(await copy.picture('/media/one.400.png')).toEqual({ type: 'image/png', width: 40, height: 30, bytes: png(40, 30) });
    expect(world.asked).toEqual([`${BASE}/media/one.400.png`]);
    world.picture = { type: 'image/png', bytes: Buffer.from('<svg/>') };
    expect(await kindOf(copy.picture('/media/one.400.png'))).toBe('not_a_picture');
  });

  it('is never asked for from anywhere else', async () => {
    const { world, copy } = copyOf(1);
    expect(await kindOf(copy.picture('https://elsewhere.example.test/one.png'))).toBe('refused');
    expect(world.asked).toEqual([]);
  });
});
