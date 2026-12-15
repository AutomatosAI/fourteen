// The button: primary (ink, cream in Dark), secondary, outline (card) or ghost; sm (30) or md (40).
// Busy shows a spinner and takes no presses; disabled dims to half. The label is the accessibility
// label unless one is given; a small button reaches the 44 pt touch target through hitSlop. A5: the
// dress gives its radius, least height (Play's and HUD's 44, HUD's 46 inside a panel), label face,
// case and tracking, and its paints (Play's accent, cream and line; HUD's accent and accent line);
// a screen may ask for more height (the edge screens' 48 pt actions). The sizes are the style's
// (useStyle().controls, rule 3.5): Studio's 30 and 40 unless a style's list says otherwise. A
// `fill` paints it in one of the app's own roles instead (role-paint.ts: Yes in the dry colour).

import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { useDress, useInPanel } from '../styles/dress/use-dress';
import { useStyle } from '../styles/theme';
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
      : roleButtonPaint(style.roles, fill, { pressed, disabled });
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      hitSlop={hitSlopFor(height)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy }}
      style={({ pressed }) => {
        const tone = paintOf(pressed);
        return [
          styles.button,
          {
            minHeight: height,
            paddingHorizontal: spacing[metrics.paddingX],
            gap: spacing[metrics.gap],
            borderRadius: dress.button.radius,
            borderWidth: dress.edgeWidth,
            backgroundColor: tone.backgroundColor,
            borderColor: tone.borderColor,
            opacity: tone.opacity,
          },
          fullWidth ? styles.full : null,
        ];
      }}
    >
      {({ pressed }) => {
        const { color } = paintOf(pressed);
        return (
          <>
            {busy ? (
              <ActivityIndicator size="small" color={color} />
            ) : Icon ? (
              <Icon size={metrics.iconSize} color={color} strokeWidth={ICON_STROKE} />
            ) : null}
            <Text style={[labelFace, styles.label, { color }]} numberOfLines={2}>
              {label}
            </Text>
          </>
        );
      }}
    </Pressable>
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
