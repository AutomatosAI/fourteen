// Whether the Train together key has room for the group's name beside its own words. Pure.

import { TOGETHER_START_COPY } from './strings';

/** The letters the key shows whole on a 375 pt phone at the usual text size. */
const KEY_LETTERS = 34;

export const nameFits = (group: string, fontScale: number): boolean =>
  [...TOGETHER_START_COPY.open(group)].length * Math.max(fontScale, 1) <= KEY_LETTERS;
