// What the phone paints (PRD-001 §4.6), for the app's one style: resolveStyle turns the look the
// person picked (look-choice.ts), Light / Dark / System, the phone's appearance and its Reduce
// Motion into one ResolvedStyle: the layout, the look, its tone, the token set every screen reads
// through useTokens(), the app's own roles (useRoles()), the radii, the type, the controls' sizes
// (tokens/controls.ts) and the motion rule. Pure: theme.tsx feeds it the phone. The template
// resolved five styles and installed themes here; Fourteen paints one style in four looks, light
// and dark, following the system setting unless a choice is kept (theme-choice.ts).

import type { ControlSizes } from '../controls';
import { resolveScheme, type SystemScheme, type ThemeChoice } from '../theme-choice';
import { STYLE_CONTROLS } from '../tokens/controls';
import { lookTokens } from '../tokens/fourteen';
import { LOOK_ROLES, type FourteenRoles } from '../tokens/fourteen-roles';
import { STYLE_RADII, type StyleRadii } from '../tokens/radii';
import type { ColourScheme, LookId, Tokens } from '../tokens/types';
import { styleType, type StyleType } from '../typeface/scale';

/** The one layout the app draws: the template's plain one, painted in Fourteen's palette. */
export type Layout = 'fourteen';

/** A box's edge (buttons, fields, cards, pills, rules): one point. */
export const EDGE_WIDTH = 1;

export type StyleInput = {
  /** The look the person picked (look-choice.ts). */
  readonly look: LookId;
  /** Light / Dark / System (theme-choice.ts). */
  readonly scheme: ThemeChoice;
  /** The phone's appearance, as useColorScheme() reports it. */
  readonly systemScheme: SystemScheme;
  /** The phone's Reduce Motion (reduce-motion.ts). */
  readonly reduceMotion: boolean;
};

/** Why loops are off: the phone's Reduce Motion. */
export type MotionReason = 'reduce-motion';

export type StyleMotion = {
  /** Loops may run. */
  readonly loops: boolean;
  readonly reason: MotionReason | null;
};

export type ResolvedStyle = {
  readonly layout: Layout;
  readonly look: LookId;
  readonly tone: ColourScheme;
  readonly tokens: Tokens;
  /** The app's own colour roles for the look and tone (tokens/fourteen-roles.ts). */
  readonly roles: FourteenRoles;
  readonly radii: StyleRadii;
  readonly type: StyleType;
  /** The controls' sizes (rule 3.5): buttons, icon buttons, fields, pills and segments. */
  readonly controls: ControlSizes;
  /** The width of a box's edge. */
  readonly edgeWidth: number;
  readonly motion: StyleMotion;
};

const LOOPING: StyleMotion = Object.freeze({ loops: true, reason: null });
const STILL_FOR_PHONE: StyleMotion = Object.freeze({ loops: false, reason: 'reduce-motion' });

/** Reduce Motion stops every loop. */
export function motionOf(reduceMotion: boolean): StyleMotion {
  return reduceMotion ? STILL_FOR_PHONE : LOOPING;
}

const TYPE = styleType({ layout: 'fourteen' });

export function resolveStyle(input: StyleInput): ResolvedStyle {
  const tone = resolveScheme(input.scheme, input.systemScheme);
  return Object.freeze({
    layout: 'fourteen',
    look: input.look,
    tone,
    tokens: lookTokens(input.look, tone),
    roles: LOOK_ROLES[input.look][tone],
    radii: STYLE_RADII.fourteen,
    type: TYPE,
    controls: STYLE_CONTROLS.fourteen,
    edgeWidth: EDGE_WIDTH,
    motion: motionOf(input.reduceMotion),
  });
}
