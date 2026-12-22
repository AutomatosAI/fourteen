// What a row's square holds (PRD-009 US-901, US-902), and the line under a list that says where its
// pictures are from. A recipe has its small picture, or a drawn plate; a workout has its move's
// picture, or its kit's icon. A server before pictures sends none at all, and the row has no square:
// it is as it was. Pure.

import { MOVES_COPY } from '../../moves/strings';
import { KITS } from '../ask';
import type { Content, ContentKind } from '../content';
import type { RecipePicture, WorkoutPicture } from '../picture';
import { BOOK_COPY } from '../strings';

export type Kit = (typeof KITS)[number];

export type Stand =
  | Readonly<{ kind: 'recipe'; id: string }>
  | Readonly<{ kind: 'plate' }>
  /** `kit` stands in while the picture is on its way, and if it can't be read. */
  | Readonly<{ kind: 'move'; id: string; kit: Kit }>
  | Readonly<{ kind: 'kit'; kit: Kit }>;

type AnyPicture = RecipePicture | WorkoutPicture | null | undefined;

/** A recipe's picture, and never a workout's. */
export const recipePictureOf = (picture: AnyPicture): RecipePicture | null =>
  picture != null && 'small' in picture ? picture : null;

export function recipeStand(picture: AnyPicture): Stand | null {
  if (picture === undefined) return null;
  const read = recipePictureOf(picture);
  return read === null ? { kind: 'plate' } : { kind: 'recipe', id: read.small };
}

export function workoutStand(picture: AnyPicture, kit: Kit): Stand | null {
  if (picture === undefined) return null;
  return picture !== null && 'move' in picture
    ? { kind: 'move', id: picture.id, kit }
    : { kind: 'kit', kit };
}

const GYM =
  /\b(barbells?|benche?s?|machines?|racks?|cables?|gym|kettlebells?|rower|rowing|bikes?|treadmill)\b/;

/**
 * A workout in the book names its kit in words: the kind of kit they come to. Words for none of the
 * four (a mat, a chair) are no kit.
 */
export function kitOf(words: readonly string[]): Kit {
  const said = words.join(', ').toLowerCase();
  if (GYM.test(said)) return 'gym';
  if (/dumb-?bell/.test(said)) return 'dumbbells';
  return /\bbands?\b/.test(said) ? 'band' : 'none';
}

/** A saved or shared item's square. */
export function itemStand(
  item: Readonly<{ content: Content; picture?: AnyPicture }>,
): Stand | null {
  const { content, picture } = item;
  return content.kind === 'recipe'
    ? recipeStand(picture)
    : workoutStand(picture, kitOf(content.kit));
}

/** The line under a list of rows: only when one of them has a picture. */
export function listNote(
  kind: ContentKind,
  stands: readonly (Stand | null | undefined)[],
): string | null {
  if (kind === 'recipe') {
    return stands.some((each) => each?.kind === 'recipe') ? BOOK_COPY.picturesByAi : null;
  }
  return stands.some((each) => each?.kind === 'move') ? MOVES_COPY.rowsFrom : null;
}
