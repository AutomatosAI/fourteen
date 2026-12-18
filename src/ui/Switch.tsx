// A switch: the app's own track and thumb in the system switch's size (51 by 31), painted from the
// tokens (switch-model.ts switchPaint: a track and a thumb that read at 3 to 1 in every palette),
// with its state also in a word beside it (§4.6: never only a colour). The thumb moves on a spring
// and stretches a little while it moves (switch-motion.ts); under Reduce Motion it does not move,
// it is drawn at its end. The track and the word are only drawn, out of the touch and out of the
// accessibility tree: the press round them is the control, grown to the 44 pt touch target by its
// slop, and it is the one switch VoiceOver and TalkBack hear, named by what it switches, checked or
// not. A disabled one is drawn faded and neither changes nor takes the touch. A row of settings
// puts it in a SwitchRow, where the whole row is the control instead.

import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useReduceMotion } from '../styles/provider/reduce-motion';
import { useTokens } from '../styles/theme';
import { Text } from './Text';
import { DISABLED_OPACITY } from './paint';
import {
  SWITCH_DETAIL_LEVEL,
  SWITCH_SLOP,
  pressSwitch,
  switchAccessibilityState,
  switchPaint,
  switchWord,
} from './switch-model';
import {
  SWITCH_SHAPE,
  SWITCH_SPRING,
  THUMB_SIZE,
  clampProgress,
  switchTarget,
  thumbTransform,
} from './switch-motion';

export type SwitchProps = {
  readonly value: boolean;
  readonly onChange: (next: boolean) => void;
  /** What it switches (a settings row's title). */
  readonly accessibilityLabel: string;
  readonly accessibilityHint?: string;
  readonly disabled?: boolean;
};

type FaceProps = { readonly value: boolean; readonly disabled: boolean };

/** The track and its thumb, drawn only: the thumb springs to its end when the value changes. */
function SwitchTrack({ value, disabled }: FaceProps) {
  const { colours, radii, depth } = useTokens();
  const paint = switchPaint(colours);
  const still = useReduceMotion();
  const progress = useSharedValue(switchTarget(value));
  useEffect(() => {
    const target = switchTarget(value);
    progress.value = still ? target : withSpring(target, SWITCH_SPRING);
  }, [value, still, progress]);

  const off = paint.trackColor.false;
  const on = paint.trackColor.true;
  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(clampProgress(progress.value), [0, 1], [off, on]),
  }));
  const thumbStyle = useAnimatedStyle(() => thumbTransform(progress.value));
  return (
    <Animated.View
      accessible={false}
      style={[
        styles.track,
        { borderRadius: radii.full, opacity: disabled ? DISABLED_OPACITY : 1 },
        trackStyle,
      ]}
    >
      <Animated.View
        style={[
          styles.thumb,
          { backgroundColor: paint.thumbColor, borderRadius: radii.full, boxShadow: depth.knob },
          thumbStyle,
        ]}
      />
    </Animated.View>
  );
}

/** The word and the track, drawn only: what holds them takes the touch and is heard. */
function SwitchFace({ value, disabled }: FaceProps) {
  const { spacing } = useTokens();
  return (
    <View
      style={[styles.face, { gap: spacing.space2 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text level={SWITCH_DETAIL_LEVEL} tone="muted">
        {switchWord(value)}
      </Text>
      <SwitchTrack value={value} disabled={disabled} />
    </View>
  );
}

export function Switch({
  value,
  onChange,
  accessibilityLabel,
  accessibilityHint,
  disabled = false,
}: SwitchProps) {
  return (
    <Pressable
      onPress={() => pressSwitch(value, disabled, onChange)}
      disabled={disabled}
      hitSlop={SWITCH_SLOP}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={switchAccessibilityState(value, disabled)}
    >
      <SwitchFace value={value} disabled={disabled} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  face: { flexDirection: 'row', alignItems: 'center', pointerEvents: 'none' },
  track: { width: SWITCH_SHAPE.width, height: SWITCH_SHAPE.height },
  thumb: {
    position: 'absolute',
    top: SWITCH_SHAPE.inset,
    left: SWITCH_SHAPE.inset,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
  },
});
