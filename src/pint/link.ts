// The Pint button widget's link (US-308): fourteen://pint opens Today with `?sheet=pint`
// (src/navigation/outside-links.ts), and the pint bar opens its sheet once and takes the query
// away. The link carries nothing else, and nothing is sent until the person chooses on the sheet.
// Pure, so vitest loads it.

import { PINT_SHEET_PARAM, PINT_SHEET_VALUE } from '../navigation/outside-links';

export type RouteParams = Readonly<Record<string, string | string[] | undefined>>;

/** True when Today was opened to show the pint sheet. */
export function opensPintSheet(params: RouteParams): boolean {
  return params[PINT_SHEET_PARAM] === PINT_SHEET_VALUE;
}

/** The params that take the ask away again, so going back to Today does not open it twice. */
export const PINT_SHEET_DONE: Readonly<Record<string, undefined>> = Object.freeze({
  [PINT_SHEET_PARAM]: undefined,
});
