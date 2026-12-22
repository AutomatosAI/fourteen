// The lit drawings' numbers (PRD-008): the parts of a stacked bar inside their trough, a
// lamp's glow and lip, and which colours a look lights.

import { describe, expect, it } from 'vitest';

import { LOOK_ROLES, tokensFor } from '../../styles/tokens';
import { PART_GAP, glowRoom, lipOf, litPairOf, partsIn } from '../lamps-model';

const TOKENS = tokensFor('classic', 'dark');
const ROLES = LOOK_ROLES.classic.dark;

describe('a stacked bar’s parts', () => {
  it('lie in order inside the trough with a gap between two', () => {
    const [first, second] = partsIn(
      [
        { start: 0, length: 60 },
        { start: 60, length: 40 },
      ],
      100,
    );
    expect(first.x).toBeGreaterThan(0);
    expect(second.x - (first.x + first.width)).toBeCloseTo(PART_GAP);
    expect(second.x + second.width).toBeLessThan(100);
  });

  it('leave out an empty part, keep a tiny one in sight, and end the last drawn one at the trough', () => {
    const parts = partsIn(
      [
        { start: 0, length: 0.2 },
        { start: 0.2, length: 99.8 },
        { start: 100, length: 0 },
      ],
      100,
    );
    expect(parts[0].width).toBe(1);
    expect(parts[1].x + parts[1].width).toBeCloseTo(98.5);
    expect(parts[2].width).toBe(0);
    expect(partsIn([{ start: 0, length: 0 }], 0)).toEqual([{ x: 0, width: 0 }]);
  });
});

describe('a lamp', () => {
  it('has a lip never too thin to see and room round it for its glow', () => {
    expect(lipOf(10)).toBe(2);
    expect(lipOf(1)).toBe(0.8);
    expect(glowRoom(10)).toBe(3);
  });

  it('is lit in the look’s own pair, and any other colour is drawn as it is', () => {
    const { relief, colours } = TOKENS;
    const roles = ROLES;
    expect(litPairOf(roles.session, roles, relief)).toBe(relief.lit.session);
    expect(litPairOf(roles.dry, roles, relief)).toBe(relief.lit.dry);
    const flat = colours.mutedForeground;
    expect(litPairOf(flat, roles, relief)).toEqual({ top: flat, bottom: flat });
  });
});
