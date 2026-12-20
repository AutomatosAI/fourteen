// Fourteen's copy of wger as the library's tests have it: its pages of exercises, its licences and a
// picture, in wger's own shapes, at the transport's port (`Get`), so no test opens a socket. What was
// asked for is kept, to see what leaves the server. The moves and their makers are made up.

import { WgerError, type Ask, type Get, type Got } from '../../moves/transport.js';
import { BASE, LICENCES, english, image } from '../../moves/__tests__/fake-wger.js';
import { png } from '../../moves/__tests__/pictures.js';

export { BASE };

/** wger's uuid for a picture of the exercise, made from its number. */
export const pictureUuid = (id: number): string => `6f1c2b0a-4d4e-4a8e-9b1a-${String(id).padStart(12, '0')}`;

/** An exercise as exerciseinfo lists it: kit and muscles of its own, a picture unless `over` says. */
export const libraryExercise = (id: number, over: Readonly<Record<string, unknown>> = {}) => ({
  id,
  uuid: 'x',
  category: { id: 10, name: 'Abs' },
  muscles: [{ id: 11, name: 'Biceps femoris', name_en: 'Hamstrings', is_front: false }],
  muscles_secondary: [{ id: 8, name: 'Gluteus maximus', name_en: 'Glutes', is_front: false }],
  equipment: [{ id: 10, name: 'Kettlebell' }],
  license: LICENCES[1],
  images: [image({ uuid: pictureUuid(id), thumbnails: { medium: `${BASE}/media/exercise-images/${id}/one.400.png` } })],
  translations: [{ ...english(), language: 1, name: 'Deutsch' }, english({ name: `Move ${id}` })],
  videos: [],
  ...over,
});

export type FakeCopyWorld = {
  asked: string[];
  asks: Ask[];
  /** In the copy's order of numbers. */
  exercises: unknown[];
  picture: Got;
  failing: WgerError | null;
  pictureFailing: WgerError | null;
};

const jsonOf = (value: unknown): Got => ({ type: 'application/json', bytes: Buffer.from(JSON.stringify(value)) });

function pageOf(world: FakeCopyWorld, url: URL): Got {
  const limit = Number(url.searchParams.get('limit'));
  const offset = Number(url.searchParams.get('offset'));
  const results = world.exercises.slice(offset, offset + limit);
  // An address the server must never follow: another host's.
  const next = offset + limit < world.exercises.length ? 'https://elsewhere.example.test/next' : null;
  return jsonOf({ count: world.exercises.length, next, previous: null, results });
}

export function fakeCopy(): Readonly<{ world: FakeCopyWorld; get: Get }> {
  const world: FakeCopyWorld = {
    asked: [],
    asks: [],
    exercises: [],
    picture: { type: 'image/png', bytes: png(40, 30) },
    failing: null,
    pictureFailing: null,
  };
  const answer = (url: URL): Got => {
    if (world.failing !== null) throw world.failing;
    if (url.pathname === '/api/v2/license/') return jsonOf({ results: LICENCES });
    if (url.pathname === '/api/v2/exerciseinfo/') return pageOf(world, url);
    if (world.pictureFailing !== null) throw world.pictureFailing;
    return world.picture;
  };
  const get: Get = async (url, ask) => {
    world.asked.push(url.toString());
    world.asks.push(ask);
    return Promise.resolve().then(() => answer(url));
  };
  return { world, get };
}
