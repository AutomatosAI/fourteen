// Studio's type scale (handoff README 'Design Tokens' → Type, and tokens/typography.css): Newsreader
// 500 titles 28/23/21/15/14.5/14, Geist body 14/13.5/13/12.5/12/11.5, Geist Mono 600 uppercase
// labels and tabular figures 19/17/15, and the thread roles: the chat thread's words and the
// composer at Geist 16/24 (the web's 16 px, D72), and the headings in Auto's answers at Newsreader
// 500 19 and 17 (the web's text-lg and text-base serif, a step above the words), kept apart from
// the title and body levels. Each role is a React Native text style on an embedded face's
// PostScript name (fonts.ts), so no fontWeight or fontStyle is set: the face carries its weight and
// italic on iOS and Android alike (a style on top can make Android slant an italic file again).
// Sizes are points; tracking is the source's em times the size, as React Native's letterSpacing is
// in points.
//
// D38, 11 pt minimum: the handoff draws its mono labels at 9, 9.5, 10 and 10.5 px; here they are
// 11 (eyebrow, label). Nothing in the scale is below MIN_TEXT_SIZE, and __tests__/tokens.test.ts
// holds it there. Dynamic Type stays on: TEXT_SCALING keeps allowFontScaling true with no
// maxFontSizeMultiplier, so text grows to the accessibility sizes and layouts wrap (§4.6).

import { TYPE_FAMILIES, fontFace, type FontWeight } from './fonts';

/** D38: the smallest text on the phone, in points. */
export const MIN_TEXT_SIZE = 11;

/** Text props every Text primitive passes: Dynamic Type on, uncapped. */
export const TEXT_SCALING = Object.freeze({ allowFontScaling: true });

/** The most a fitted title shrinks: to 70 % of its size, then it is cut short as before. */
export const FIT_FLOOR = 0.7;

/**
 * How far a one-line title may shrink to fit beside its header's buttons (Text's `fit`), as a
 * fraction of its size: to FIT_FLOOR, but never below MIN_TEXT_SIZE (D38). A face at or under the
 * minimum does not shrink. A wide face (Arcade's pixels) then shows the whole word, not a cut one.
 */
export function fitScale(fontSize: number | undefined): number {
  if (fontSize === undefined || fontSize <= MIN_TEXT_SIZE) return 1;
  return Math.max(FIT_FLOOR, MIN_TEXT_SIZE / fontSize);
}

/**
 * typography.css --leading-*: display, heading, body (body 2-6 and the thread's 16/24) and lede
 * (14/1.55).
 */
export const LEADING = Object.freeze({ display: 1.05, heading: 1.15, body: 1.5, lede: 1.55 });

/** typography.css --tracking-* (em); figures take cc-stats' -0.02em. */
export const TRACKING = Object.freeze({
  display: -0.02,
  heading: -0.015,
  eyebrow: 0.1,
  label: 0.12,
  figure: -0.02,
});

export type TypeFamily = keyof typeof TYPE_FAMILIES;

export type TypeRole =
  | 'title1'
  | 'title2'
  | 'title3'
  | 'title4'
  | 'title5'
  | 'title6'
  | 'body1'
  | 'body2'
  | 'body3'
  | 'body4'
  | 'body5'
  | 'body6'
  | 'thread'
  | 'threadTitle1'
  | 'threadTitle2'
  | 'eyebrow'
  | 'label'
  | 'figure1'
  | 'figure2'
  | 'figure3';

export type TypeSpec = {
  readonly family: TypeFamily;
  readonly weight: FontWeight;
  readonly size: number;
  readonly leading: number;
  /** em */
  readonly tracking: number;
  readonly uppercase?: boolean;
  readonly tabular?: boolean;
};

/** A React Native text style, structurally its TextStyle. */
export type TypeStyle = {
  readonly fontFamily: string;
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly letterSpacing: number;
  readonly textTransform?: 'uppercase';
  readonly fontVariant?: ('tabular-nums' | 'small-caps')[];
};

export type TypeScale = Readonly<Record<TypeRole, TypeStyle>>;

const title = (
  size: number,
  leading: number = LEADING.heading,
  tracking: number = TRACKING.heading,
): TypeSpec => ({ family: 'serif', weight: 500, size, leading, tracking });
const body = (size: number, leading: number = LEADING.body): TypeSpec => ({
  family: 'sans',
  weight: 400,
  size,
  leading,
  tracking: 0,
});
const mono = (tracking: number): TypeSpec => ({
  family: 'mono',
  weight: 600,
  size: MIN_TEXT_SIZE,
  leading: LEADING.heading,
  tracking,
  uppercase: true,
});
const figure = (size: number): TypeSpec => ({
  family: 'mono',
  weight: 600,
  size,
  leading: LEADING.heading,
  tracking: TRACKING.figure,
  tabular: true,
});

