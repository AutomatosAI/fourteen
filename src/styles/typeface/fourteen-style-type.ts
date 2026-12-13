// Fourteen's type for the template's slots: titles are the scale's title roles, each display slot
// the role nearest it by rank (the large slots Title 1, a status Title 2, a header and a card Title
// 3, a small card Title 4, a panel the label, a number Figure 1), body and mono at the design's
// faces, and a button's label the design's headline (Inter 600 17: "row names, buttons"). Lost's
// decorative '404' is drawn in the display face, hidden from accessibility: a mark, not a level.

import type { FontWeight } from '../fonts';
import { FOURTEEN_STYLES, FOURTEEN_TYPE } from '../fourteen-type';
import type { TypeRole, TypeStyle } from '../type';
import { STYLE_FACES } from './faces';
import { roleStyle, styleTable, textStyle } from './text-style';
import {
  DISPLAY_SLOTS,
  type DisplaySlot,
  type StyleType,
  type TitleRole,
  type TypeOptions,
} from './types';

export const FOURTEEN_SLOT_ROLES: Readonly<Record<Exclude<DisplaySlot, 'lostNumber'>, TypeRole>> =
  Object.freeze({
    hero: 'title1',
    screenLg: 'title1',
    screen: 'title1',
    notRunning: 'title1',
    snag: 'title2',
    status: 'title2',
    header: 'title3',
    card: 'title3',
    cardSm: 'title4',
    brand: 'title3',
    panel: 'label',
    number: 'figure1',
  });

/** Lost's '404', in the display face. */
export const LOST_NUMBER = Object.freeze({ size: 160, leading: 0.9 });

/** Body text's line height: the design's body, 17/24. */
const BODY_LEADING = 24 / 17;

function display(slot: DisplaySlot): TypeStyle {
  if (slot !== 'lostNumber') return FOURTEEN_TYPE[FOURTEEN_SLOT_ROLES[slot]];
  return textStyle({ face: STYLE_FACES.fourteen.display.heading, ...LOST_NUMBER, tracking: 0 });
}

function body(size: number, weight: FontWeight = 400, options?: TypeOptions): TypeStyle {
  return roleStyle(STYLE_FACES.fourteen.body, size, weight, { leading: BODY_LEADING }, options);
}

function mono(size: number, weight: FontWeight = 600, options?: TypeOptions): TypeStyle {
  return roleStyle(STYLE_FACES.fourteen.mono, size, weight, { leading: BODY_LEADING }, options);
}

export const FOURTEEN_STYLE_TYPE: StyleType = Object.freeze({
  title: (role: TitleRole) => FOURTEEN_TYPE[role],
  display: styleTable(DISPLAY_SLOTS, display),
  body,
  mono,
  label: FOURTEEN_TYPE.label,
  eyebrow: FOURTEEN_TYPE.eyebrow,
  button: FOURTEEN_STYLES.headline,
});
