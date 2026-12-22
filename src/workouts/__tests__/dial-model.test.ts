// The player's dial (PRD-008): which size a phone gets, and a count that always fits its face.

import { describe, expect, it } from 'vitest';

import { DOT_PITCH_MIN, columnsOf } from '../../today/dot-numerals';
import { FINISH_FACE, PLAYER_SIZES, pitchOn, playerSizeFor } from '../dial-model';

describe('the player’s size', () => {
  it('is large on a phone with room for the dial and its words, small on the rest', () => {
    expect(playerSizeFor({ width: 402, height: 874 })).toBe('large');
    expect(playerSizeFor({ width: 375, height: 667 })).toBe('small');
    expect(playerSizeFor({ width: 360, height: 800 })).toBe('small');
    expect(playerSizeFor({ width: 320, height: 568 })).toBe('small');
  });

  it('leaves the arc in the groove, clear of the face', () => {
    for (const { dial } of Object.values(PLAYER_SIZES)) {
      expect(dial.radius - dial.arc / 2).toBeGreaterThan(dial.face / 2);
      expect(dial.radius + dial.arc / 2).toBeLessThan(dial.disc / 2 - dial.inset);
    }
  });
});

describe('the count’s dots', () => {
  it('fit their face for one to four figures', () => {
    const faces = [...Object.values(PLAYER_SIZES).flatMap((s) => [s.dial, s.reps]), FINISH_FACE];
    for (const { face, pitch } of faces) {
      for (const value of [7, 45, 120, 1200]) {
        const at = pitchOn(face, pitch, value);
        expect(at).toBeLessThanOrEqual(pitch);
        expect(at).toBeGreaterThanOrEqual(DOT_PITCH_MIN);
        expect(at * columnsOf(value)).toBeLessThanOrEqual(face);
      }
    }
  });
});
