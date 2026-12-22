// The button: a key (PRD-008). Primary is the main key, outline and secondary the plain key, ghost
// the quiet key (only words until it is held); sm (44) or md (52). Held down it sinks 2 pt and
// changes its fill (KeyPress.tsx). Busy keeps its place, its word and a still ring, and takes no
// presses: nothing spins. Off, it lies flat with a dashed line. The label is the accessibility label
// unless one is given; a small button reaches the 44 pt touch target through hitSlop. The dress gives
// its radius, least height, label face and paints; a screen may ask for more height. The sizes are
// the style's (useStyle().controls, rule 3.5). A `fill` paints it in one of the app's own roles
// instead (role-paint.ts: Yes in the dry colour).

import type { LucideIcon } from 'lucide-react-native';
import LoaderCircle from 'lucide-react-native/icons/loader-circle';
import { StyleSheet } from 'react-native';

import { useDress, useInPanel } from '../styles/dress/use-dress';
import { useStyle } from '../styles/theme';
import { KeyPress } from './KeyPress';
import { Text } from './Text';
import { buttonHeight, controlLabel, dressedButtonPaint } from './dressed';
import { ICON_STROKE, hitSlopFor } from './paint';
import { roleButtonPaint, type ButtonFill } from './role-paint';
import type { ButtonSize, ButtonVariant } from './variants';

export type ButtonProps = {
  readonly label: string;
  readonly onPress: () => void;
  readonly variant?: ButtonVariant;
  /** Filled in one of the app's own roles, over the variant's paint (Yes: 'dry'). */
  readonly fill?: ButtonFill;
  readonly size?: ButtonSize;
  readonly icon?: LucideIcon;
  readonly disabled?: boolean;
  readonly busy?: boolean;
  /** Stretches across its container (a sheet's one main action, say). */
  readonly fullWidth?: boolean;
  /** The least height where a screen draws the button taller than its size (the edges' 48). */
  readonly minHeight?: number;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  fill,
  size = 'md',
  icon: Icon,
  disabled = false,
  busy = false,
  fullWidth = false,
  minHeight = 0,
  accessibilityLabel,
  accessibilityHint,
}: ButtonProps) {
  const style = useStyle();
  const dress = useDress();
  const inPanel = useInPanel();
  const { spacing } = style.tokens;
  const metrics = style.controls.button[size];
  const height = Math.max(buttonHeight(dress, metrics.height, inPanel), minHeight);
  const labelFace = controlLabel(style, dress, metrics.level);
  const inactive = disabled || busy;
  const paintOf = (pressed: boolean) =>
    fill === undefined
      ? dressedButtonPaint(dress, variant, { pressed, disabled })
      : roleButtonPaint(style.tokens, style.roles, fill, { pressed, disabled });
  return (
    <KeyPress
      onPress={onPress}
      disabled={inactive}
      hitSlop={hitSlopFor(height)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy }}
      face={(pressed) => {
        const { color: _ink, ...tone } = paintOf(pressed);
        return [
          styles.button,
          {
            minHeight: height,
            paddingHorizontal: spacing[metrics.paddingX],
            gap: spacing[metrics.gap],
            borderRadius: dress.button.radius,
            borderWidth: dress.edgeWidth,
          },
          tone,
          fullWidth ? styles.full : null,
        ];
      }}
    >
      {(pressed) => {
        const { color } = paintOf(pressed);
        const Mark = busy ? LoaderCircle : Icon;
        return (
          <>
            {Mark ? <Mark size={metrics.iconSize} color={color} strokeWidth={ICON_STROKE} /> : null}
            <Text style={[labelFace, styles.label, { color }]} numberOfLines={2}>
              {label}
            </Text>
          </>
        );
      }}
    </KeyPress>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  full: { alignSelf: 'stretch' },
  label: { flexShrink: 1, textAlign: 'center' },
});
