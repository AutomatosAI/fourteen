// The player's dial (PRD-008; its sizes in dial-model.ts): the time left as an arc in a groove round
// a raised face, the count in dots on it. The arc is drawn again with the count, four times a
// second, and shrinks back towards the top with no easing of its own; a rest's fills first, once
// (use-refill.ts). A move in reps and the finish have the face alone. The count is one image to
// VoiceOver and TalkBack, read by its label; everything else here is drawing.

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { LampDefs, useLampPaint } from '../charts/Lamps';
import { arcPath } from '../charts/rings';
import { useRoles, useTokens } from '../styles/theme';
import type { DepthName } from '../styles/tokens';
import { DotNumber } from '../today/DotNumber';
import { Text } from '../ui';
import { ARC_GLOW_WIDER, pitchOn, type DialSize, type FaceSize } from './dial-model';
import { useRefill } from './use-refill';

/** The part of the face's width its unit may take, where the face is narrower under the count. */
const UNIT_PART = 0.7;

export type CountProps = Readonly<{ value: number; label: string; unit: string }>;

type DiscProps = Readonly<{
  size: number;
  depth: DepthName;
  sunken?: boolean;
  children?: ReactNode;
}>;

/** One round surface, in the middle of what holds it. */
function Disc({ size, depth: name, sunken = false, children }: DiscProps) {
  const { colours, depth, relief } = useTokens();
  return (
    <View
      style={[
        styles.disc,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: sunken ? relief.well : colours.card,
          borderColor: colours.border,
          boxShadow: depth[name],
        },
      ]}
    >
      {children}
    </View>
  );
}

function Count({ value, label, unit, face, pitch }: CountProps & Omit<FaceSize, 'box'>) {
  const { spacing } = useTokens();
  return (
    <View style={[styles.count, { gap: spacing.space2 }]}>
      <DotNumber value={value} accessibilityLabel={label} pitch={pitchOn(face, pitch, value)} />
      <Text
        level={1}
        weight={600}
        tone="muted"
        fit
        style={[styles.unit, { maxWidth: face * UNIT_PART }]}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        {unit}
      </Text>
    </View>
  );
}

/** A count on a raised face, with no clock round it. */
export function CountFace({ size, ...count }: CountProps & { readonly size: FaceSize }) {
  return (
    <View style={[styles.box, { minHeight: size.box }]}>
      <Disc size={size.face} depth="raised">
        <Count {...count} face={size.face} pitch={size.pitch} />
      </Disc>
    </View>
  );
}

function Arc({ size, share }: { readonly size: DialSize; readonly share: number }) {
  const paint = useLampPaint(useRoles().dotLit);
  const d = arcPath(size.disc / 2, size.radius, share);
  if (d === '') return null;
  const line = { d, fill: 'none', strokeLinecap: 'round' } as const;
  return (
    <Svg width={size.disc} height={size.disc} style={styles.over} pointerEvents="none">
      <LampDefs paint={paint} />
      <Path
        {...line}
        stroke={paint.colour}
        strokeOpacity={paint.spec.arcGlow}
        strokeWidth={size.arc + ARC_GLOW_WIDER}
      />
      <Path {...line} stroke={paint.bar} strokeWidth={size.arc} />
    </Svg>
  );
}

export type DialProps = CountProps &
  Readonly<{
    size: DialSize;
    /** How much of the clock is left, 1 to 0. */
    share: number;
    /** A rest: its arc fills as it begins. */
    refills: boolean;
  }>;

export function Dial({ size, share, refills, ...count }: DialProps) {
  const filled = useRefill(refills);
  return (
    <View style={[styles.box, { width: size.disc, height: size.disc }]}>
      <View style={styles.over}>
        <Disc size={size.disc} depth="raised">
          <Disc size={size.disc - size.inset * 2} depth="well" sunken />
        </Disc>
      </View>
      <Arc size={size} share={share * filled} />
      <Disc size={size.face} depth="key">
        <Count {...count} face={size.face} pitch={size.pitch} />
      </Disc>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  disc: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  over: { position: 'absolute', left: 0, top: 0 },
  count: { alignItems: 'center' },
  unit: { textAlign: 'center' },
});
