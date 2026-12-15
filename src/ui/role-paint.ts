// A button filled in one of the app's own roles rather than a shared token, pure: Yes on "Dry
// today?" is filled in the look's dry colour with its own ink (tokens/fourteen-roles.ts dry and
// dryForeground; in Classic the primary fill and ink it always had). Pressed and disabled behave as
// the primary button's: a solid fill a little lighter while pressed, half strength when disabled.

import type { FourteenRoles } from '../styles/tokens';
import { BUTTON_PAINTS, type ControlPaint, type ControlState } from './variants';
import { DISABLED_OPACITY } from './paint';

/** The roles a button may be filled in, each with the ink on it. */
export const BUTTON_FILLS = Object.freeze({
  dry: Object.freeze({ fill: 'dry', ink: 'dryForeground' }),
} as const);

export type ButtonFill = keyof typeof BUTTON_FILLS;

export function roleButtonPaint(
  roles: FourteenRoles,
  fill: ButtonFill,
  state: ControlState = {},
): ControlPaint {
  const pair = BUTTON_FILLS[fill];
  const pressed = Boolean(state.pressed) && !state.disabled;
  const opacity = state.disabled
    ? DISABLED_OPACITY
    : pressed
      ? BUTTON_PAINTS.primary.pressedOpacity
      : 1;
  return {
    backgroundColor: roles[pair.fill],
    borderColor: roles[pair.fill],
    color: roles[pair.ink],
    opacity,
  };
}
