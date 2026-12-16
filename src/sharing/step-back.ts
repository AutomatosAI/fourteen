// Step back (US-302), the steps without the screen: offered only by a server that names
// `steppedBack` (an older one has no such switch, and a PUT carrying it would be refused); turning
// it on or off changes that one switch and keeps the others as the person left them. Pure.

import type { Sharing } from './schemas';
import { STEP_BACK_COPY } from './strings';

/** Whether this server offers Step back: it named the switch in GET /v1/me/sharing. */
export function stepBackOffered(sharing: Sharing | undefined): boolean {
  return sharing?.steppedBack !== undefined;
}

/** The switches with Step back on or off; every other switch as it was. */
export function withSteppedBack(sharing: Sharing, on: boolean): Sharing {
  return { ...sharing, steppedBack: on };
}

/** The Settings row's line: what it does, or that it is on. */
export function stepBackSummary(sharing: Sharing): string {
  return sharing.steppedBack === true ? STEP_BACK_COPY.rowOn : STEP_BACK_COPY.rowLine;
}
