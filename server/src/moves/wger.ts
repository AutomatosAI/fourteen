// What Fourteen reads from wger, the open exercise database (PRD-004 US-414), and nothing else:
//
//   GET {base}/api/v2/exerciseinfo/{id}/   one exercise: its pictures and its words in each language
//   GET {base}/api/v2/license/             the names behind the licence numbers
//   GET the picture's 400-pixel copy, from the same host
//
// Every answer is untrusted: checked with zod, a picture read from its own bytes (picture.ts), words
// made plain text (words.ts), a licence only from the fixed list (licences.ts). A picture's address is
// used for its path alone, on the base's own host: one on another host is refused. A picture marked
// as made by a model, one that is not the main one, or one whose licence is not on the list is not
// used: the exercise then has no picture. Only an exercise's number is ever sent.

import { z } from 'zod';

import { authorOf, stepsOf } from './words.js';
import { licenceAddressOf } from './licences.js';
import { PICTURE_MAX_BYTES, pictureOf, type ReadPicture } from './picture.js';
import { WgerError, type Get } from './transport.js';

/** wger's own address, when WGER_BASE_URL is not set. */
export const DEFAULT_WGER_BASE_URL = 'https://wger.de';
/** wger's number for English. */
const ENGLISH = 2;
const JSON_MAX_BYTES = 2 * 1024 * 1024;
const JSON_TYPE = 'application/json';
const PICTURE_TYPES = 'image/png, image/jpeg';

export type Credited = Readonly<{ author: string; licence: string }>;
export type FetchedPicture = Credited & ReadPicture & Readonly<{ bytes: Buffer }>;
export type FetchedSteps = Credited & Readonly<{ steps: readonly string[] }>;
/** What wger has for an exercise now: null = nothing Fourteen may use. */
export type FetchedMove = Readonly<{
  /** The exercise's page on wger, for the credit. */
  source: string;
  steps: FetchedSteps | null;
  /** Reads the picture, or null when there is none to use. Its failure leaves the steps standing. */
  picture: () => Promise<FetchedPicture | null>;
}>;

export interface Wger {
  exercise(id: number): Promise<FetchedMove>;
}

const text = z.string().nullish();
const Image = z.object({
  is_main: z.boolean(),
  is_ai_generated: z.boolean(),
  license: z.number().int(),
  license_author: text,
  thumbnails: z.object({ medium: z.string() }).nullable(),
});
const Translation = z.object({ language: z.number().int(), description: z.string(), license: z.number().int(), license_author: text });
const Exercise = z.object({ id: z.number().int(), images: z.array(Image), translations: z.array(Translation) });
const Licences = z.object({ results: z.array(z.object({ id: z.number().int(), short_name: z.string() })) });

type Names = ReadonlyMap<number, string>;

async function json<S extends z.ZodType>(get: Get, url: URL, schema: S): Promise<z.output<S>> {
  const { type, bytes } = await get(url, { accept: JSON_TYPE, maxBytes: JSON_MAX_BYTES });
  if (!type.toLowerCase().startsWith(JSON_TYPE)) throw new WgerError('unreadable', 200);
  let value: unknown;
  try {
    value = JSON.parse(bytes.toString('utf8')) as unknown;
  } catch {
    throw new WgerError('unreadable', 200);
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new WgerError('unreadable', 200);
  return parsed.data;
}

/** The licence's name when it is one Fourteen uses; else null. */
function usedLicence(names: Names, id: number): string | null {
  const name = names.get(id);
  return name !== undefined && licenceAddressOf(name) !== null ? name : null;
}

/** The picture's path on the base's own host; another host is refused. */
function pictureUrl(base: URL, address: string): URL {
  let url: URL;
  try {
    url = new URL(address, base);
  } catch {
    throw new WgerError('unreadable', 200);
  }
  if (url.host !== base.host || url.username !== '' || url.password !== '') throw new WgerError('refused');
  return new URL(`${url.pathname}${url.search}`, base);
}

function stepsFrom(exercise: z.output<typeof Exercise>, names: Names): FetchedSteps | null {
  const english = exercise.translations.find((one) => one.language === ENGLISH);
  if (english === undefined) return null;
  const licence = usedLicence(names, english.license);
  const steps = licence === null ? null : stepsOf(english.description);
  return licence === null || steps === null ? null : { steps, licence, author: authorOf(english.license_author) };
}

async function pictureFrom(get: Get, base: URL, exercise: z.output<typeof Exercise>, names: Names): Promise<FetchedPicture | null> {
  const main = exercise.images.find((one) => one.is_main);
  if (main === undefined || main.is_ai_generated || main.thumbnails === null) return null;
  const licence = usedLicence(names, main.license);
  if (licence === null) return null;
  const { type, bytes } = await get(pictureUrl(base, main.thumbnails.medium), { accept: PICTURE_TYPES, maxBytes: PICTURE_MAX_BYTES });
  const read = pictureOf(bytes, type);
  if (read === null) throw new WgerError('not_a_picture', 200);
  return { ...read, bytes, licence, author: authorOf(main.license_author) };
}

export function createWger(options: Readonly<{ baseUrl: string; get: Get }>): Wger {
  const under = (path: string): URL => new URL(`${options.baseUrl}${path}`);
  const exercise = async (id: number): Promise<FetchedMove> => {
    const found = await json(options.get, under(`/api/v2/exerciseinfo/${id}/`), Exercise);
    if (found.id !== id) throw new WgerError('unreadable', 200);
    const licences = await json(options.get, under('/api/v2/license/'), Licences);
    const names: Names = new Map(licences.results.map((one) => [one.id, one.short_name.trim()]));
    return {
      source: under(`/en/exercise/${id}/view`).toString(),
      steps: stepsFrom(found, names),
      picture: () => pictureFrom(options.get, under('/'), found, names),
    };
  };
  return Object.freeze({ exercise });
}
