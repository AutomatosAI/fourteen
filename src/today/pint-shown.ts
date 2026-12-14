// Whether Today asks about drink at all (C-08, C-09; US-115): the pint button at its foot and the
// next morning's follow-up are for a person doing dry days. A person who turned dry days off in
// Your targets (`dry.doing` false) is not asked about drink anywhere. Pure.

import type { Today } from './schemas';

/** The pint button shows only for a person doing dry days. */
export function showsPintButton(today: Today): boolean {
  return today.dry.doing;
}

/** The next morning's follow-up shows when it is waiting, for a person doing dry days only. */
export function showsFollowUp(today: Today): boolean {
  return today.dry.doing && today.pint.followUp !== null;
}
