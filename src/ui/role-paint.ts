// A button filled in one of the app's own roles rather than a shared token, pure: Yes on "Dry
// today?" is a key in the look's dry colour with its own ink (tokens/fourteen-roles.ts dry and
// dryForeground; in Classic the primary fill and ink it always had). Held down and off it behaves
// as the main key does.

import type { FourteenRoles } from '../styles/tokens';
import { keyPaint, type ControlPaint, type ControlState, type KeyTokens } from './variants';

/** The roles a button may be filled in, each with the ink on it and its fill while held down. */
export const BUTTON_FILLS = Object.freeze({
  dry: Object.freeze({ fill: 'dry', ink: 'dryForeground', held: 'dryHeld' }),
} as const);

export type ButtonFill = keyof typeof BUTTON_FILLS;

export function roleButtonPaint(
  tokens: KeyTokens,
  roles: FourteenRoles,
  fill: ButtonFill,
  state: ControlState = {},
): ControlPaint {
  const names = BUTTON_FILLS[fill];
  const face = {
    fill: roles[names.fill],
    held: tokens.relief[names.held],
    ink: roles[names.ink],
    line: null,
  };
  return keyPaint(tokens, face, state);
}
