// Fourteen's type scale, beside Studio's (type.ts STUDIO_TYPE stays pinned to its handoff: the app
// standard's rule 2.3). Its sizes, line heights, faces and weights are the design file's `type`
// list (fourteen-tokens.json): Inter Tight 800 for display words, numbers and titles, Inter for
// reading text (body 17/24, the Dynamic Type base), JetBrains Mono 600 in capitals for labels.
// FOURTEEN_STYLES holds the file's named styles as they are; FOURTEEN_TYPE_SPECS fills the shape's
// roles from them (each role's line names the style it takes), and FOURTEEN_TYPE is that scale,
// built by the template's buildTypeScale (nothing under 11 pt, every face bundled). The file's
// `score` style is a drawn dot matrix, not a font, and is not here: the first screen that shows a
// score draws it.

import type { FontWeight } from './fonts';
import {
  buildTypeScale,
  toTypeStyle,
  type TypeFamily,
  type TypeScale,
  type TypeSpec,
  type TypeSpecs,
  type TypeStyle,
} from './type';

/** The design file's named styles, in its order (`score` aside). */
export type FourteenStyleName =
  | 'display'
  | 'number'
  | 'title'
  | 'headline'
  | 'body'
  | 'chat'
  | 'callout'
  | 'label'
  | 'caption'
  | 'tab';

const HEADING_WEIGHT: FontWeight = 800;

function spec(
  family: TypeFamily,
  weight: FontWeight,
  size: number,
  line: number,
  extra: Partial<Pick<TypeSpec, 'uppercase' | 'tabular'>> = {},
): TypeSpec {
  return Object.freeze({ family, weight, size, leading: line / size, tracking: 0, ...extra });
}

/** Each named style: family, weight, size and line height exactly as the file gives them. */
export const FOURTEEN_STYLE_SPECS: Readonly<Record<FourteenStyleName, TypeSpec>> = Object.freeze({
  display: spec('headingSans', HEADING_WEIGHT, 36, 38), // tab titles (Today, Group)
  number: spec('headingSans', HEADING_WEIGHT, 34, 36, { tabular: true }), // numbers on Me, boards
  title: spec('headingSans', HEADING_WEIGHT, 22, 28), // card and sheet titles
  headline: spec('textSans', 600, 17, 22), // row names, buttons
  body: spec('textSans', 400, 17, 24), // all reading text (Dynamic Type base)
  chat: spec('textSans', 400, 16, 22), // message bubbles, event lines
  callout: spec('textSans', 500, 15, 20), // secondary lines in rows
  label: spec('labelMono', 600, 13, 18, { uppercase: true }), // dates, eyebrows, AI caption
  caption: spec('textSans', 500, 13, 18), // who-sees labels, table heads
  tab: spec('textSans', 600, 12, 14), // tab words only
});

/** The depth design's titles (PRD-008): the file's display and title, set tighter, and a smaller
 * title for a card, so a card's name is still told from a row's. */
const TITLE_TRACKING = -0.03;
const DEPTH_TITLES = Object.freeze({
  screen: Object.freeze({ ...FOURTEEN_STYLE_SPECS.display, tracking: TITLE_TRACKING }),
  sheet: Object.freeze({ ...FOURTEEN_STYLE_SPECS.title, tracking: TITLE_TRACKING }),
  card: Object.freeze({ ...spec('headingSans', HEADING_WEIGHT, 20, 24), tracking: TITLE_TRACKING }),
});

const S = FOURTEEN_STYLE_SPECS;

/** The shape's roles (type.ts TypeRole), each from the named style beside it. */
export const FOURTEEN_TYPE_SPECS: TypeSpecs = Object.freeze({
  title1: DEPTH_TITLES.screen,
  title2: DEPTH_TITLES.sheet,
  title3: DEPTH_TITLES.sheet,
  title4: DEPTH_TITLES.card,
  title5: S.headline,
  title6: S.callout,
  body1: S.body,
  body2: S.chat,
  body3: S.callout,
  body4: S.caption,
  body5: S.caption,
  body6: S.tab,
  thread: S.chat, // the thread's words: 16 pt (rule 9.3)
  threadTitle1: S.title,
  threadTitle2: S.headline,
  eyebrow: S.label,
  label: S.label,
  figure1: S.number,
  figure2: { ...S.title, tabular: true },
  figure3: { ...S.headline, tabular: true },
});

/** Fourteen's scale at each role's own weight. */
export const FOURTEEN_TYPE: TypeScale = buildTypeScale(FOURTEEN_TYPE_SPECS);

/** The design's named styles as text styles, for the few places that ask for one by name. */
export const FOURTEEN_STYLES: Readonly<Record<FourteenStyleName, TypeStyle>> = Object.freeze(
  Object.fromEntries(
    Object.entries(FOURTEEN_STYLE_SPECS).map(([name, value]) => [name, toTypeStyle(value)]),
  ) as Record<FourteenStyleName, TypeStyle>,
);

/** The workout player's own headline: the move's name, and smaller where the screen is short. */
export const PLAYER_TITLES = Object.freeze({
  large: toTypeStyle({
    ...spec('headingSans', HEADING_WEIGHT, 40, 44),
    tracking: TITLE_TRACKING,
  }),
  small: toTypeStyle({
    ...spec('headingSans', HEADING_WEIGHT, 30, 34),
    tracking: TITLE_TRACKING,
  }),
});
