// Fourteen's palettes, each look light and dark, filling the one token shape (types.ts) from the
// design file's names: Classic's are the design's token file (fourteen-source.ts), the coloured
// looks' are their palettes under the same names (looks.ts). Every shared role the file names maps to the
// shape's role of the same name. The shape has roles the file does not name (Studio's resolved
// shorthands, its Command Centre and thread roles): each is filled by meaning from the nearest
// role the file does name, listed in FILLED_BY_MEANING and in TEMPLATE.md. The file's extra roles
// are the app's own, in fourteen-roles.ts. Radii, spacing and shadows are the file's steps under
// the shape's names; the type is Fourteen's own scale (../fourteen-type.ts). This directory is the
// only place a colour literal may live (eslint.config.js).

import { FOURTEEN_TYPE } from '../fourteen-type';
import { depthOf } from './depth';
import { RELIEF_SOURCE } from './depth-source';
import {
  FOURTEEN_DARK_SOURCE,
  FOURTEEN_LIGHT_SOURCE,
  FOURTEEN_SHADOW_SOURCE,
  type FourteenSource,
  type FourteenSourceName,
  type ShadowStep,
} from './fourteen-source';
import { FILE_SOURCES, LOOK_SOURCES, perLook } from './looks';
import type {
  ColourName,
  ColourScheme,
  Colours,
  LookId,
  Radii,
  ShadowLayer,
  ShadowName,
  Shadows,
  Spacing,
  ThreadPaint,
  Tokens,
} from './types';

/** The shape's roles the file names, each to the file's role of the same meaning (and name). */
const SHARED: Readonly<Partial<Record<ColourName, FourteenSourceName>>> = Object.freeze({
  background: 'background',
  foreground: 'foreground',
  card: 'card',
  cardForeground: 'card-foreground',
  popover: 'popover',
  popoverForeground: 'popover-foreground',
  primary: 'primary',
  primaryForeground: 'primary-foreground',
  secondary: 'secondary',
  secondaryForeground: 'secondary-foreground',
  muted: 'muted',
  mutedForeground: 'muted-foreground',
  accent: 'accent',
  accentForeground: 'accent-foreground',
  destructive: 'destructive',
  destructiveForeground: 'destructive-foreground',
  border: 'border',
  input: 'input',
  ring: 'ring',
  success: 'success',
  successForeground: 'success-foreground',
  warning: 'warning',
  warningForeground: 'warning-foreground',
  info: 'info',
  infoForeground: 'info-foreground',
  agent: 'agent',
  agentForeground: 'agent-foreground',
  chart1: 'chart-1',
  chart2: 'chart-2',
  chart3: 'chart-3',
  chart4: 'chart-4',
  chart5: 'chart-5',
});

/**
 * The shape's roles the file does not name, each filled from the nearest role it does, by what
 * the role means in the shape (types.ts, Studio's source): the reason beside each.
 */
export const FILLED_BY_MEANING: Readonly<
  Partial<Record<ColourName, { readonly from: FourteenSourceName; readonly why: string }>>
> = Object.freeze({
  olive: { from: 'success', why: "Studio's success ink: Fourteen's success is its counted ink" },
  warnInk: { from: 'warning', why: 'a warning in words: the file says warning is dark enough' },
  onStrong: { from: 'primary-foreground', why: 'text on the strongest fill' },
  ccHover: { from: 'muted', why: 'a pale panel a pressed card turns' },
  ccHoverBorder: { from: 'input', why: 'the stronger outline beside the hairline' },
  ccLiveDot: { from: 'dot-lit', why: 'a live dot is a lit dot: graphics only' },
  paper: { from: 'card', why: 'the paper a card is drawn on' },
  bg1: { from: 'background', why: 'the page' },
  bg2: { from: 'secondary', why: 'the second, quieter ground' },
  fg: { from: 'foreground', why: 'the main text' },
  fg2: { from: 'muted-foreground', why: 'secondary text' },
  fg3: { from: 'muted-foreground', why: 'the quietest text: never below the muted ink, for AA' },
  border2: { from: 'input', why: 'the stronger outline beside the hairline' },
  accent2: { from: 'accent-subtle', why: 'a pale accent fill' },
  navy: { from: 'info', why: "Studio's second data colour is Fourteen's info" },
  running: { from: 'input', why: 'a neutral mid grey for something under way' },
});

function colours(source: FourteenSource): Colours {
  const mapped = { ...SHARED, ...mapFrom(FILLED_BY_MEANING) };
  const entries = Object.entries(mapped).map(([role, name]) => [role, source[name]]);
  return Object.freeze(Object.fromEntries(entries)) as Colours;
}

