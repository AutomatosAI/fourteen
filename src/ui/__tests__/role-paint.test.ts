// A button in one of the app's own roles (role-paint.ts): Yes is a key in the look's dry colour with
// its own ink; held down it sinks into its darker fill, and off it lies flat, as the main key does.

import { describe, expect, it } from 'vitest';

import { LOOK_IDS, LOOK_ROLES, tokensFor } from '../../styles/tokens';
import { roleButtonPaint } from '../role-paint';
import { buttonPaint } from '../variants';

const SCHEMES = ['light', 'dark'] as const;

describe('roleButtonPaint', () => {
  it.each(LOOK_IDS)("%s: Yes is the look's dry fill with its ink, a key", (look) => {
    for (const scheme of SCHEMES) {
      const tokens = tokensFor(look, scheme);
      const roles = LOOK_ROLES[look][scheme];
      expect(roleButtonPaint(tokens, roles, 'dry')).toEqual({
        backgroundColor: roles.dry,
        borderColor: roles.dry,
        borderStyle: 'solid',
        color: roles.dryForeground,
        boxShadow: tokens.depth.key,
      });
    }
  });

  it.each(LOOK_IDS)(
    '%s: held it sinks into its own darker fill, and off it is any key off',
    (look) => {
      for (const scheme of SCHEMES) {
        const tokens = tokensFor(look, scheme);
        const roles = LOOK_ROLES[look][scheme];
        const held = roleButtonPaint(tokens, roles, 'dry', { pressed: true });
        expect(held.backgroundColor).toBe(tokens.relief.dryHeld);
        expect(held.color).toBe(roles.dryForeground);
        expect(held.boxShadow).toBe(tokens.depth.keyHeld);
        const off = buttonPaint(tokens, 'primary', { disabled: true });
        expect(roleButtonPaint(tokens, roles, 'dry', { disabled: true })).toEqual(off);
        expect(roleButtonPaint(tokens, roles, 'dry', { pressed: true, disabled: true })).toEqual(
          off,
        );
      }
    },
  );

  it('in Classic is exactly the main key', () => {
    for (const scheme of SCHEMES) {
      const tokens = tokensFor('classic', scheme);
      const roles = LOOK_ROLES.classic[scheme];
      for (const state of [{}, { pressed: true }, { disabled: true }]) {
        expect(roleButtonPaint(tokens, roles, 'dry', state)).toEqual(
          buttonPaint(tokens, 'primary', state),
        );
      }
    }
  });
});
