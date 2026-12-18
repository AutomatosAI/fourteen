// The contrast test's settings (src/styles/__tests__/contrast.test.ts, rule 10.4): the palettes it
// measures (every look, light and dark), every text colour of the token shape with the grounds the
// primitives draw it on, and the pairs that read under AA today, each with what it measures and
// why it stands. An app that adds a palette, or a role beside the shared ones (rule 1.2), names it
// here: the app's own roles' pairs are ROLE_TEXT_ON and ROLE_MARKS
// (src/styles/__tests__/role-contrast.test.ts).

import type { TextOnGrounds } from '../../../styles/contrast';
import {
  LOOK_IDS,
  tokensFor,
  type ColourName,
  type FourteenRoleName,
  type Tokens,
} from '../../../styles/tokens';
import { frozen } from './types';

const SCHEMES = ['light', 'dark'] as const;

/** Every built-in palette once: each look, light and dark. */
export const CONTRAST_PALETTES: readonly Tokens[] = Object.freeze([
  ...new Set(LOOK_IDS.flatMap((look) => SCHEMES.map((scheme) => tokensFor(look, scheme)))),
]);

/** Each text colour and the grounds the primitives draw it on (src/ui/variants.ts TEXT_TONES). */
export const TEXT_ON: readonly TextOnGrounds[] = frozen([
  ['foreground', ['background', 'card', 'secondary', 'muted']],
  ['mutedForeground', ['background', 'card', 'secondary', 'muted']],
  ['fg2', ['background', 'card']],
  ['fg3', ['background', 'card']],
  ['cardForeground', ['card']],
  ['popoverForeground', ['popover']],
  ['secondaryForeground', ['secondary']],
  ['primaryForeground', ['primary']],
  ['accentForeground', ['accent']],
  ['destructiveForeground', ['destructive']],
  ['successForeground', ['success']],
  ['infoForeground', ['info']],
  ['warningForeground', ['warning']],
  // The accent tone's words: Fourteen's accent is graphics only (src/ui/accent.ts), so the Text
  // primitive draws them in the strong ink (toneColour), and textOnFor measures that token here.
  // The accent itself is held at 3 to 1 as a mark, on the page and on a card, by the test.
  ['accent', ['background', 'card']],
  ['olive', ['background', 'card']],
  ['navy', ['background', 'card']],
  ['warnInk', ['background', 'card']],
  ['destructive', ['background', 'card']],
]);

export type Known = { readonly pair: string; readonly ratio: number; readonly why: string };

// Every pair in every look's palettes reads at AA today (Classic's are the design file's values,
// src/styles/tokens/fourteen-source.ts; the coloured looks' colours were adjusted where a pair
// did not, listed in each look's file), so nothing is listed. A pair added here carries what it
// measures and why it stands; the test fails on a listed pair that reads at AA.
export const KNOWN: readonly Known[] = frozen([]);

/** A colour of the shape or one of the app's own roles (the names never overlap: the test says so). */
export type PaintName = ColourName | FourteenRoleName;

/**
 * A ground as it is drawn: one paint, or a paint over another (your row's fill over the page or a
 * card; a "You" chip's accent at 10 % over your row is measured by the test itself).
 */
export type Ground = PaintName | readonly [top: PaintName, under: PaintName];

export type RolePairs = readonly (readonly [ink: PaintName, grounds: readonly Ground[]])[];

/** Your own row sits on the page (Boards) and on a card (the season's end). */
const YOUR_ROW: readonly Ground[] = [
  ['yourRow', 'background'],
  ['yourRow', 'card'],
];

/** Words in the app's own roles, and words on its own fills, at AA (4.5 to 1). */
export const ROLE_TEXT_ON: RolePairs = frozen([
  // Yes on "Dry today?"
  ['dryForeground', ['dry']],
  // your own bubble's words and a quoted line in it
  ['mineForeground', ['mine']],
  ['mineQuiet', ['mine']],
  // a coach's name on its bubble (the thread's agent fill) and on the Coaches card
  ['coachAuto', ['agent', 'card']],
  ['coachTrainer', ['agent', 'card']],
  ['coachChef', ['agent', 'card']],
  ['coachPhysio', ['agent', 'card']],
  ['coachSleep', ['agent', 'card']],
  // the week card's words, and the ghost button's ink on it
  ['foreground', ['weekCard', ...YOUR_ROW]],
  ['mutedForeground', ['weekCard', ...YOUR_ROW]],
  // the crown's words on your row (the accent tone, drawn in primary)
  ['primary', YOUR_ROW],
  // an initial on each of the six fills
  ['avatarForeground', ['avatar1', 'avatar2', 'avatar3', 'avatar4', 'avatar5', 'avatar6']],
  // the count badge's figures on its fill
  ['selectedTabForeground', ['selectedTab']],
]);

/** The app's own marks (a dot, a square, a bar's segment, the crown, a ring), at 3 to 1. */
export const ROLE_MARKS: RolePairs = frozen([
  // a dry day's dot, and the pint button's icon on the page
  ['dry', ['background', 'card', 'weekCard']],
  ['session', ['background', 'card', 'weekCard']],
  ['dotLit', ['weekCard']],
  // on the week card in the picture of your week (src/wrapped)
  ['crown', ['background', 'card', 'weekCard', ...YOUR_ROW]],
  // today's ring on Me's month (a card), and the count badge standing on the page or a card
  ['today', ['card']],
  ['selectedTab', ['background', 'card']],
]);

/**
 * An unlit dot on the dot board: an empty mark the count also says in words, so it needs only to
 * be seen (1.3 to 1) on the week card and a card, and stays well under a lit one (QUIETER).
 */
export const UNLIT_DOT = 1.3;
export const UNLIT_ON: readonly Ground[] = frozen(['weekCard', 'card']);
/** A lit dot stands at least this many times further from its ground than an unlit one. */
export const UNLIT_QUIETER = 2;

/** A dark look's page, card and raised fill each stand apart (not Classic's, the design's own). */
export const DARK_STEP = 1.2;
export const DARK_STEPS: readonly (readonly [PaintName, PaintName])[] = frozen([
  ['card', 'background'],
  ['secondary', 'card'],
  ['agent', 'card'],
]);
