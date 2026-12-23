// The player on an iPad (PRD-009 US-906): read from across a room, with a larger dial and count and
// the move's picture beside them when wide; on a phone, exactly the phone's own. At each width the
// iPad standard checks, and at the largest text size.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { PLAYER_TITLES } from '../../styles/fourteen-type';
import { PLAYER_SIZES, playerSizeFor } from '../dial-model';
import { BESIDE_MOST, ROOM_TITLE, dialFor, playerStage } from '../player-stage';

const at = (width: number, height: number, fontScale = 1) =>
  playerStage({ width, height, fontScale });

describe('on a phone', () => {
  it('is the phone’s own size and name, at any text size', () => {
    for (const [width, height] of [
      [320, 568],
      [375, 812],
      [430, 932],
    ] as const) {
      const size = playerSizeFor({ width, height });
      for (const scale of [1, 3.12]) {
        expect(at(width, height, scale)).toEqual({
          layout: 'phone',
          size: PLAYER_SIZES[size],
          title: PLAYER_TITLES[size],
          most: null,
        });
      }
    }
  });
});

describe('on more room', () => {
  it.each([
    [744, 1133, 'tall'],
    [834, 1194, 'tall'],
    [1024, 768, 'beside'],
    [1024, 1366, 'beside'],
    [1366, 1024, 'beside'],
  ] as const)('at %i x %i is %s, with a larger dial than any phone’s', (width, height, layout) => {
    const stage = at(width, height);
    expect(stage.layout).toBe(layout);
    expect(stage.size.dial.disc).toBeGreaterThan(PLAYER_SIZES.large.dial.disc);
    expect(stage.title).toBe(ROOM_TITLE);
    const room = layout === 'beside' ? Math.min(BESIDE_MOST, width) / 2 : width;
    expect(stage.size.dial.disc).toBeLessThan(room);
    expect(stage.size.dial.disc).toBeLessThanOrEqual(height / 2);
  });

  it('gives the words the whole width at the largest text size', () => {
    for (const [width, height] of [
      [1024, 768],
      [1366, 1024],
    ] as const) {
      expect(at(width, height, 3.12)).toMatchObject({
        layout: 'tall',
        title: PLAYER_TITLES.large,
      });
    }
  });

  it('keeps the arc in the groove, clear of the face, at every size it can draw', () => {
    for (let disc = 228; disc <= 520; disc += 1) {
      const { dial } = dialFor(disc);
      expect(dial.radius - dial.arc / 2, String(disc)).toBeGreaterThan(dial.face / 2);
      expect(dial.radius + dial.arc / 2, String(disc)).toBeLessThan(dial.disc / 2 - dial.inset);
    }
  });
});

describe('the drawing', () => {
  const read = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');

  it('takes all the room for a step, and keeps the keys a form’s width', () => {
    expect(read('PlayerScreen.tsx')).toContain('<Screen edges={ABOVE_THE_FOOT} width="full">');
    expect(read('PlayerFoot.tsx')).toContain('<Reading width="form"');
  });

  it('gives the move’s picture the dial’s height across a room, and a phone what it had', () => {
    const step = read('PlayerStep.tsx');
    expect(step).toContain("stage.layout === 'phone' ? null : stage.size.dial.disc");
    expect(step).toContain('<PictureRoom.Provider value={room}>');
    expect(read('../moves/MoveHelpView.tsx')).toContain('if (room === null) return null;');
  });
});
