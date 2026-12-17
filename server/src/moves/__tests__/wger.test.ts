// What is taken from wger, and what is not.

import { describe, expect, it } from 'vitest';

import { createWger } from '../wger.js';
import type { WgerError } from '../transport.js';
import { BASE, english, exercise, fakeWger, image } from './fake-wger.js';
import { jpeg, png } from './pictures.js';

async function fetched(over: Readonly<Record<string, unknown>> = {}, change: (world: ReturnType<typeof fakeWger>['world']) => void = () => undefined) {
  const { world, get } = fakeWger();
  world.exercises.set(203, exercise(203, over));
  change(world);
  const found = await createWger({ baseUrl: BASE, get }).exercise(203);
  return { found, world };
}

const kindOf = async (run: Promise<unknown>): Promise<string> => run.then(() => 'none', (error: unknown) => (error as WgerError).kind);

describe('the exercise', () => {
  it('gives the main picture’s 400-pixel copy and the English steps, each with its credit', async () => {
    const { found, world } = await fetched();
    expect(found.source).toBe(`${BASE}/en/exercise/203/view`);
    expect(found.steps).toEqual({
      steps: ['Hold it at your chest.', 'Sit down between your knees.', 'Stand up.'],
      author: 'A Writer',
      licence: 'CC-BY-SA 3',
    });
    expect(await found.picture()).toEqual({ type: 'image/png', width: 40, height: 30, bytes: png(40, 30), author: 'Everkinetic', licence: 'CC-BY-SA 4' });
    expect(world.asked).toEqual([
      `${BASE}/api/v2/exerciseinfo/203/`,
      `${BASE}/api/v2/license/`,
      `${BASE}/media/exercise-images/203/one.400.png`,
    ]);
  });

  it('has no picture when there is no main one, a model made it, its licence is not used, or it has no copy', async () => {
    for (const images of [
      [],
      [image({ is_main: false })],
      [image({ is_ai_generated: true })],
      [image({ license: 9 })],
      [image({ license: 4242 })],
      [image({ thumbnails: null })],
    ]) {
      const { found, world } = await fetched({ images });
      expect(await found.picture()).toBeNull();
      expect(world.asked).toHaveLength(2);
    }
  });

  it('takes nothing on trust when wger does not say how a picture was made', async () => {
    expect(await kindOf(fetched({ images: [image({ is_ai_generated: undefined })] }))).toBe('unreadable');
  });

  it('has no steps without English ones, a licence, or words the book would take', async () => {
    for (const translations of [
      [],
      [english({ language: 1 })],
      [english({ license: 9 })],
      [english({ description: '' })],
      [english({ description: '<p>Burns calories.</p>' })],
    ]) {
      expect((await fetched({ translations })).found.steps).toBeNull();
    }
  });

  it('credits wger’s contributors when nobody is named', async () => {
    const { found } = await fetched({ images: [image({ license_author: null })], translations: [english({ license_author: '' })] });
    expect((await found.picture())?.author).toBe('wger contributors');
    expect(found.steps?.author).toBe('wger contributors');
  });

  it('asks for a picture on wger’s own host only, over https', async () => {
    const onHttp = await fetched({ images: [image({ thumbnails: { medium: 'http://wger.example.test/media/a.png' } })] });
    await onHttp.found.picture();
    expect(onHttp.world.asked.at(-1)).toBe(`${BASE}/media/a.png`);
    for (const medium of ['https://other.test/a.png', '//other.test/a.png', 'https://me:pw@wger.example.test/a.png', 'http://169.254.169.254/latest']) {
      const { found, world } = await fetched({ images: [image({ thumbnails: { medium } })] });
      expect(await kindOf(found.picture())).toBe('refused');
      expect(world.asked).toHaveLength(2);
    }
  });

  it('refuses bytes that are not the picture they are said to be', async () => {
    for (const picture of [
      { type: 'image/png', bytes: Buffer.from('<svg/>') },
      { type: 'image/png', bytes: jpeg(40, 30) },
      { type: 'text/html', bytes: png(4, 4) },
    ]) {
      const { found } = await fetched({}, (world) => Object.assign(world, { picture }));
      expect(await kindOf(found.picture())).toBe('not_a_picture');
    }
  });

  it('refuses an answer of another shape or about another exercise', async () => {
    expect(await kindOf(fetched({ id: 204 }))).toBe('unreadable');
    expect(await kindOf(fetched({ images: 'none' }))).toBe('unreadable');
  });
});
