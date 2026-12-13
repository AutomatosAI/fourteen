// The faces the app's one style draws with, over the font map (fonts.ts), so every face named here
// is an embedded TTF and nothing is fetched or loaded at run time (D-FONTS): Inter Tight 800 for
// display words and titles, Inter 400-600 for reading text, JetBrains Mono 600 for labels and
// figures written in mono (fourteen-tokens.json `font`). The other styles' faces went with them.

import {
  FONT_FAMILIES,
  fontFace,
  type FontFamily,
  type FontStyle,
  type FontWeight,
} from '../fonts';
import type { StyleId } from '../tokens/types';

/** A face by what CSS calls it: family, weight and style. */
export type FaceSpec = {
  readonly family: FontFamily;
  readonly weight: FontWeight;
  readonly style: FontStyle;
};

/** What a style draws: its display faces, its body faces and its mono faces. */
export type StyleFaceSet = {
  /**
   * Titles and display slots: the style's own face for them.
   */
  readonly display: Readonly<Record<string, FaceSpec>>;
  /** An emphasis face in a title; Fourteen has none. */
  readonly emphasis?: FaceSpec;
  readonly body: readonly FaceSpec[];
  readonly mono: readonly FaceSpec[];
};

function spec(family: FontFamily, weight: FontWeight, style: FontStyle = 'normal'): FaceSpec {
  return Object.freeze({ family, weight, style });
}

const F = FONT_FAMILIES;

const weights = (family: FontFamily, ...list: FontWeight[]) =>
  Object.freeze(list.map((weight) => spec(family, weight)));

export const STYLE_FACES = Object.freeze({
  fourteen: Object.freeze({
    display: Object.freeze({ heading: spec(F.interTight, 800) }),
    body: weights(F.inter, 400, 500, 600),
    mono: weights(F.jetbrainsMono, 600),
  }),
} satisfies Readonly<Record<StyleId, StyleFaceSet>>);

/** Every face a style asks for, display, emphasis, body and mono. */
export function facesOf(set: StyleFaceSet): readonly FaceSpec[] {
  return [
    ...Object.values(set.display),
    ...(set.emphasis ? [set.emphasis] : []),
    ...set.body,
    ...set.mono,
  ];
}

/**
 * Of a style's faces for one role (its body or its mono), the one at this weight; else the
 * heaviest lighter one; else the lightest it has.
 */
export function pickFace(faces: readonly FaceSpec[], weight: FontWeight): FaceSpec {
  const byWeight = [...faces].sort((a, b) => a.weight - b.weight);
  const lighter = byWeight.filter((face) => face.weight <= weight);
  const picked = lighter.length > 0 ? lighter[lighter.length - 1] : byWeight[0];
  if (!picked) throw new Error('a style role with no faces');
  return picked;
}

/** The fontFamily React Native needs for a face: its PostScript name; throws if not bundled. */
export function faceFor(
  family: FontFamily,
  weight: FontWeight,
  style: FontStyle = 'normal',
): string {
  const face = fontFace(family, weight, style);
  if (!face) throw new Error(`${family} ${weight} ${style} is not bundled (fonts.ts)`);
  return face.postscriptName;
}
