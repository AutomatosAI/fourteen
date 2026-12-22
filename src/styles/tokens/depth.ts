// A surface's depth, by meaning, per look and scheme (PRD-008): how far it stands off the page, or
// how deep it is cut into it. One light, straight above. Every layer is a boxShadow (React Native's
// new architecture, which draws `inset` ones), cast in the look's own shade and glint; every surface
// keeps its 1 pt line too, so it still reads with its shadows off. The values are the design's
// (depth-source.ts). The widgets (scripts/generate-widget-theme.ts) read none of this.
//
//   raised         a card: first height, it holds something
//   raisedPressed  the same card while it is pressed: its drop gone, its highlight dimmed
//   key            a control you press: second height
//   keyHeld        the same key held down: sunk into the page
//   well           sunken: something goes in it (a field, a switch's track, the tabs' well)
//   docked         the bar at the foot, a sheet: lifted, its shadow falling up the page
//   knob           the switch's thumb: a small key in a well

import {
  RELIEF_SOURCE,
  SURFACE_LAYERS,
  type LayerSource,
  type Relief,
  type SurfaceName,
} from './depth-source';
import type { ColourScheme, Depth, DepthLayer, LookId } from './types';

const ALPHA_MAX = 255;
/** How much of a card's highlight is left while it is pressed. */
const PRESSED_GLINT = 0.5;

/** A #RRGGBB colour (or the #RRGGBB part of a #RRGGBBAA one) at an alpha, as #RRGGBBAA. */
export function withAlpha(colour: string, alpha: number): string {
  const byte = Math.round(Math.min(1, Math.max(0, alpha)) * ALPHA_MAX)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
  return `${colour.slice(0, 7).toUpperCase()}${byte}`;
}

function layer(source: LayerSource, relief: Relief, of = 1): DepthLayer {
  const [y, blur, spread, role, strength, inner] = source;
  return Object.freeze({
    offsetX: 0,
    offsetY: y,
    blurRadius: blur,
    spreadDistance: spread,
    color: withAlpha(relief[role], strength * of),
    inset: inner,
  });
}

/** A pressed card: only its contact shadow (the first layer) and a dimmer highlight. */
function pressedCard(card: readonly LayerSource[], relief: Relief): readonly DepthLayer[] {
  const contact = card.slice(0, 1).map((each) => layer(each, relief));
  const glint = card
    .filter(([, , , role]) => role === 'glint')
    .map((each) => layer(each, relief, PRESSED_GLINT));
  return Object.freeze([...contact, ...glint]);
}

/** A look's depth in one scheme. */
export function depthOf(look: LookId, scheme: ColourScheme): Depth {
  const relief = RELIEF_SOURCE[look][scheme];
  const surfaces = SURFACE_LAYERS[scheme];
  const of = (name: SurfaceName) =>
    Object.freeze(surfaces[name].map((each) => layer(each, relief)));
  return Object.freeze({
    raised: of('card'),
    raisedPressed: pressedCard(surfaces.card, relief),
    key: of('key'),
    keyHeld: of('keyHeld'),
    well: of('well'),
    docked: of('foot'),
    knob: of('thumb'),
  });
}
