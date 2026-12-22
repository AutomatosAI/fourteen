// The typed accessor: a look and a colour scheme to the app's tokens. Screens get them through
// useTokens() (theme.tsx). The app paints one style, Fourteen, in four looks a person picks
// (looks.ts), each light and dark; Studio's palette (studio-source.ts) stays only as the shape's
// source and is painted nowhere.

import { lookTokens } from './fourteen';
import type { ColourScheme, LookId, StyleId, Tokens } from './types';

/** Every style the app paints: one, Fourteen (its type, radii and controls). */
export const STYLE_IDS: readonly StyleId[] = Object.freeze(['fourteen']);

/** A look light or dark: the same object each time, so memoised styles hold. */
export function tokensFor(look: LookId, scheme: ColourScheme): Tokens {
  return lookTokens(look, scheme);
}

export { DEFAULT_LOOK, LOOK_IDS } from './looks';
export {
  AVATAR_ROLES,
  FOURTEEN_ROLES,
  LOOK_ROLES,
  TEXT_ROLES,
  type AvatarRole,
  type FourteenRoleName,
  type FourteenRoles,
  type MeaningRoleName,
  type TextRole,
} from './fourteen-roles';
export type { LitName, LitPair, Relief } from './depth-source';
export type {
  ColourName,
  ColourScheme,
  Colours,
  Depth,
  DepthLayer,
  DepthName,
  LookId,
  RadiusName,
  Radii,
  ShadowLayer,
  ShadowName,
  Shadows,
  SpaceName,
  Spacing,
  StyleId,
  ThreadPaint,
  Tokens,
} from './types';
