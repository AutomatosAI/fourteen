// The picture of the week as drawn (PRD-004 US-407), in the look and the light or dark the person
// has on: the week card's ground with a soft glow of the session's colour in the corner, the title, what leads,
// the figures, the strip and the foot (PictureParts.tsx). It is a picture to be shared, so it is
// read out as one thing, its label saying all of it (words.ts); `collapsable={false}` keeps the
// view whole on Android for the capture, as the invite picture does.

import { forwardRef, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useRoles } from '../styles/theme';
import type { WrappedCard } from './card';
import { GLOW, layoutOf, PICTURE_WIDTH, type PictureShape } from './layout';
import { Figures, Foot, Lead, Strip } from './PictureParts';
import { PictureText } from './PictureText';
import { pictureLabel, titleOf } from './words';

const NOT_IN_AN_ID = /[^a-zA-Z0-9_-]/g;

function Glow({ height }: { readonly height: number }) {
  const { session } = useRoles();
  const id = `glow-${useId().replace(NOT_IN_AN_ID, '')}`;
  return (
    <Svg width={PICTURE_WIDTH} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient
          id={id}
          gradientUnits="userSpaceOnUse"
          cx={PICTURE_WIDTH}
          cy={0}
          r={GLOW.radius}
        >
          <Stop offset={0} stopColor={session} stopOpacity={GLOW.opacity} />
          <Stop offset={1} stopColor={session} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={PICTURE_WIDTH} height={height} fill={`url(#${id})`} />
    </Svg>
  );
}

export type WrappedPictureProps = Readonly<{ card: WrappedCard; shape: PictureShape }>;

export const WrappedPicture = forwardRef<View, WrappedPictureProps>(function WrappedPicture(
  { card, shape },
  ref,
) {
  const { weekCard } = useRoles();
  const layout = layoutOf(card, shape);
  const part = { card, layout, shape };
  return (
    <View
      ref={ref}
      collapsable={false}
      accessible
      accessibilityRole="image"
      accessibilityLabel={pictureLabel(card)}
      style={{ width: PICTURE_WIDTH, height: layout.height, backgroundColor: weekCard }}
    >
      <Glow height={layout.height} />
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.parts, { paddingHorizontal: layout.padX, paddingVertical: layout.padY }]}
      >
        <PictureText type={layout.title}>{titleOf(card)}</PictureText>
        <Lead {...part} />
        <Figures {...part} />
        <Strip {...part} />
        <Foot {...part} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  parts: { flex: 1, justifyContent: 'space-between' },
});
