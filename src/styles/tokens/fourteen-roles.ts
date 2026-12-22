// Fourteen's own named colour roles, beside the shared ones (docs/app-standard.md rule 1.2: an app
// may add named roles of its own in files beside the palette; it never renames or drops a shared
// one), per look and scheme. Two kinds:
// - the design file's extra roles (fourteen-source.ts): the pale fills, the scrim behind sheets,
//   the dot board's three dots, and the initials' six fills and their ink;
// - what a colour means in the app: a dry day, a session, the crown, each coach, the week card,
//   your own row on a board, your own chat bubble, the selected tab (and the count badge on it)
//   and today on Me's month. In Classic each is the colour the screen painted before the looks
//   came (a dry day in the ink, a session, the crown and today in the accent, a coach's name in the
//   ink, your row clear), so Classic did not change; in a coloured look each is its palette's
//   (look-palette.ts), where the accent is the session's colour, so today and the count badge
//   take roles of their own.
// A screen reads them through useRoles() (theme.tsx), never as a colour.

import { LIGHT_GROUNDS } from './depth-source';
import type { FourteenSource } from './fourteen-source';
import type { LookPalette } from './look-palette';
import { LOOK_PALETTES, LOOK_SOURCES, perLook } from './looks';
import type { ColourScheme, LookId } from './types';

/** The roles that carry a meaning, filled per look (MEANING_ROLES). */
export type MeaningRoleName =
  /** A dry day's mark, and the fill of Yes on "Dry today?". */
  | 'dry'
  /** The words and icon on the dry fill (Yes). */
  | 'dryForeground'
  /** A training session's mark (the week grid, the month, the group's sessions bar). */
  | 'session'
  /** The crown, wherever it is drawn. */
  | 'crown'
  /** Each coach's name (and disc, where one is drawn). */
  | 'coachAuto'
  | 'coachTrainer'
  | 'coachChef'
  | 'coachPhysio'
  | 'coachSleep'
  /** The week card's fill on Today. */
  | 'weekCard'
  /** Your own row on a board: a fill behind it (clear in Classic). */
  | 'yourRow'
  /** Your own chat bubble, its words, and a quoted line inside it. */
  | 'mine'
  | 'mineForeground'
  | 'mineQuiet'
  /** The selected tab's icon and rule, and the count badge's fill. */
  | 'selectedTab'
  /** The count badge's figures on the selected-tab fill. */
  | 'selectedTabForeground'
  /** Today's ring on Me's month, and its legend: never the session colour. */
  | 'today';

export type FourteenRoleName =
  | 'accentSubtle'
  | 'infoSubtle'
  | 'warningSubtle'
  | 'scrim'
  | 'dotLit'
  | 'dotUnlit'
  | 'dotInk'
  | 'avatar1'
  | 'avatar2'
  | 'avatar3'
  | 'avatar4'
  | 'avatar5'
  | 'avatar6'
  | 'avatarForeground'
  | MeaningRoleName;

export type FourteenRoles = Readonly<Record<FourteenRoleName, string>>;

/** A fill that lets what is under it show: your row in Classic, where no row had a fill. */
export const CLEAR = '#00000000';

function fileRoles(source: FourteenSource) {
  return {
    accentSubtle: source['accent-subtle'],
    infoSubtle: source['info-subtle'],
    warningSubtle: source['warning-subtle'],
    scrim: source.scrim,
    dotLit: source['dot-lit'],
    dotUnlit: source['dot-unlit'],
    dotInk: source['dot-ink'],
    avatar1: source['avatar-1'],
    avatar2: source['avatar-2'],
    avatar3: source['avatar-3'],
    avatar4: source['avatar-4'],
    avatar5: source['avatar-5'],
    avatar6: source['avatar-6'],
    avatarForeground: source['avatar-foreground'],
  };
}

/** Classic's meanings: what each screen painted before the looks came, from the design file. */
function classicMeanings(source: FourteenSource): Record<MeaningRoleName, string> {
  return {
    dry: source.foreground,
    dryForeground: source['primary-foreground'],
    session: source.accent,
    crown: source.accent,
    coachAuto: source.foreground,
    coachTrainer: source.foreground,
    coachChef: source.foreground,
    coachPhysio: source.foreground,
    coachSleep: source.foreground,
    weekCard: source.card,
    yourRow: CLEAR,
    mine: source.secondary,
    mineForeground: source.foreground,
    mineQuiet: source['muted-foreground'],
    selectedTab: source.accent,
    selectedTabForeground: source['accent-foreground'],
    today: source.accent,
  };
}

/** A coloured look's meanings: its palette's roles of the same meaning. */
function paletteMeanings(palette: LookPalette): Record<MeaningRoleName, string> {
  return {
    dry: palette.dry,
    dryForeground: palette.onYes,
    session: palette.session,
    crown: palette.crown,
    coachAuto: palette.auto,
    coachTrainer: palette.trainer,
    coachChef: palette.chef,
    coachPhysio: palette.physio,
    coachSleep: palette.sleep,
    weekCard: palette.hero,
    yourRow: palette.you,
    mine: palette.mine,
    mineForeground: palette.onMine,
    // no quieter ink reads on the bubble's strong fill: the quoted line takes its words' ink
    mineQuiet: palette.onMine,
    selectedTab: palette.main,
    selectedTabForeground: palette.onMain,
    today: palette.ink,
  };
}

function roles(look: LookId, scheme: ColourScheme): FourteenRoles {
  const source = LOOK_SOURCES[look][scheme];
  const meanings =
    look === 'classic' ? classicMeanings(source) : paletteMeanings(LOOK_PALETTES[look][scheme]);
  const base = { ...fileRoles(source), ...meanings };
  // the light week card is the depth design's, as the light page and card are
  return Object.freeze(
    scheme === 'light' ? { ...base, weekCard: LIGHT_GROUNDS[look].weekCard } : base,
  );
}

/** Every look's roles, per scheme: the same object each time. */
export const LOOK_ROLES: Readonly<Record<LookId, Readonly<Record<ColourScheme, FourteenRoles>>>> =
  perLook(roles);

/** Classic's roles (the design file's). */
export const FOURTEEN_ROLES: Readonly<Record<ColourScheme, FourteenRoles>> = LOOK_ROLES.classic;

/** The six initials fills, in the file's order (avatar-3 is the person's own). */
export const AVATAR_ROLES = Object.freeze([
  'avatar1',
  'avatar2',
  'avatar3',
  'avatar4',
  'avatar5',
  'avatar6',
] as const satisfies readonly FourteenRoleName[]);

export type AvatarRole = (typeof AVATAR_ROLES)[number];

/** The roles words may be drawn in (Text's `ink`), each held at AA in the contrast test. */
export const TEXT_ROLES = Object.freeze([
  'coachAuto',
  'coachTrainer',
  'coachChef',
  'coachPhysio',
  'coachSleep',
  'mineForeground',
  'mineQuiet',
  'dryForeground',
] as const satisfies readonly FourteenRoleName[]);

export type TextRole = (typeof TEXT_ROLES)[number];
