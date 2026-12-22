// The depth design's own values (docs/prd/PRD-008-DEPTH.md), as its token file writes them: each
// look's surface colours per scheme (the fills of a key and a well, the edge, the hole, the lit
// parts), the light looks' new page and card, and each surface's shadow layers per scheme. One
// light, straight above, so no layer has an x. depth.ts builds the layers and looks.ts lays the
// page and card over the look's file; the home-screen widgets keep the file's (FILE_SOURCES).

import type { ColourScheme, LookId } from './types';

/** What a lit part is drawn from, top and bottom of its fill. */
export type LitPair = Readonly<{ top: string; bottom: string }>;

/** A thing that lights up: a session (the accent), a dry day, the crown. */
export type LitName = 'session' | 'dry' | 'crown';

/** A look's surface colours in one scheme. */
export type Relief = Readonly<{
  /** The bottom of anything sunken: a field, a switch's track, the tab well. */
  well: string;
  /** A key that is not a coloured one, and the chosen part of a switch. */
  key: string;
  keyHeld: string;
  /** The strongest button, and Yes, while held down. */
  mainKeyHeld: string;
  dryHeld: string;
  /** The line of a thing to fill in or switch: reads at 3 to 1 on a card. */
  edge: string;
  /** The top of a hole's fill, darker than the well. */
  holeTop: string;
  /** What shadows are cast in, and what catches the light. */
  shade: string;
  glint: string;
  /** A week that is over, on Your weeks. */
  pastWeek: string;
  lit: Readonly<Record<LitName, LitPair>>;
}>;

/** A light look's page, card and week card, in place of its file's. */
export type GroundOver = Readonly<{ page: string; card: string; weekCard: string }>;

export const RELIEF_SOURCE: Readonly<Record<LookId, Readonly<Record<ColourScheme, Relief>>>> =
  Object.freeze({
    'night-match': {
      light: {
        well: '#DAE2F2',
        key: '#FFFFFF',
        keyHeld: '#DAE2F2',
        mainKeyHeld: '#333A51',
        dryHeld: '#0967A3',
        edge: '#767F97',
        holeTop: '#B9C1D3',
        shade: '#0C1430',
        glint: '#FFFFFF',
        pastWeek: '#D05A25',
        lit: {
          session: { top: '#CF4709', bottom: '#AE3C08' },
          dry: { top: '#0A78BE', bottom: '#0865A0' },
          crown: { top: '#B07400', bottom: '#946100' },
        },
      },
      dark: {
        well: '#090E1F',
        key: '#28355F',
        keyHeld: '#090E1F',
        mainKeyHeld: '#DB5B25',
        dryHeld: '#41A9DB',
        edge: '#7782A2',
        holeTop: '#04060E',
        shade: '#000000',
        glint: '#F3F6FF',
        pastWeek: '#BA5028',
        lit: {
          session: { top: '#FF976B', bottom: '#FF6A2B' },
          dry: { top: '#82D6FF', bottom: '#4CC4FF' },
          crown: { top: '#FFD877', bottom: '#FFC83D' },
        },
      },
    },
    'racing-green': {
      light: {
        well: '#D0DCD1',
        key: '#FFFFFF',
        keyHeld: '#D0DCD1',
        mainKeyHeld: '#0D4030',
        dryHeld: '#116588',
        edge: '#6B7E74',
        holeTop: '#B0BEB4',
        shade: '#0B231B',
        glint: '#FFFFFF',
        pastWeek: '#CE5213',
        lit: {
          session: { top: '#CE4C0B', bottom: '#AD4009' },
          dry: { top: '#14769E', bottom: '#116385' },
          crown: { top: '#A06D00', bottom: '#865C00' },
        },
      },
      dark: {
        well: '#061711',
        key: '#184035',
        keyHeld: '#061711',
        mainKeyHeld: '#DB692C',
        dryHeld: '#77B6D3',
        edge: '#768F84',
        holeTop: '#030A08',
        shade: '#000000',
        glint: '#F6F2E4',
        pastWeek: '#AF5A28',
        lit: {
          session: { top: '#FFA270', bottom: '#FF7A33' },
          dry: { top: '#ADE1F8', bottom: '#8AD4F5' },
          crown: { top: '#FFDB7E', bottom: '#FFCB47' },
        },
      },
    },
    'late-licence': {
      light: {
        well: '#E3D2DE',
        key: '#FFFFFF',
        keyHeld: '#E3D2DE',
        mainKeyHeld: '#401B4F',
        dryHeld: '#09656F',
        edge: '#84708A',
        holeTop: '#C5B3C2',
        shade: '#26112D',
        glint: '#FFFFFF',
        pastWeek: '#D44714',
        lit: {
          session: { top: '#D44410', bottom: '#B2390D' },
          dry: { top: '#0A7681', bottom: '#08636C' },
          crown: { top: '#A36D00', bottom: '#895C00' },
        },
      },
      dark: {
        well: '#150B1A',
        key: '#442A52',
        keyHeld: '#150B1A',
        mainKeyHeld: '#DB5F34',
        dryHeld: '#4DB3BA',
        edge: '#927C9A',
        holeTop: '#09050C',
        shade: '#000000',
        glint: '#FCF3F8',
        pastWeek: '#B44F31',
        lit: {
          session: { top: '#FF9A76', bottom: '#FF6F3C' },
          dry: { top: '#8BDEE4', bottom: '#59D0D8' },
          crown: { top: '#FFD980', bottom: '#FFC94A' },
        },
      },
    },
    classic: {
      light: {
        well: '#E6E6E3',
        key: '#FFFFFF',
        keyHeld: '#E6E6E3',
        mainKeyHeld: '#323233',
        dryHeld: '#323233',
        edge: '#828286',
        holeTop: '#C3C3C1',
        shade: '#0B0B0C',
        glint: '#FFFFFF',
        pastWeek: '#E8500F',
        lit: {
          session: { top: '#E8500F', bottom: '#C3430D' },
          dry: { top: '#0B0B0C', bottom: '#09090A' },
          crown: { top: '#E8500F', bottom: '#C3430D' },
        },
      },
      dark: {
        well: '#0A0A0B',
        key: '#232327',
        keyHeld: '#0A0A0B',
        mainKeyHeld: '#D3D3D1',
        dryHeld: '#D3D3D1',
        edge: '#6E6E73',
        holeTop: '#040405',
        shade: '#000000',
        glint: '#F5F5F3',
        pastWeek: '#B14419',
        lit: {
          session: { top: '#FF8F62', bottom: '#FF5F1F' },
          dry: { top: '#F8F8F7', bottom: '#F5F5F3' },
          crown: { top: '#FF8F62', bottom: '#FF5F1F' },
        },
      },
    },
  });

