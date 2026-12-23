// What the square beside a move holds (MoveThumb.tsx): the picture's id when there is a picture, and
// whether a tap opens anything. Pure.

import type { MoveHelp } from './schemas';

export type Thumb = Readonly<{ picture: string | null; opens: boolean }>;

/** What a tap opens: the picture or the steps, when there is either. */
export const howOf = (help: MoveHelp | null): MoveHelp | null =>
  help !== null && (help.picture !== null || help.steps !== null) ? help : null;

export function thumbOf(help: MoveHelp | null): Thumb {
  return { picture: help?.picture?.id ?? null, opens: howOf(help) !== null };
}
