// A surface's depth, by meaning, per look and scheme: how far a panel stands off the page. Dark
// looks draw a raised surface (a soft drop shadow under it and a 1 pt highlight inside its top
// edge, in the look's own ink), so a card lifts off a dark page instead of sitting flat on it; a
// pressed one sinks (the drop goes, the highlight dims). Light looks keep the design file's
// hairline exactly, as every card wore before. The 1 pt border every panel draws is untouched:
// depth is drawn as boxShadow layers (React Native's new architecture, which draws `inset` ones),
// never in place of an edge. The widget (scripts/generate-widget-theme.ts) reads none of this.
//
//   raised         a card or a panel at rest
//   raisedPressed  the same card while it is pressed: sunk, its drop gone
//   docked         a surface held at the bottom edge (the tab bar, a sheet): lifted upwards
//   knob           the switch's thumb on its track

import type { ColourScheme, Colours, Depth, DepthLayer, ShadowLayer } from './types';

/** What a dark look's shade is cast in: black, under any page. */
const DARK_SHADE = '#000000';
/** What a light look's shade is cast in: the design file's shadow ink. */
const LIGHT_SHADE = '#0B0B0C';

/** How strong each layer is: an alpha from 0 to 1, laid over what is under it. */
export const DEPTH_ALPHA = Object.freeze({
  /** The tight shadow where a dark panel meets the page. */
  contact: 0.4,
  /** The soft drop under a dark panel. */
  drop: 0.5,
  /** The 1 pt highlight inside a dark panel's top edge, in the look's ink. */
  highlight: 0.1,
  /** The same highlight on a pressed panel. */
  highlightPressed: 0.05,
  /** The shadow a docked surface casts upwards. */
  docked: 0.45,
  /** The switch thumb's shadow on its track, dark and light. */
  knobDark: 0.45,
  knobLight: 0.18,
});

const ALPHA_MAX = 255;

/** A #RRGGBB colour (or the #RRGGBB part of a #RRGGBBAA one) at an alpha, as #RRGGBBAA. */
export function withAlpha(colour: string, alpha: number): string {
  const byte = Math.round(Math.min(1, Math.max(0, alpha)) * ALPHA_MAX)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
  return `${colour.slice(0, 7).toUpperCase()}${byte}`;
}

type LayerSpec = Readonly<{
  y: number;
  blur: number;
  spread?: number;
  colour: string;
  inset?: boolean;
}>;

const layer = ({ y, blur, spread = 0, colour, inset = false }: LayerSpec): DepthLayer =>
  Object.freeze({
    offsetX: 0,
    offsetY: y,
    blurRadius: blur,
    spreadDistance: spread,
    color: colour,
    inset,
  });

/** The file's own shadow (a light look's hairline) as depth layers, unchanged. */
const fromShadow = (layers: readonly ShadowLayer[]): readonly DepthLayer[] =>
  Object.freeze(
    layers.map((each) => layer({ y: each.offsetY, blur: each.blurRadius, colour: each.color })),
  );

function darkDepth(colours: Colours): Depth {
  const ink = colours.foreground;
  const highlight = layer({
    y: 1,
    blur: 0,
    colour: withAlpha(ink, DEPTH_ALPHA.highlight),
    inset: true,
  });
  const contact = (blur: number) =>
    layer({ y: 1, blur, colour: withAlpha(DARK_SHADE, DEPTH_ALPHA.contact) });
  return Object.freeze({
    raised: Object.freeze([
      contact(2),
      layer({ y: 8, blur: 18, spread: -4, colour: withAlpha(DARK_SHADE, DEPTH_ALPHA.drop) }),
      highlight,
    ]),
    raisedPressed: Object.freeze([
      contact(1),
      layer({ y: 1, blur: 0, colour: withAlpha(ink, DEPTH_ALPHA.highlightPressed), inset: true }),
    ]),
    docked: Object.freeze([
      layer({ y: -4, blur: 16, colour: withAlpha(DARK_SHADE, DEPTH_ALPHA.docked) }),
      highlight,
    ]),
    knob: Object.freeze([
      layer({ y: 2, blur: 4, colour: withAlpha(DARK_SHADE, DEPTH_ALPHA.knobDark) }),
    ]),
  });
}

function lightDepth(hairline: readonly ShadowLayer[]): Depth {
  const kept = fromShadow(hairline);
  return Object.freeze({
    raised: kept,
    raisedPressed: kept,
    docked: Object.freeze([]),
    knob: Object.freeze([
      layer({ y: 2, blur: 4, colour: withAlpha(LIGHT_SHADE, DEPTH_ALPHA.knobLight) }),
    ]),
  });
}

/** A look's depth in one scheme: raised in the dark, the file's hairline in the light. */
export function depthOf(
  colours: Colours,
  scheme: ColourScheme,
  hairline: readonly ShadowLayer[],
): Depth {
  return scheme === 'dark' ? darkDepth(colours) : lightDepth(hairline);
}
