// The style's corners under the shape's radius names (types.ts RadiusName), plus the input
// field's, which the template keeps beside them. Fourteen's field takes its control radius.

import { FOURTEEN_RADII } from './fourteen';
import type { Radii, StyleId } from './types';

export type StyleRadii = Radii & { readonly input: number };

export const STYLE_RADII = Object.freeze({
  fourteen: Object.freeze({ ...FOURTEEN_RADII, input: FOURTEEN_RADII.control }),
}) satisfies Readonly<Record<StyleId, StyleRadii>>;
