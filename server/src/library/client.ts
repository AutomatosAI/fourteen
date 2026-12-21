// What the moves library reads from Fourteen's own copy of wger (PRD-006; CATALOGUE_URL), and nothing
// else:
//
//   GET {copy}/api/v2/exerciseinfo/?limit=50&offset={n}&ordering=id   a page of exercises
//   GET {copy}/api/v2/license/                                         the names behind the licence numbers
//   GET a picture's 400-pixel copy, from the copy's own origin
//
// The same bounded GET the pictures of the moves and the foods use (moves/transport.ts: https only,
// public addresses only, a time limit and a size cap, no redirect), held to the copy's origin
// (moves/wger.ts, `onlyFrom`). Every answer is untrusted: the page is read with zod, each exercise on
// its own (read.ts), so one that cannot be read takes no other with it. The page's own `next` address
// is never followed: the next offset is worked out here. Only a page's offset is ever sent. A first page
// with no exercises at all is a copy that cannot be read, never a copy with no moves (job.ts).

import { z } from 'zod';

import type { ReadPicture } from '../moves/picture.js';
import { WgerError, type Get } from '../moves/transport.js';
import { json, licenceNames, onlyFrom, pictureBytesFrom } from '../moves/wger.js';
import { libraryMoveOf, type LibraryMove } from './read.js';

/** Exercises asked for at once: a page of them is about half a megabyte, well under the JSON cap. */
export const PAGE_SIZE = 50;

const Page = z.object({ next: z.string().nullable(), results: z.array(z.unknown()).max(PAGE_SIZE) });

export type LibraryPage = Readonly<{
  /** The page's exercises that may be shown. */
  moves: readonly LibraryMove[];
  /** True while the copy has exercises past this page. */
  more: boolean;
}>;

export type ReadLibraryPicture = ReadPicture & Readonly<{ bytes: Buffer }>;

export interface LibraryCopy {
  /** The page of exercises from `offset`, in the copy's order of numbers. A failure is a WgerError, and
   * so is an empty first page. */
  page(offset: number): Promise<LibraryPage>;
  /** A picture's bytes, from its address on the copy (read.ts), checked as a picture (moves/picture.ts). */
  picture(address: string): Promise<ReadLibraryPicture>;
}

const isMove = (move: LibraryMove | null): move is LibraryMove => move !== null;

export function createLibraryCopy(options: Readonly<{ baseUrl: string; get: Get }>): LibraryCopy {
  const under = (path: string): URL => new URL(`${options.baseUrl}${path}`);
  const get = onlyFrom(options.baseUrl, options.get);
  const page = async (offset: number): Promise<LibraryPage> => {
    const url = under('/api/v2/exerciseinfo/');
    url.search = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset), ordering: 'id' }).toString();
    const found = await json(get, url, Page);
    if (offset === 0 && found.results.length === 0) throw new WgerError('unreadable');
    const names = await licenceNames(get, under);
    const moves = found.results.map((one) => libraryMoveOf(one, names, under)).filter(isMove);
    return { moves, more: found.next !== null && found.results.length > 0 };
  };
  return Object.freeze({ page, picture: (address: string) => pictureBytesFrom(get, under('/'), address) });
}
