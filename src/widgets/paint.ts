// The widgets' colours (US-308), per look and scheme, from the app's tokens: never a colour of
// their own. A widget is a card on the home screen, so it is painted as the app paints a card:
// the card's fill, its words, the quiet words, and the three marks the week's card uses (a
// session, a dry day, the crown) on a track of the unlit dot. Every colour is solid (#RRGGBB):
// Android's widget views and the iPhone's Generated.swift take no see-through colour, so a token
// that carries an alpha is blended over the card first. __tests__/paint.test.ts holds the words at
// AA and the marks at 3 to 1 on the card in every look and scheme.

import { solidOver } from '../styles/contrast';
import { LOOK_COLOURS } from '../styles/tokens/fourteen';
import { LOOK_ROLES } from '../styles/tokens/fourteen-roles';
import { perLook } from '../styles/tokens/looks';
import type { ColourScheme, LookId } from '../styles/tokens/types';

export type WidgetPaintName = 'ground' | 'text' | 'muted' | 'session' | 'dry' | 'crown' | 'track';

/** Each a solid #RRGGBB. */
export type WidgetPaint = Readonly<Record<WidgetPaintName, `#${string}`>>;

const solid = (colour: string, ground: string) => solidOver(colour, ground) as `#${string}`;

function paintOf(look: LookId, scheme: ColourScheme): WidgetPaint {
  const colours = LOOK_COLOURS[look][scheme];
  const roles = LOOK_ROLES[look][scheme];
  // the page is solid in every look (contrast.test.ts); a card over it is blended if it is not
  const ground = solid(colours.card, colours.background);
  return Object.freeze({
    ground,
    text: solid(colours.cardForeground, ground),
    muted: solid(colours.mutedForeground, ground),
    session: solid(roles.session, ground),
    dry: solid(roles.dry, ground),
    crown: solid(roles.crown, ground),
    track: solid(roles.dotUnlit, ground),
  });
}

/** Every look's widget colours, light and dark, built once. */
export const WIDGET_PAINT = perLook(paintOf);

export function widgetPaint(look: LookId, scheme: ColourScheme): WidgetPaint {
  return WIDGET_PAINT[look][scheme];
}
