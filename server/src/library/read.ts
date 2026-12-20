// One exercise of Fourteen's copy of wger as the moves library keeps it (PRD-006 US-602), read from
// wger's own shape (`exerciseinfo`) with nothing taken on trust. Pure: no I/O.
//
// An exercise is in the library only with English words under a licence on the fixed list
// (moves/licences.ts): its name, made plain text and one line, is wger's words as much as its steps
// are, so a move whose words may not be used is not shown at all. Its steps are used whole or not at
// all (moves/words.ts, `stepsOf`); a name that breaks the book's word rules leaves the move out.
// Muscles and kit are names, made plain text and one line, each kept once.
//
// Its picture is one of its own that wger does not mark as made by a model, under a licence on the
// list, with a 400-pixel copy on the copy's own origin (moves/wger.ts, `pictureUrl`): the main one
// first, else the first such. Nobody here looked at it, unlike the checked list's (moves/list.ts).

import { z } from 'zod';

import { breaksWordRules } from '../book/content.js';
import { moveKeyOf } from '../moves/list.js';
import { authorOf, plainLineOf, stepsOf } from '../moves/words.js';
import { englishOf, Image, pictureUrl, Translation, usedLicence, type Credited, type Names } from '../moves/wger.js';

/** The longest name a library move keeps; a longer one leaves the move out. */
export const LIBRARY_NAME_MAX = 100;
/** The longest muscle or kind of kit kept; a longer one is left out. */
export const LABEL_MAX = 60;
/** The most muscles, or kinds of kit, one move keeps: wger lists far fewer. */
export const LABELS_MAX = 12;
/** The longest picture address kept (its path and query on the copy). */
export const ADDRESS_MAX = 500;

const Named = z.object({ name: z.string(), name_en: z.string().nullish() });
const Exercise = z.object({
  id: z.number().int().positive().max(2_147_483_647),
  muscles: z.array(Named),
  muscles_secondary: z.array(Named),
  equipment: z.array(z.object({ name: z.string() })),
  images: z.array(Image),
  translations: z.array(Translation.extend({ name: z.string() })),
});
const PictureUuid = z.uuid();

export type LibraryPicture = Credited & Readonly<{ uuid: string; address: string }>;

export type LibraryMove = Readonly<{
  /** wger's number for the exercise in the copy. */
  id: number;
  name: string;
  /** The name as a move's name is looked up (moves/list.ts, `moveKeyOf`). */
  key: string;
  muscles: readonly string[];
  /** The muscles it works besides, none of them in `muscles`. */
  also: readonly string[];
  kit: readonly string[];
  /** The credit of the name and the steps: the English words'. */
  words: Credited;
  steps: readonly string[] | null;
  picture: LibraryPicture | null;
  /** The exercise's page on the copy, for the credit. */
  source: string;
}>;

/** Where the copy's addresses hang off. */
export type Under = (path: string) => URL;

const labelOf = (one: z.output<typeof Named>): string | null => {
  const english = one.name_en?.trim() ?? '';
  return plainLineOf(english === '' ? one.name : english, LABEL_MAX);
};

/** Each name once, in wger's order, none of `besides`, at most LABELS_MAX. */
function labelsOf(names: readonly (string | null)[], besides: readonly string[] = []): readonly string[] {
  const kept = names.filter((name): name is string => name !== null && !besides.includes(name));
  return [...new Set(kept)].slice(0, LABELS_MAX);
}

/** The picture's address on the copy as its path and query; null when it is anywhere else. */
function addressOn(under: Under, address: string): string | null {
  try {
    const url = pictureUrl(under('/'), address);
    const path = `${url.pathname}${url.search}`;
    return path.length <= ADDRESS_MAX ? path : null;
  } catch {
    return null;
  }
}

function pictureFrom(images: readonly z.output<typeof Image>[], names: Names, under: Under): LibraryPicture | null {
  const usable = images.flatMap((one) => {
    const licence = usedLicence(names, one.license);
    const address = one.thumbnails === null ? null : addressOn(under, one.thumbnails.medium);
    const ok = !one.is_ai_generated && licence !== null && address !== null && PictureUuid.safeParse(one.uuid).success;
    return ok ? [{ main: one.is_main, picture: { uuid: one.uuid.toLowerCase(), address, licence, author: authorOf(one.license_author) } }] : [];
  });
  return (usable.find((one) => one.main) ?? usable[0])?.picture ?? null;
}

/** The exercise as the library keeps it, or null when it may not be shown. */
export function libraryMoveOf(value: unknown, names: Names, under: Under): LibraryMove | null {
  const read = Exercise.safeParse(value);
  if (!read.success) return null;
  const exercise = read.data;
  const english = englishOf(exercise.translations);
  const licence = english === undefined ? null : usedLicence(names, english.license);
  const name = english === undefined ? null : plainLineOf(english.name, LIBRARY_NAME_MAX);
  if (english === undefined || licence === null || name === null || breaksWordRules([name])) return null;
  const muscles = labelsOf(exercise.muscles.map(labelOf));
  return {
    id: exercise.id,
    name,
    key: moveKeyOf(name),
    muscles,
    also: labelsOf(exercise.muscles_secondary.map(labelOf), muscles),
    kit: labelsOf(exercise.equipment.map((one) => plainLineOf(one.name, LABEL_MAX))),
    words: { licence, author: authorOf(english.license_author) },
    steps: stepsOf(english.description),
    picture: pictureFrom(exercise.images, names, under),
    source: under(`/en/exercise/${exercise.id}/view`).toString(),
  };
}
