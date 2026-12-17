// The week score as a ring of dots (the dot board bent round): one dot a point the week can hold,
// 14 for a full week, lit clockwise from the top for each point made, with the score in the dot
// numerals in the middle and what it is out of under it. One image to VoiceOver and TalkBack, read
// by its label; the same score is in words wherever it is drawn. Colours are the dot board's roles.

import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useRoles } from '../styles/theme';
import { DotNumber } from '../today/DotNumber';
import { dotRingOf, pitchInside } from './rings';

export type DotRingProps = Readonly<{
  score: number;
  outOf: number;
  size: number;
  accessibilityLabel: string;
}>;

export function DotRing({ score, outOf, size, accessibilityLabel }: DotRingProps) {
  const { dotLit, dotUnlit } = useRoles();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[styles.box, { width: size, height: size }]}
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        {dotRingOf(outOf, score, size).map((dot, index) => (
          <Circle key={index} cx={dot.x} cy={dot.y} r={dot.r} fill={dot.lit ? dotLit : dotUnlit} />
        ))}
      </Svg>
      <DotNumber
        value={score}
        pitch={pitchInside(outOf, size)}
        accessibilityLabel={accessibilityLabel}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
