// A button in one of the app's own roles (role-paint.ts): Yes in the look's dry colour with its
// own ink, pressed and disabled as the primary button; in Classic, exactly the primary button.

import { describe, expect, it } from 'vitest';

import { FOURTEEN_DARK, FOURTEEN_LIGHT } from '../../styles/dress/__tests__/fixtures';
import { LOOK_IDS, LOOK_ROLES } from '../../styles/tokens';
import { buttonPaint } from '../variants';
import { DISABLED_OPACITY } from '../paint';
import { roleButtonPaint } from '../role-paint';

describe('roleButtonPaint', () => {
  it.each(LOOK_IDS)("%s: Yes is the look's dry fill with its ink", (look) => {
    for (const scheme of ['light', 'dark'] as const) {
      const roles = LOOK_ROLES[look][scheme];
      expect(roleButtonPaint(roles, 'dry')).toEqual({
        backgroundColor: roles.dry,
        borderColor: roles.dry,
        color: roles.dryForeground,
        opacity: 1,
      });
    }
  });

  it('presses and disables as the primary button does', () => {
    const roles = LOOK_ROLES['night-match'].dark;
    const primary = buttonPaint(FOURTEEN_LIGHT.tokens.colours, 'primary', { pressed: true });
    expect(roleButtonPaint(roles, 'dry', { pressed: true }).opacity).toBe(primary.opacity);
    expect(roleButtonPaint(roles, 'dry', { disabled: true }).opacity).toBe(DISABLED_OPACITY);
    expect(roleButtonPaint(roles, 'dry', { pressed: true, disabled: true }).opacity).toBe(
      DISABLED_OPACITY,
    );
  });

  it('in Classic is exactly the primary button Yes was before', () => {
    for (const style of [FOURTEEN_LIGHT, FOURTEEN_DARK]) {
      const before = buttonPaint(style.tokens.colours, 'primary');
      expect(roleButtonPaint(style.roles, 'dry')).toEqual(before);
      expect(roleButtonPaint(style.roles, 'dry', { pressed: true })).toEqual(
        buttonPaint(style.tokens.colours, 'primary', { pressed: true }),
      );
    }
  });
});
