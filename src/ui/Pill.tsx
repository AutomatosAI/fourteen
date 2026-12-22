// The filter pill: a small key (PRD-008), with an optional status dot and mono count (pill-count.ts:
// a step quieter than the label, as a colour the contrast test measures, never an opacity). The
// chosen one is filled with the ink and carries a tick. VoiceOver hears the label and the count
// ('Blocked, 3') and the selected state. The dress gives its height, radius, padding, label face and
// paints.

import Check from 'lucide-react-native/icons/check';
import { StyleSheet, View } from 'react-native';

import { useDress } from '../styles/dress/use-dress';
import { useStyle } from '../styles/theme';
import type { ColourName } from '../styles/tokens';
import { KeyPress } from './KeyPress';
import { Text } from './Text';
import { controlLabel, dressedPillPaint } from './dressed';
import { ICON_STROKE, hitSlopFor, joinLabel } from './paint';
import { pillCount } from './pill-count';
import { DOT_SIZE } from './variants';
import { markOn } from './accent';

const PILL_LABEL_LEVEL = 5;
/** The chosen pill's tick: chosen is never told by the fill alone. */
const TICK = 16;

export type PillProps = {
  readonly label: string;
  readonly selected: boolean;
  readonly onPress: () => void;
  readonly count?: number;
  /** The status dot's colour token. */
  readonly dot?: ColourName;
  readonly disabled?: boolean;
};

export function Pill({ label, selected, onPress, count, dot, disabled = false }: PillProps) {
  const style = useStyle();
  const dress = useDress();
  const { colours, radii, spacing } = style.tokens;
  const { pill } = dress;
  const weight = selected ? pill.selectedWeight : pill.restWeight;
  const labelFace = controlLabel(style, dress, PILL_LABEL_LEVEL, weight);
  const rest = dressedPillPaint(dress, selected, { disabled });
  const ink = rest.color;
  const countInk = (pressed: boolean) =>
    pillCount(dress, { selected, pressed }, colours.background).colour;
  return (
    <KeyPress
      onPress={onPress}
      disabled={disabled}
      hitSlop={hitSlopFor(pill.minHeight)}
      accessibilityRole="button"
      accessibilityLabel={joinLabel(label, count)}
      accessibilityState={{ selected, disabled }}
      face={(pressed) => {
        const { color: _ink, ...tone } = dressedPillPaint(dress, selected, { pressed, disabled });
        return [
          styles.pill,
          {
            minHeight: pill.minHeight,
            paddingHorizontal: spacing[pill.paddingX],
            gap: spacing.space2,
            borderRadius: pill.radius,
          },
          tone,
        ];
      }}
    >
      {(pressed) => (
        <>
          {selected ? <Check size={TICK} color={ink} strokeWidth={ICON_STROKE} /> : null}
          {dot ? (
            <View
              style={[
                styles.dot,
                {
                  backgroundColor: markOn(colours, dot, rest.backgroundColor),
                  borderRadius: radii.full,
                },
              ]}
            />
          ) : null}
          <Text style={[labelFace, { color: ink }]}>{label}</Text>
          {count === undefined ? null : (
            <Text variant="mono" style={{ color: countInk(pressed) }}>
              {count}
            </Text>
          )}
        </>
      )}
    </KeyPress>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
  dot: { width: DOT_SIZE, height: DOT_SIZE },
});
