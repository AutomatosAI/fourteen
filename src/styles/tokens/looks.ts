// The four looks a person picks from in Settings > Appearance, each light and dark: Night match
// (the default), Racing green, Late licence and Classic. Classic is the design file exactly
// (fourteen-source.ts); the other three are palettes (look-*.ts) filled into the file's names by
// look-palette.ts. fourteen.ts builds the tokens and fourteen-roles.ts the app's own roles from
// what this file hands them.

import { LIGHT_GROUNDS, LIGHT_SUCCESS } from './depth-source';
import { LATE_LICENCE } from './look-late-licence';
import { NIGHT_MATCH } from './look-night-match';
import { sourceOf, type LookPalettes } from './look-palette';
import { RACING_GREEN } from './look-racing-green';
import {
  FOURTEEN_DARK_SOURCE,
  FOURTEEN_LIGHT_SOURCE,
  type FourteenSource,
} from './fourteen-source';
import type { ColourScheme, LookId } from './types';

/** Every look, in the order the picker shows them. */
export const LOOK_IDS = Object.freeze([
  'night-match',
  'racing-green',
  'late-licence',
  'classic',
] as const satisfies readonly LookId[]);

/** The look of a phone with nothing stored, or a value this app does not know. */
export const DEFAULT_LOOK: LookId = 'night-match';

/** The three coloured looks' palettes; Classic has none (it is the design file). */
export const LOOK_PALETTES: Readonly<Record<Exclude<LookId, 'classic'>, LookPalettes>> =
  Object.freeze({
    'night-match': NIGHT_MATCH,
    'racing-green': RACING_GREEN,
    'late-licence': LATE_LICENCE,
  });

type Pair<T> = Readonly<Record<ColourScheme, T>>;

const pairOf = (palettes: LookPalettes): Pair<FourteenSource> =>
  Object.freeze({
    light: sourceOf(palettes.light, 'light'),
    dark: sourceOf(palettes.dark, 'dark'),
  });

/** Each look's colours under the design file's names, as its own file has them (the widgets'). */
export const FILE_SOURCES: Readonly<Record<LookId, Pair<FourteenSource>>> = Object.freeze({
  'night-match': pairOf(NIGHT_MATCH),
  'racing-green': pairOf(RACING_GREEN),
  'late-licence': pairOf(LATE_LICENCE),
  classic: Object.freeze({ light: FOURTEEN_LIGHT_SOURCE, dark: FOURTEEN_DARK_SOURCE }),
});

/** Builds one value per look and scheme, once: the same object every time it is asked for. */
export function perLook<T>(
  build: (look: LookId, scheme: ColourScheme) => T,
): Readonly<Record<LookId, Pair<T>>> {
  const entries = LOOK_IDS.map(
    (look) =>
      [look, Object.freeze({ light: build(look, 'light'), dark: build(look, 'dark') })] as const,
  );
  return Object.freeze(Object.fromEntries(entries)) as Readonly<Record<LookId, Pair<T>>>;
}

/** The file's names a light look's page and card fill, laid over by the depth design's own. */
function lightGrounded(look: LookId, source: FourteenSource): FourteenSource {
  const { page, card } = LIGHT_GROUNDS[look];
  return Object.freeze({
    ...source,
    background: page,
    card,
    popover: card,
    success: LIGHT_SUCCESS,
  });
}

/** Each look's colours as the app paints them: the file's, on the depth design's light grounds. */
export const LOOK_SOURCES: Readonly<Record<LookId, Pair<FourteenSource>>> = perLook(
  (look, scheme) =>
    scheme === 'light' ? lightGrounded(look, FILE_SOURCES[look].light) : FILE_SOURCES[look].dark,
);
