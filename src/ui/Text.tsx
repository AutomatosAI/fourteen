// Every word on the phone: a role from the type scale (Title 1–6, Body 1–6, Mono label or figure
// 1–3, Eyebrow) in a tone from the tokens. Dynamic Type stays on (TEXT_SCALING) and nothing in the
// scale is below 11 pt (D38); a weight or italic the app does not bundle falls back to the role's.
// A5: the dress (dressed.ts) gives Play and HUD their own titles (Play's display face only at 19
// and above), eyebrows and labels; Studio and an installed theme are the scale, unchanged. Words
// that carry a meaning the tones do not (a coach's name, your own bubble's words) name one of the
// app's text roles as `ink` (tokens/fourteen-roles.ts TEXT_ROLES, each held at AA in every look).

import { useMemo } from 'react';
import {
  Text as NativeText,
  type StyleProp,
  type TextProps as NativeTextProps,
  type TextStyle,
} from 'react-native';

import type { FontWeight } from '../styles/fonts';
import { useStyle } from '../styles/theme';
import type { TextRole } from '../styles/tokens';
import { TEXT_SCALING, fitScale } from '../styles/type';
import { dressedTextFace } from './dressed';
import { toneColour } from './tone-colour';
import { defaultTone, textRole, type TextLevel, type TextTone, type TextVariant } from './variants';

export type TextProps = Omit<NativeTextProps, 'style' | 'allowFontScaling'> & {
  readonly variant?: TextVariant;
  readonly level?: TextLevel;
  readonly tone?: TextTone;
  /** One of the app's text roles, in place of the tone (a coach's name, your own bubble's words). */
  readonly ink?: TextRole;
  readonly weight?: FontWeight;
  readonly italic?: boolean;
  readonly style?: StyleProp<TextStyle>;
  /**
   * One line that shrinks to fit (fitScale: never below 11 pt) before it is cut short. It sets
   * numberOfLines, adjustsFontSizeToFit and minimumFontScale, over any the caller passes.
   */
  readonly fit?: boolean;
};

export function Text(props: TextProps) {
  const { variant = 'body', level, tone, ink, weight, italic, style, fit = false, ...rest } = props;
  const painted = useStyle();
  const role = textRole(variant, level);
  const face = useMemo(
    () => dressedTextFace(painted, role, { weight, italic }),
    [painted, role, weight, italic],
  );
  const { colours } = painted.tokens;
  const color =
    ink === undefined
      ? colours[toneColour(colours, tone ?? defaultTone(variant))]
      : painted.roles[ink];
  const fitted = fit
    ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: fitScale(face.fontSize) }
    : null;
  return <NativeText {...rest} {...fitted} {...TEXT_SCALING} style={[face, { color }, style]} />;
}