function mapFrom(
  filled: typeof FILLED_BY_MEANING,
): Readonly<Partial<Record<ColourName, FourteenSourceName>>> {
  return Object.fromEntries(Object.entries(filled).map(([role, fill]) => [role, fill.from]));
}

/** Classic's colours: the design file's, on the depth design's light page and card. */
export const FOURTEEN_COLOURS: Readonly<Record<ColourScheme, Colours>> = Object.freeze({
  light: colours(LOOK_SOURCES.classic.light),
  dark: colours(LOOK_SOURCES.classic.dark),
});

/** The file's radius steps (0, 4, 8, 12, 16, 20, 24, 32, 9999) under the shape's names. */
export const FOURTEEN_RADII: Radii = Object.freeze({
  tag: 4,
  chip: 8,
  segment: 12,
  control: 16,
  panel: 20,
  card: 24,
  sheet: 32,
  pill: 9999,
  full: 9999,
});

/** The file's spacing steps, space1 4 to space10 56. */
export const FOURTEEN_SPACING: Spacing = Object.freeze({
  space1: 4,
  space2: 8,
  space3: 12,
  space4: 16,
  space5: 20,
  space6: 24,
  space7: 32,
  space8: 40,
  space9: 48,
  space10: 56,
});

/** The shape's shadows from the file's steps: hairline xs, card sm, active md, toast lg, dialog xl. */
export const SHADOW_STEPS: Readonly<Record<ShadowName, ShadowStep>> = Object.freeze({
  hairline: 'xs',
  card: 'sm',
  active: 'md',
  toast: 'lg',
  dialog: 'xl',
});

function shadows(scheme: ColourScheme): Shadows {
  const source = FOURTEEN_SHADOW_SOURCE[scheme];
  const entries = Object.entries(SHADOW_STEPS).map(([name, step]) => [
    name,
    Object.freeze(
      source[step].map(([offsetY, blurRadius, color]): ShadowLayer =>
        Object.freeze({ offsetX: 0, offsetY, blurRadius, color }),
      ),
    ),
  ]);
  return Object.freeze(Object.fromEntries(entries)) as Shadows;
}

export const FOURTEEN_SHADOWS: Readonly<Record<ColourScheme, Shadows>> = Object.freeze({
  light: shadows('light'),
  dark: shadows('dark'),
});

/**
 * The thread's paint, which the file does not name: an AI reply on the agent bubble, the person's
 * own words on the quiet fill, each with the hairline; the avatar disc in the accent (graphics)
 * with the ink the file sets on an orange fill.
 */
function thread(source: FourteenSource): ThreadPaint {
  return Object.freeze({
    autoFill: source.agent,
    autoBorder: source.border,
    userFill: source.secondary,
    userBorder: source.border,
    avatar: source.accent,
    sail: source['accent-foreground'],
  });
}

/** Classic's thread paint. */
export const FOURTEEN_THREAD: Readonly<Record<ColourScheme, ThreadPaint>> = Object.freeze({
  light: thread(FOURTEEN_LIGHT_SOURCE),
  dark: thread(FOURTEEN_DARK_SOURCE),
});

/** Every look's colours, per scheme (Classic's are FOURTEEN_COLOURS, the same objects). */
export const LOOK_COLOURS = perLook((look, scheme) =>
  look === 'classic' ? FOURTEEN_COLOURS[scheme] : colours(LOOK_SOURCES[look][scheme]),
);

/**
 * Every look's colours as its own file has them, without the depth design's light grounds: what the
 * home-screen widgets are painted in. They are native, so a change here needs a new build.
 */
export const FILE_COLOURS = perLook((look, scheme) => colours(FILE_SOURCES[look][scheme]));

/** Every look's depth, per scheme (depth.ts). */
export const LOOK_DEPTH = perLook(depthOf);

const LOOK_THREAD = perLook((look, scheme) =>
  look === 'classic' ? FOURTEEN_THREAD[scheme] : thread(LOOK_SOURCES[look][scheme]),
);

/** The shadows are the file's for every look: only the colours change from look to look. */
function fourteen(look: LookId, scheme: ColourScheme): Tokens {
  return Object.freeze({
    style: 'fourteen',
    look,
    scheme,
    colours: LOOK_COLOURS[look][scheme],
    radii: FOURTEEN_RADII,
    spacing: FOURTEEN_SPACING,
    shadows: FOURTEEN_SHADOWS[scheme],
    depth: LOOK_DEPTH[look][scheme],
    relief: RELIEF_SOURCE[look][scheme],
    type: FOURTEEN_TYPE,
    thread: LOOK_THREAD[look][scheme],
  });
}

const LOOK_TOKENS = perLook(fourteen);

/** A look light or dark: the same object for the same look and scheme, so memoised styles hold. */
export function lookTokens(look: LookId, scheme: ColourScheme): Tokens {
  return LOOK_TOKENS[look][scheme];
}
