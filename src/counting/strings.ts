// User-facing copy for "Count me in Fourteen's totals" (PRD-004 US-417): what is counted, in one
// plain line, and that nobody is named in what is kept.

import { APP_NAME } from '../brand/strings';

export const COUNTING_COPY = Object.freeze({
  title: `Count me in ${APP_NAME}’s totals`,
  detail: `Each week we count who opened ${APP_NAME}, checked in by hand, answered the dry question or used a coach. Then we keep only totals, with no names.`,
  /** The person has not agreed to the wording that names the count. */
  notAgreed: 'You’re not counted yet: you haven’t agreed to the lines that say so.',
});
