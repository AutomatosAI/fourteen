// The style's type (PRD-001 §4.6, D38): styleType(resolved) answers title, display, body, mono,
// label, eyebrow and button for the one layout the app paints, Fourteen's (fourteen-style-type.ts).
// Nothing is below 11 pt, and Dynamic Type stays on: these are plain text styles, and the Text
// primitive passes TEXT_SCALING (allowFontScaling true, uncapped) with every one of them.

import { FOURTEEN_STYLE_TYPE } from './fourteen-style-type';
import type { StyleType, TypeSource } from './types';

/** The type a resolved style paints with: one frozen value. */
export function styleType(_source: TypeSource): StyleType {
  return FOURTEEN_STYLE_TYPE;
}

export type { DisplaySlot, StyleType, TitleRole, TypeOptions, TypeSource } from './types';
export { DISPLAY_SLOTS, TITLE_ROLES } from './types';
