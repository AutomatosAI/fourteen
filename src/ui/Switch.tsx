// A switch: the app's own track and thumb in the system switch's size (51 by 31), a small key in a
// well (PRD-008; switch-model.ts switchFace), with its state also in a word beside it (§4.6: never
// only a colour). The thumb crosses in 160 ms (switch-motion.ts); under Reduce Motion it is drawn at
// its end. The track and the word are only drawn, out of the touch and out of the accessibility
// tree: the press round them is the control, grown to the 44 pt touch target by its slop, and it is
// the one switch VoiceOver and TalkBack hear, named by what it switches, checked or not. A disabled
// one lies flat with a dashed line and neither changes nor takes the touch. A row of settings puts
// it in a SwitchRow, where the whole row is the control instead.

import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useReduceMotion } from '../styles/provider/reduce-motion';
import { useTokens } from '../styles/theme';
import { Text } from './Text';
import { KEY_MOTION } from './key-motion';
import {
  SWITCH_DETAIL_LEVEL,
  SWITCH_SLOP,
  pressSwitch,
  switchAccessibilityState,
  switchFace,
  switchWord,
} from './switch-model';
import {
  SWITCH_SHAPE,
  THUMB_SIZE,
  clampProgress,
  switchTarget,
  thumbOffset,
} from './switch-motion';

const LINE = 1;

export type SwitchProps = {
  readonly value: boolean;
  readonly onChange: (next: boolean) => void;
  /** What it switches (a settings row's title). */
  readonly accessibilityLabel: string;
  readonly accessibilityHint?: string;
  readonly disabled?: boolean;
  /** The row round it is held down (SwitchRow.tsx). */
  readonly held?: boolean;
};

type FaceProps = {
  readonly value: boolean;
  readonly disabled: boolean;
  /** A finger is on it, or on the row it sits in. */
  readonly held: boolean;
};

/** The track and its thumb, drawn only: the thumb crosses to its end when the value changes. */
function SwitchTrack({ value, disabled, held }: FaceProps) {
  const tokens = useTokens();
  const { radii } = tokens;
  const paint = switchFace(tokens);
  const still = useReduceMotion();
  const progress = useSharedValue(switchTarget(value));
  useEffect(() => {
    progress.value = withTiming(switchTarget(value), { duration: still ? 0 : KEY_MOTION.onOff });
  }, [value, still, progress]);

  const { off, on, edge } = paint;
  // off, it is flat: told inside the one animated style, so nothing of the old fill is left on it
  const trackStyle = useAnimatedStyle(() => {
    if (disabled) return { backgroundColor: 'transparent', borderColor: edge };
    return {
      backgroundColor: interpolateColor(clampProgress(progress.value), [0, 1], [off, on]),
      borderColor: interpolateColor(clampProgress(progress.value), [0, 1], [edge, on]),
    };
  });
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: thumbOffset(progress.value) }],
  }));
  const thumbShadow = held ? paint.thumbHeldShadow : paint.thumbShadow;
  return (
    <Animated.View
      accessible={false}
      style={[
        styles.track,
        {
          borderRadius: radii.full,
          borderStyle: disabled ? 'dashed' : 'solid',
          boxShadow: value || disabled ? undefined : paint.wellShadow,
        },
        trackStyle,
      ]}
    >
      <Animated.View
        style={[
          styles.thumb,
          {
            backgroundColor: held ? paint.thumbHeld : paint.thumb,
            borderColor: edge,
            borderRadius: radii.full,
            boxShadow: disabled ? undefined : thumbShadow,
          },
          thumbStyle,
        ]}
      />
    </Animated.View>
  );
}

/** The word and the track, drawn only: what holds them takes the touch and is heard. */
function SwitchFace(props: FaceProps) {
  const { spacing } = useTokens();
  return (
    <View
      style={[styles.face, { gap: spacing.space2 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text level={SWITCH_DETAIL_LEVEL} tone="muted">
        {switchWord(props.value)}
      </Text>
      <SwitchTrack {...props} />
    </View>
  );
}

export function Switch({
  value,
  onChange,
  accessibilityLabel,
  accessibilityHint,
  disabled = false,
  held = false,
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
      {({ pressed }) => (
        <SwitchFace value={value} disabled={disabled} held={(held || pressed) && !disabled} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  face: { flexDirection: 'row', alignItems: 'center', pointerEvents: 'none' },
  track: { width: SWITCH_SHAPE.width, height: SWITCH_SHAPE.height, borderWidth: LINE },
  // placed inside the track's own line, so its inset is measured from there
  thumb: {
    position: 'absolute',
    top: SWITCH_SHAPE.inset - LINE,
    left: SWITCH_SHAPE.inset - LINE,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderWidth: LINE,
  },
});