/** A scale's sizes, faces and spacing by role: what a scale is built from (buildTypeScale). */
export type TypeSpecs = Readonly<Record<TypeRole, TypeSpec>>;

/** The handoff's sizes by role; the comments name where the handoff uses each. */
export const TYPE_SPECS: TypeSpecs = Object.freeze({
  title1: title(28, LEADING.display, TRACKING.display), // Command Centre h1 (cc-h1)
  title2: title(23), // ticket sheet title
  title3: title(21), // digest greeting
  title4: title(15), // mission draft and Deliverable titles
  title5: title(14.5), // board card title
  title6: title(14), // digest row label, roster names
  body1: body(14, LEADING.lede), // default text; question text
  body2: body(13.5),
  body3: body(13), // lede and sub text
  body4: body(12.5), // tabs
  body5: body(12), // buttons and controls
  body6: body(11.5), // summaries and meta lines
  thread: body(16, LEADING.body), // the thread's words and the composer (the web's 16 px; D72)
  threadTitle1: title(19), // an h1 in Auto's answer (the web's 18 px serif, a step over 16)
  threadTitle2: title(17), // an h2 in Auto's answer (the web's 16 px serif, a step over 16)
  eyebrow: mono(TRACKING.eyebrow), // 'OPERATIONS · MON 19 OCT' (10.5 px in the handoff)
  label: mono(TRACKING.label), // header status, card meta, pip words (9-10 px in the handoff)
  figure1: figure(19), // glance counts
  figure2: figure(17),
  figure3: figure(15),
});

const DECIMALS_SCALE = 100;
const round = (value: number) => Math.round(value * DECIMALS_SCALE) / DECIMALS_SCALE;

export type TypeOverrides = { readonly weight?: FontWeight; readonly italic?: boolean };

/** A spec as a text style on its embedded face; throws for a face the app does not bundle. */
export function toTypeStyle(spec: TypeSpec, overrides: TypeOverrides = {}): TypeStyle {
  const weight = overrides.weight ?? spec.weight;
  const fontStyle = overrides.italic ? 'italic' : 'normal';
  const face = fontFace(TYPE_FAMILIES[spec.family], weight, fontStyle);
  if (!face) {
    throw new Error(
      `${TYPE_FAMILIES[spec.family]} ${weight} ${fontStyle} is not bundled (fonts.ts)`,
    );
  }
  return Object.freeze({
    fontFamily: face.postscriptName,
    fontSize: spec.size,
    lineHeight: round(spec.size * spec.leading),
    letterSpacing: round(spec.size * spec.tracking),
    ...(spec.uppercase ? { textTransform: 'uppercase' as const } : {}),
    ...(spec.tabular ? { fontVariant: ['tabular-nums' as const] } : {}),
  });
}

/** A role at another bundled weight or in italic (body at 500, a title in italic). */
export function typeStyle(role: TypeRole, overrides: TypeOverrides = {}): TypeStyle {
  return toTypeStyle(TYPE_SPECS[role], overrides);
}

/** The specs each built scale came from, so a role can be drawn at another weight in its own scale. */
const SPECS_OF = new WeakMap<TypeScale, TypeSpecs>();

/**
 * A scale from its specs, each role at its own weight (docs/app-standard.md rule 2.3): an app
 * built from this template adds a second scale as a list of sizes beside Studio's, which stays
 * pinned to its handoff. Throws for a role under MIN_TEXT_SIZE (D38, rule 2.4), naming it, so such
 * a scale never reaches a screen; a face the app does not bundle throws from toTypeStyle. The
 * specs are copied and frozen, so a later change to the caller's object cannot move the scale.
 */
export function buildTypeScale(specs: TypeSpecs): TypeScale {
  const small = Object.entries(specs).find(([, spec]) => spec.size < MIN_TEXT_SIZE);
  if (small) {
    throw new Error(`${small[0]} is ${small[1].size} pt: nothing is under ${MIN_TEXT_SIZE} pt`);
  }
  const kept: TypeSpecs = Object.freeze({ ...specs });
  const scale = Object.freeze(
    Object.fromEntries(Object.entries(kept).map(([role, spec]) => [role, toTypeStyle(spec)])),
  ) as TypeScale;
  SPECS_OF.set(scale, kept);
  return scale;
}

/** The specs behind a scale; Studio's for a scale built some other way. */
export function specsOf(scale: TypeScale): TypeSpecs {
  return SPECS_OF.get(scale) ?? TYPE_SPECS;
}

/** Studio's scale at each role's own weight. */
export const STUDIO_TYPE: TypeScale = buildTypeScale(TYPE_SPECS);
