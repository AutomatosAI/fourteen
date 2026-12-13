// The typed accessor: a colour scheme to the app's tokens. Screens get them through useTokens()
// (theme.tsx). The app paints one style, Fourteen (fourteen.ts), light and dark; Studio's palette
// (studio.ts) stays only as the shape's source and is painted nowhere.

import { fourteenTokens } from './fourteen';
import type { ColourScheme, StyleId, Tokens } from './types';

/** Every style the app paints, so a check over the looks covers each. */
export const STYLE_IDS: readonly StyleId[] = Object.freeze(['fourteen']);

export function tokensFor(_style: StyleId, scheme: ColourScheme): Tokens {
  return fourteenTokens(scheme);
}

export { FOURTEEN_ROLES, type FourteenRoleName, type FourteenRoles } from './fourteen-roles';
export type {
  ColourName,
  ColourScheme,
  Colours,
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