/** The light looks' grounds: a page a step darker, so a card stands on it. */
export const LIGHT_GROUNDS: Readonly<Record<LookId, GroundOver>> = Object.freeze({
  'night-match': { page: '#DAE3F3', card: '#F9FBFF', weekCard: '#E9F0FF' },
  'racing-green': { page: '#DCE6D9', card: '#FAFCF9', weekCard: '#E8F5EA' },
  'late-licence': { page: '#EDDEE8', card: '#FEFAFD', weekCard: '#FAEBFB' },
  classic: { page: '#E6E6E3', card: '#FBFBFA', weekCard: '#FBFBFA' },
});

/** One layer as the design gives it: down, blur, spread, its colour's role, strength, inside or not. */
export type LayerSource = readonly [
  y: number,
  blur: number,
  spread: number,
  role: 'shade' | 'glint',
  strength: number,
  inner: boolean,
];
export type SurfaceName = 'card' | 'key' | 'keyHeld' | 'well' | 'foot' | 'thumb';

export const SURFACE_LAYERS: Readonly<
  Record<ColourScheme, Readonly<Record<SurfaceName, readonly LayerSource[]>>>
> = Object.freeze({
  light: {
    card: [
      [1, 2, 0, 'shade', 0.12, false],
      [14, 28, -10, 'shade', 0.24, false],
      [1, 0, 0, 'glint', 1, true],
      [-1, 0, 0, 'shade', 0.05, true],
    ],
    key: [
      [1, 2, 0, 'shade', 0.22, false],
      [6, 12, -3, 'shade', 0.24, false],
      [1, 0, 0, 'glint', 0.28, true],
      [-2, 0, 0, 'shade', 0.1, true],
    ],
    keyHeld: [
      [2, 5, 0, 'shade', 0.28, true],
      [1, 0, 0, 'glint', 0.9, false],
    ],
    well: [
      [2, 5, 0, 'shade', 0.2, true],
      [1, 1, 0, 'shade', 0.16, true],
      [1, 0, 0, 'glint', 0.9, false],
    ],
    foot: [
      [-10, 28, 0, 'shade', 0.14, false],
      [1, 0, 0, 'glint', 1, true],
    ],
    thumb: [
      [1, 1, 0, 'shade', 0.24, false],
      [3, 6, 0, 'shade', 0.24, false],
    ],
  },
  dark: {
    card: [
      [1, 2, 0, 'shade', 0.45, false],
      [14, 28, -8, 'shade', 0.6, false],
      [1, 0, 0, 'glint', 0.14, true],
      [-1, 0, 0, 'shade', 0.25, true],
    ],
    key: [
      [1, 2, 0, 'shade', 0.5, false],
      [6, 12, -3, 'shade', 0.55, false],
      [1, 0, 0, 'glint', 0.32, true],
      [-2, 0, 0, 'shade', 0.22, true],
    ],
    keyHeld: [
      [2, 5, 0, 'shade', 0.45, true],
      [1, 0, 0, 'glint', 0.12, false],
    ],
    well: [
      [2, 5, 0, 'shade', 0.6, true],
      [1, 1, 0, 'shade', 0.4, true],
      [1, 0, 0, 'glint', 0.16, false],
    ],
    foot: [
      [-10, 28, 0, 'shade', 0.5, false],
      [1, 0, 0, 'glint', 0.16, true],
    ],
    thumb: [
      [1, 1, 0, 'shade', 0.5, false],
      [3, 6, 0, 'shade', 0.5, false],
      [1, 0, 0, 'glint', 0.32, true],
    ],
  },
});

/**
 * The counted ink on a light page: the file's burnt orange, darkened until it reads as words (4.5 to 1)
 * on the depth design's darker pages. Our own value: the design did not give one.
 */
export const LIGHT_SUCCESS = '#A63A0B';
