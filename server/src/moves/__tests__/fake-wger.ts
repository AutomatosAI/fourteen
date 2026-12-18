// wger as the tests have it: its three answers, in its own shapes, at the transport's port (`Get`),
// so no test opens a socket. What was asked for is kept, to see what leaves the server.

import { WgerError, type Ask, type Get, type Got } from '../transport.js';
import { png } from './pictures.js';

export const BASE = 'https://wger.example.test';
export const LICENCES = [
  { id: 1, full_name: ' Creative Commons Attribution Share Alike 3', short_name: 'CC-BY-SA 3', url: 'https://licences.example.test/3' },
  { id: 2, full_name: 'Creative Commons Attribution Share Alike 4', short_name: 'CC-BY-SA 4', url: 'https://licences.example.test/4' },
  { id: 9, full_name: 'All rights reserved', short_name: 'ARR', url: 'https://licences.example.test/9' },
];

/** The picture the tests' list names, and another uploaded later. */
export const LOOKED_AT = '6f1c2b0a-4d4e-4a8e-9b1a-1f2d3c4b5a69';
export const UPLOADED_LATER = '0c9e7d1a-2b3c-4d5e-8f60-718293a4b5c6';

export const image = (over: Readonly<Record<string, unknown>> = {}) => ({
  id: 71,
  uuid: LOOKED_AT,
  is_main: true,
  is_ai_generated: false,
  license: 2,
  license_author: 'Everkinetic',
  image: `${BASE}/media/exercise-images/203/one.png`,
  thumbnails: { small: `${BASE}/media/one.200.png`, medium: `${BASE}/media/exercise-images/203/one.400.png` },
  ...over,
});

export const english = (over: Readonly<Record<string, unknown>> = {}) => ({
  language: 2,
  name: 'Goblet Squat',
  description: '<p>Hold it at your chest.</p><ol><li>Sit down between your knees.</li><li>Stand up.</li></ol>',
  license: 1,
  license_author: 'A Writer',
  ...over,
});

export const exercise = (id: number, over: Readonly<Record<string, unknown>> = {}) => ({
  id,
  uuid: 'x',
  license: LICENCES[1],
  images: [image()],
  translations: [{ ...english(), language: 1, description: '<p>Deutsch</p>' }, english()],
  ...over,
});

export type FakeWgerWorld = {
  asked: string[];
  asks: Ask[];
  exercises: Map<number, unknown>;
  picture: Got;
  failing: WgerError | null;
  pictureFailing: WgerError | null;
};

const jsonOf = (value: unknown): Got => ({ type: 'application/json', bytes: Buffer.from(JSON.stringify(value)) });

export function fakeWger(): Readonly<{ world: FakeWgerWorld; get: Get }> {
  const world: FakeWgerWorld = {
    asked: [],
    asks: [],
    exercises: new Map(),
    picture: { type: 'image/png', bytes: png(40, 30) },
    failing: null,
    pictureFailing: null,
  };
  const answer = (url: URL): Got => {
    if (world.failing !== null) throw world.failing;
    if (url.pathname === '/api/v2/license/') return jsonOf({ results: LICENCES });
    const id = /^\/api\/v2\/exerciseinfo\/(\d+)\/$/.exec(url.pathname)?.[1];
    if (id !== undefined) {
      const found = world.exercises.get(Number(id));
      if (found === undefined) throw new WgerError('refused', 404);
      return jsonOf(found);
    }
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
