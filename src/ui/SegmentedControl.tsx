// The segmented control, a part switch (PRD-008): the parts sit in one well and the chosen one
// stands up as a key, which slides to the next one chosen (SlidingKey.tsx). Light / Dark / System,
// Week score / Season total. A tab list to VoiceOver: the group has a label and each segment says
// whether it is selected; to the eye the chosen one is told by its key and a heavier face, never by
// colour alone. The sizes are the style's (useStyle().controls.segment, rule 3.5): a segment is at
// least 38 tall, so with the track's 3 pt inset as its slop it takes the 44 pt touch in every style
// (a slop past the track is lost); the list's builder refuses one that would not.

import { Pressable, StyleSheet, View } from 'react-native';

import { POINTER } from '../layout/pointer';
import { useDress } from '../styles/dress/use-dress';
import { useStyle } from '../styles/theme';
import { Text } from './Text';
import { SlidingKey, usePartPlaces } from './SlidingKey';
import { controlLabel } from './dressed';
import { MIN_TOUCH } from './paint';
import { segmentSlop } from './variants';

const SEGMENT_LABEL_LEVEL = 3;

export type SegmentOption<T extends string> = { readonly value: T; readonly label: string };

export type SegmentedControlProps<T extends string> = {
  readonly options: readonly SegmentOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  /** What the group chooses ('Digest time'). */
  readonly accessibilityLabel: string;
  readonly disabled?: boolean;
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  disabled = false,
}: SegmentedControlProps<T>) {
  const style = useStyle();
  const dress = useDress();
  const { colours, radii, spacing, relief } = style.tokens;
  const { segment } = dress.paints;
  const sizes = style.controls.segment;
  const { places, place } = usePartPlaces();
  const line = disabled ? relief.edge : segment.line;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.track,
        {
          backgroundColor: disabled ? undefined : segment.track,
          borderColor: line,
          borderStyle: disabled ? 'dashed' : 'solid',
          borderRadius: radii.full,
          boxShadow: disabled ? undefined : segment.well,
          padding: sizes.trackInset,
          gap: sizes.gap,
        },
      ]}
    >
      {disabled ? null : <SlidingKey at={places[value]} />}
      {options.map((option) => {
        const selected = option.value === value;
        const face = controlLabel(style, dress, SEGMENT_LABEL_LEVEL, selected ? 700 : 500);
        const ink = selected && !disabled ? segment.selectedInk : segment.restInk;
        return (
          <Pressable
            key={option.value}
            onLayout={place(option.value)}
            onPress={() => onChange(option.value)}
            disabled={disabled}
            hitSlop={segmentSlop(sizes)}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected, disabled }}
            style={({ pressed }) => [
              POINTER,
              styles.segment,
              {
                // held down, a part not chosen shows the outline of the key it would be
                borderColor: pressed && !selected ? colours.border : 'transparent',
                borderRadius: radii.full,
                paddingVertical: sizes.paddingY,
                minHeight: sizes.minHeight,
                paddingHorizontal: spacing.space4,
              },
            ]}
          >
            <Text fit style={[face, { color: ink }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', alignSelf: 'flex-start', maxWidth: '100%', borderWidth: 1 },
  segment: {
    flexShrink: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: MIN_TOUCH,
    borderWidth: 1,
  },
});
