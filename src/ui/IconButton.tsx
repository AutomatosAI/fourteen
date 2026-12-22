// An icon-only button: a lucide icon, and an accessibility label it cannot be without (the icon
// says nothing to VoiceOver). A round key (PRD-008): the dress gives its radius and paints, and it
// sinks while held (KeyPress.tsx). The box and icon sizes are the style's (useStyle().controls, rule
// 3.5).

import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet } from 'react-native';

import { useDress } from '../styles/dress/use-dress';
import { useStyle } from '../styles/theme';
import { KeyPress } from './KeyPress';
import { dressedButtonPaint } from './dressed';
import { ICON_STROKE, hitSlopFor } from './paint';
import type { ButtonVariant, IconButtonSize } from './variants';

export type IconButtonProps = {
  readonly icon: LucideIcon;
  readonly accessibilityLabel: string;
  readonly onPress: () => void;
  readonly variant?: ButtonVariant;
  readonly size?: IconButtonSize;
  readonly round?: boolean;
  readonly disabled?: boolean;
  readonly accessibilityHint?: string;
  /** A choice that is on (the brief's thumbs): VoiceOver hears it selected. */
  readonly selected?: boolean;
};

export function IconButton({
  icon: Icon,
  accessibilityLabel,
  onPress,
  variant = 'ghost',
  size = 'md',
  round = false,
  disabled = false,
  accessibilityHint,
  selected,
}: IconButtonProps) {
  const dress = useDress();
  const { box, icon } = useStyle().controls.iconButton[size];
  return (
    <KeyPress
      onPress={onPress}
      disabled={disabled}
      hitSlop={hitSlopFor(box, box)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected === undefined ? { disabled } : { disabled, selected }}
      face={(pressed) => {
        const { color: _ink, ...tone } = dressedButtonPaint(dress, variant, { pressed, disabled });
        return [
          styles.button,
          {
            width: box,
            height: box,
            borderRadius: round ? dress.radii.full : dress.button.radius,
            borderWidth: dress.edgeWidth,
          },
          tone,
        ];
      }}
    >
      {(pressed) => (
        <Icon
          size={icon}
          color={dressedButtonPaint(dress, variant, { pressed, disabled }).color}
          strokeWidth={ICON_STROKE}
        />
      )}
    </KeyPress>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
