// Where the group's name goes: on the key while it is read whole there, under it once it would not be.

import { describe, expect, it } from 'vitest';

import { nameFits } from '../offer';

describe('the group’s name on the Train together key', () => {
  it('is there for a usual name at the usual sizes', () => {
    for (const fontScale of [0.82, 1, 1.12]) expect(nameFits('The lads', fontScale)).toBe(true);
  });

  it('goes under it at large text, and for a long name at any size', () => {
    for (const fontScale of [1.79, 2.64, 3.57]) expect(nameFits('The lads', fontScale)).toBe(false);
    expect(nameFits('Saturday morning five a side', 1)).toBe(false);
    expect(nameFits('Saturday morning five a side', 0.82)).toBe(false);
  });
});
