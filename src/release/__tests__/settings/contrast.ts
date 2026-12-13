// The contrast test's settings (src/styles/__tests__/contrast.test.ts, rule 10.4): the palettes it
// measures, every text colour of the token shape with the grounds the primitives draw it on, and
// the pairs that read under AA today, each with what it measures and why it stands. An app that
// adds a palette, or a role beside the shared ones (rule 1.2), names it here.

import type { TextOnGrounds } from '../../../styles/contrast';
import { STYLE_IDS, tokensFor, type Tokens } from '../../../styles/tokens';
import { frozen } from './types';

const SCHEMES = ['light', 'dark'] as const;

/** Every built-in palette once: Fourteen light and Fourteen dark. */
export const CONTRAST_PALETTES: readonly Tokens[] = Object.freeze([
  ...new Set(STYLE_IDS.flatMap((style) => SCHEMES.map((scheme) => tokensFor(style, scheme)))),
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

// Every pair in both of Fourteen's palettes reads at AA today (the design file's values,
// src/styles/tokens/fourteen-source.ts), so nothing is listed. A pair added here carries what it
// measures and why it stands; the test fails on a listed pair that reads at AA.
export const KNOWN: readonly Known[] = frozen([]);
