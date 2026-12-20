// What Fourteen reads from wger, the open exercise database (PRD-004 US-414), and nothing else:
//
//   GET {base}/api/v2/exerciseinfo/{id}/   one exercise: its pictures and its words in each language
//   GET {base}/api/v2/license/             the names behind the licence numbers
//   GET the picture's 400-pixel copy, from the same host
//
// Every answer is untrusted: checked with zod, a picture read from its own bytes (picture.ts), words
// made plain text (words.ts), a licence only from the fixed list (licences.ts). A picture's address is
// used for its path alone, on the base's own origin: one on another host or port is refused, and the
// address is checked again as it is asked for. The picture used is the one the list names by its
// uuid (list.ts), main or not: wger's main picture can change to an upload nobody here looked at.
// When the named one is gone, marked as made by a model, or under a licence not on the list, the
// exercise has no picture. Only an exercise's number is ever sent.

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
  /** The exercise, with the one picture of it that was looked at (`picture`, its uuid). */
  exercise(id: number, picture: string): Promise<FetchedMove>;
}

const text = z.string().nullish();
/** One picture of an exercise, as exerciseinfo gives it (the moves library reads them too). */
export const Image = z.object({
  uuid: z.string(),
  is_main: z.boolean().catch(false),
  is_ai_generated: z.boolean(),
  license: z.number().int(),
  license_author: text,
  thumbnails: z.object({ medium: z.string() }).nullable(),
});
/** An exercise's words in one language. */
export const Translation = z.object({ language: z.number().int(), description: z.string(), license: z.number().int(), license_author: text });
const Exercise = z.object({ id: z.number().int(), images: z.array(Image), translations: z.array(Translation) });
const Licences = z.object({ results: z.array(z.object({ id: z.number().int(), short_name: z.string() })) });

/** wger's licence numbers to their short names. */
export type Names = ReadonlyMap<number, string>;

/** A JSON answer read with `schema`; anything else is a WgerError (catalogue/client.ts reads foods with it too). */
export async function json<S extends z.ZodType>(get: Get, url: URL, schema: S): Promise<z.output<S>> {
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
export function usedLicence(names: Names, id: number): string | null {
  const name = names.get(id);
  return name !== undefined && licenceAddressOf(name) !== null ? name : null;
}

/** The picture's path and query put on a copy of the base. They are set on it, never resolved against
 * it: a path that starts with two slashes would be read there as another host. */
export function pictureUrl(base: URL, address: string): URL {
  let given: URL;
  try {
    given = new URL(address, base);
  } catch {
    throw new WgerError('unreadable', 200);
  }
  if (given.host !== base.host || given.username !== '' || given.password !== '') throw new WgerError('refused');
  const url = new URL(base);
  url.pathname = given.pathname;
  url.search = given.search;
  return url;
}

/** Every call goes through here: the address as it will be asked for must be the base's own origin.
 * The transport then holds that same address, and what its name leads to, to a public one. */
export function onlyFrom(baseUrl: string, get: Get): Get {
  const { origin } = new URL(baseUrl);
  return (url, ask) => (url.origin === origin && url.username === '' && url.password === '' ? get(url, ask) : Promise.reject(new WgerError('refused')));
}

/** The names behind wger's licence numbers, read from `base` through `get`. */
export async function licenceNames(get: Get, under: (path: string) => URL): Promise<Names> {
  const licences = await json(get, under('/api/v2/license/'), Licences);
  return new Map(licences.results.map((one) => [one.id, one.short_name.trim()]));
}

/** A picture's 400-pixel copy read from its address on the base, checked as a picture (picture.ts). */
export async function pictureBytesFrom(get: Get, base: URL, address: string): Promise<ReadPicture & Readonly<{ bytes: Buffer }>> {
  const { type, bytes } = await get(pictureUrl(base, address), { accept: PICTURE_TYPES, maxBytes: PICTURE_MAX_BYTES });
  const read = pictureOf(bytes, type);
  if (read === null) throw new WgerError('not_a_picture', 200);
  return { ...read, bytes };
}

/** The English words of an exercise, when it has them. */
export const englishOf = <T extends Readonly<{ language: number }>>(translations: readonly T[]): T | undefined =>
  translations.find((one) => one.language === ENGLISH);

function stepsFrom(exercise: z.output<typeof Exercise>, names: Names): FetchedSteps | null {
  const english = englishOf(exercise.translations);
  if (english === undefined) return null;
  const licence = usedLicence(names, english.license);
  const steps = licence === null ? null : stepsOf(english.description);
  return licence === null || steps === null ? null : { steps, licence, author: authorOf(english.license_author) };
}

async function pictureFrom(get: Get, base: URL, exercise: z.output<typeof Exercise>, names: Names, picture: string): Promise<FetchedPicture | null> {
  const main = exercise.images.find((one) => one.uuid === picture);
  if (main === undefined || main.is_ai_generated || main.thumbnails === null) return null;
  const licence = usedLicence(names, main.license);
  if (licence === null) return null;
  const read = await pictureBytesFrom(get, base, main.thumbnails.medium);
  return { ...read, licence, author: authorOf(main.license_author) };
}

export function createWger(options: Readonly<{ baseUrl: string; get: Get }>): Wger {
  const under = (path: string): URL => new URL(`${options.baseUrl}${path}`);
  const get = onlyFrom(options.baseUrl, options.get);
  const exercise = async (id: number, picture: string): Promise<FetchedMove> => {
    const found = await json(get, under(`/api/v2/exerciseinfo/${id}/`), Exercise);
    if (found.id !== id) throw new WgerError('unreadable', 200);
    const names = await licenceNames(get, under);
    return {
      source: under(`/en/exercise/${id}/view`).toString(),
      steps: stepsFrom(found, names),
      picture: () => pictureFrom(get, under('/'), found, names, picture),
    };
  };
  return Object.freeze({ exercise });
}
