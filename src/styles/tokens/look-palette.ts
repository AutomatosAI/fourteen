// A coloured look's palette and how it fills the design file's names. Each of the three coloured
// looks (look-night-match.ts, look-racing-green.ts, look-late-licence.ts) is a palette in the
// drawing's own role names, light and dark; this file turns one into the file's 46 names
// (fourteen-source.ts) by meaning, so every screen already written paints it with no change, and
// into the app's own roles (fourteen-roles.ts). A name the palette has no colour for (a state's
// red, gold or counted ink, the pale warning, the scrim) keeps Classic's value for the scheme.
// Classic itself is the design file, unchanged, and is never built here.

import {
  FOURTEEN_DARK_SOURCE,
  FOURTEEN_LIGHT_SOURCE,
  type FourteenSource,
  type FourteenSourceName,
} from './fourteen-source';
import type { ColourScheme } from './types';

/** The drawing's roles, one colour each per scheme. */
export type PaletteRole =
  /** The page, a card on it, and a raised fill on a card (a chip, a coach's bubble). */
  | 'page'
  | 'card'
  | 'raised'
  /** Hairlines. */
  | 'line'
  /** The dot board's unlit dots: drawn in the line, which is too faint on the week card. */
  | 'unlit'
  /** Words, and the quieter words. */
  | 'ink'
  | 'muted'
  /** A training session: the accent. */
  | 'session'
  /** A dry day. */
  | 'dry'
  | 'crown'
  /** The coaches' own colours (Physio and Sleep: PRD-003 US-304). */
  | 'auto'
  | 'trainer'
  | 'chef'
  | 'physio'
  | 'sleep'
  /** The strongest button and the selected tab, and the ink on it. */
  | 'main'
  | 'onMain'
  /** The Yes on "Dry today?" and its ink: the dry colour (the drawing writes it twice). */
  | 'yes'
  | 'onYes'
  /** The week card's fill. */
  | 'hero'
  /** Your own row on a board. */
  | 'you'
  /** Your own chat bubble and its ink. */
  | 'mine'
  | 'onMine'
  /** People's initials: six fills. */
  | 'a1'
  | 'a2'
  | 'a3'
  | 'a4'
  | 'a5'
  | 'a6';

export type LookPalette = Readonly<Record<PaletteRole, string>>;
export type LookPalettes = Readonly<Record<ColourScheme, LookPalette>>;

/** A colour the palette was drawn with, moved only so a contrast test passes: the reason. */
export type Adjusted = Readonly<{
  scheme: ColourScheme;
  role: PaletteRole;
  drawn: string;
  now: string;
  why: string;
}>;

/** The file's names each palette role fills, by meaning, in both schemes. */
const FROM_PALETTE: Readonly<Partial<Record<FourteenSourceName, PaletteRole>>> = Object.freeze({
  background: 'page',
  foreground: 'ink',
  card: 'card',
  'card-foreground': 'ink',
  // a sheet or a menu: the card's colour, as Classic's is in light
  popover: 'card',
  'popover-foreground': 'ink',
  primary: 'main',
  'primary-foreground': 'onMain',
  secondary: 'raised',
  'secondary-foreground': 'ink',
  muted: 'raised',
  'muted-foreground': 'muted',
  accent: 'session',
  'accent-foreground': 'onMain',
  // the quiet second ink, as Classic's info is its grey
  info: 'muted',
  agent: 'raised',
  'agent-foreground': 'ink',
  border: 'line',
  // the stronger outline: the quieter words' colour, which reads as a mark everywhere
  input: 'muted',
  ring: 'session',
  'chart-1': 'session',
  'chart-2': 'dry',
  'chart-3': 'crown',
  'chart-4': 'chef',
  'chart-5': 'ink',
  'accent-subtle': 'you',
  'info-subtle': 'raised',
  'dot-lit': 'session',
  'dot-unlit': 'unlit',
  'dot-ink': 'ink',
  'avatar-1': 'a1',
  'avatar-2': 'a2',
  'avatar-3': 'a3',
  'avatar-4': 'a4',
  'avatar-5': 'a5',
  'avatar-6': 'a6',
  'avatar-foreground': 'ink',
});

/** The ink on a state's fill: white (the light card) in light, the page in dark, as in Classic. */
const ON_STATE: Readonly<Record<ColourScheme, PaletteRole>> = Object.freeze({
  light: 'card',
  dark: 'page',
});
const ON_STATE_NAMES: readonly FourteenSourceName[] = Object.freeze([
  'destructive-foreground',
  'success-foreground',
  'warning-foreground',
  'info-foreground',
]);

/** The names the palette has no colour for: Classic's value for the scheme. */
export const FROM_CLASSIC: readonly FourteenSourceName[] = Object.freeze([
  'destructive',
  'success',
  'warning',
  'warning-subtle',
  'scrim',
]);

const CLASSIC: Readonly<Record<ColourScheme, FourteenSource>> = Object.freeze({
  light: FOURTEEN_LIGHT_SOURCE,
  dark: FOURTEEN_DARK_SOURCE,
});

/** Where each of the file's names comes from in a coloured look: a palette role, or Classic. */
export function fillOf(
  name: FourteenSourceName,
  scheme: ColourScheme,
): Readonly<{ from: 'palette'; role: PaletteRole }> | Readonly<{ from: 'classic' }> {
  if (FROM_CLASSIC.includes(name)) return { from: 'classic' };
  const role = ON_STATE_NAMES.includes(name) ? ON_STATE[scheme] : FROM_PALETTE[name];
  if (role === undefined) throw new Error(`${name} has no fill in a coloured look`);
  return { from: 'palette', role };
}

/** A coloured look's palette as the design file's 46 names. */
export function sourceOf(palette: LookPalette, scheme: ColourScheme): FourteenSource {
  const names = Object.keys(CLASSIC[scheme]) as FourteenSourceName[];
  const entries = names.map((name) => {
    const fill = fillOf(name, scheme);
    return [name, fill.from === 'classic' ? CLASSIC[scheme][name] : palette[fill.role]] as const;
  });
  return Object.freeze(Object.fromEntries(entries)) as FourteenSource;
}

/** A palette with its adjusted colours in place of the drawn ones. */
export function withAdjusted(drawn: LookPalettes, adjusted: readonly Adjusted[]): LookPalettes {
  const apply = (scheme: ColourScheme): LookPalette =>
    Object.freeze({
      ...drawn[scheme],
      ...Object.fromEntries(
        adjusted.filter((each) => each.scheme === scheme).map((each) => [each.role, each.now]),
      ),
    });
  return Object.freeze({ light: apply('light'), dark: apply('dark') });
}
