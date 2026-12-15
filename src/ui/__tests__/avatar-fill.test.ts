// The initials' fills (avatar-fill.ts): your own disc always avatar3, everyone else one of the
// other five, the same name always the same fill.

import { describe, expect, it } from 'vitest';

import { AVATAR_ROLES } from '../../styles/tokens';
import { avatarRole } from '../avatar-fill';

const NAMES = ['Bob', 'Sean', 'Tom', 'Declan', 'Mick', 'Aoife', 'Siobhán', 'Pádraig', '', '  '];

describe('avatarRole', () => {
  it('gives your own disc avatar3, whatever your name', () => {
    for (const name of NAMES) expect(avatarRole(name, true)).toBe('avatar3');
  });

  it('gives everyone else one of the other five, never yours', () => {
    for (const name of NAMES) {
      const role = avatarRole(name);
      expect(AVATAR_ROLES).toContain(role);
      expect(role).not.toBe('avatar3');
    }
  });

  it('keeps the same name on the same fill, whatever its case or spaces', () => {
    expect(avatarRole('Declan')).toBe(avatarRole('Declan'));
    expect(avatarRole(' declan ')).toBe(avatarRole('Declan'));
  });

  it('spreads a group across more than one fill', () => {
    expect(new Set(NAMES.map((name) => avatarRole(name))).size).toBeGreaterThan(2);
  });
});
