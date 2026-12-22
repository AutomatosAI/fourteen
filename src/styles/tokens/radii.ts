// The style's corners under the shape's radius names (types.ts RadiusName), plus the input
// field's and a key's, which are round at both ends (PRD-008). The shape's `control` keeps the
// file's step: it is the corner of a tile, a row and a menu, which are not keys.

import { FOURTEEN_RADII } from './fourteen';
import type { Radii, StyleId } from './types';

export type StyleRadii = Radii & { readonly input: number; readonly key: number };

export const STYLE_RADII = Object.freeze({
  fourteen: Object.freeze({
    ...FOURTEEN_RADII,
    input: FOURTEEN_RADII.full,
    key: FOURTEEN_RADII.full,
  }),
}) satisfies Readonly<Record<StyleId, StyleRadii>>;
