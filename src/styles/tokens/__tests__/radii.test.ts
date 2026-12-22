// The style's corners (tokens/radii.ts): Fourteen's radius steps under the shape's names, its field
// at the control radius. The template's other styles' corners went with them.

import { describe, expect, it } from 'vitest';

import { FOURTEEN_RADII } from '../fourteen';
import { STYLE_RADII } from '../radii';

describe('STYLE_RADII', () => {
  it("is Fourteen's steps, a key and a one-line field round at both ends (PRD-008)", () => {
    expect(STYLE_RADII.fourteen).toEqual({
      ...FOURTEEN_RADII,
      input: FOURTEEN_RADII.full,
      key: FOURTEEN_RADII.full,
    });
  });

  it("uses only the design file's radius steps", () => {
    const steps = [0, 4, 8, 12, 16, 20, 24, 32, 9999];
    for (const radius of Object.values(STYLE_RADII.fourteen)) expect(steps).toContain(radius);
  });

  it('has the one style, frozen', () => {
    expect(Object.keys(STYLE_RADII)).toEqual(['fourteen']);
    expect(Object.isFrozen(STYLE_RADII)).toBe(true);
    expect(Object.isFrozen(STYLE_RADII.fourteen)).toBe(true);
  });
});
