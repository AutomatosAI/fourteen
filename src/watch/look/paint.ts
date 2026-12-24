// What each look brings to the watch (PRD-009 US-907): its accent as the app's dark scheme has it for a
// session, the same accent lighter for the top of a lamp and darker for the wrist down, and the crown.
// All on black. __tests__/paint.test.ts holds them to the frames the watch was drawn with, and to
// contrast. scripts/generate-watch-theme.ts writes them for Swift.

import { LOOK_ROLES } from '../../styles/tokens/fourteen-roles';
import { LOOK_IDS } from '../../styles/tokens/looks';
import { DOWN_SHARE, LAMP_TOP_WHITE, WATCH_INK } from '../../styles/tokens/watch';
import type { LookId } from '../../styles/tokens/types';

export type WatchPaint = Readonly<
  Record<'accent' | 'lampTop' | 'accentDown' | 'crown', `#${string}`>
>;
export const WATCH_PAINT_NAMES = Object.freeze([
  'accent',
  'lampTop',
  'accentDown',
  'crown',
] as const);

const CHANNELS = [1, 3, 5] as const;
const HEX = 16;

/** One colour with so much of another in it, 0 to 1, as #RRGGBB. */
function mixed(colour: string, other: string, share: number): `#${string}` {
  const parts = CHANNELS.map((at) => {
    const [from, to] = [colour, other].map((one) => parseInt(one.slice(at, at + 2), HEX));
    return Math.round((from ?? 0) + ((to ?? 0) - (from ?? 0)) * share)
      .toString(HEX)
      .padStart(2, '0');
  });
  return `#${parts.join('').toUpperCase()}`;
}

function paintOf(look: LookId): WatchPaint {
  const { session, crown } = LOOK_ROLES[look].dark;
  return Object.freeze({
    accent: mixed(session, session, 0),
    lampTop: mixed(session, WATCH_INK.full, LAMP_TOP_WHITE),
    accentDown: mixed(session, WATCH_INK.ground, 1 - DOWN_SHARE),
    crown: mixed(crown, crown, 0),
  });
}

export const WATCH_PAINT: Readonly<Record<LookId, WatchPaint>> = Object.freeze(
  Object.fromEntries(LOOK_IDS.map((look) => [look, paintOf(look)])) as Record<LookId, WatchPaint>,
);
