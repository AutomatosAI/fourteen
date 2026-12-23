// The names a workout is looked up by, which answer is whose, the room a picture is given and the
// ground it lies on (names.ts, size.ts, paper.ts).

import { describe, expect, it } from 'vitest';

import { WORKOUT } from '../../book/__tests__/fixtures';
import type { Workout } from '../../book/content';
import { contrastRatio, toHex } from '../../core/web/lib/look-kit/contrast';
import { LOOK_IDS, tokensFor } from '../../styles/tokens';
import { helpFor, namesOf } from '../names';
import { paperOf } from '../paper';
import { moveHelpOf, MOVES_MOST, type MoveHelp } from '../schemas';
import { PICTURE_TALLEST, pictureBox } from '../size';
import { answered } from './fixtures';

const HELP = moveHelpOf(answered()) as MoveHelp;

function workoutOf(...names: readonly string[]): Workout {
  const part = WORKOUT.parts[0]!;
  const moves = names.map((name) => ({ ...part.moves[0]!, name }));
  return { ...WORKOUT, parts: [{ ...part, moves }] } as Workout;
}

describe('the names asked for', () => {
  it('are each move once, in order, whatever its capitals and spaces', () => {
    const workout = workoutOf('Goblet squat', 'Plank', ' goblet  SQUAT ');
    expect(namesOf(workout)).toEqual(['Goblet squat', 'Plank']);
  });

  it('are never more than the server takes', () => {
    const names = Array.from({ length: MOVES_MOST + 4 }, (_, at) => `Move ${at}`);
    expect(namesOf(workoutOf(...names))).toHaveLength(MOVES_MOST);
  });
});

describe('whose answer is whose', () => {
  it('finds a move by its name, and nothing for another', () => {
    expect(helpFor([HELP], 'goblet squat')).toBe(HELP);
    expect(helpFor([HELP], 'Plank')).toBeNull();
    expect(helpFor([], 'Goblet squat')).toBeNull();
  });
});

describe('the room a picture is given', () => {
  it.each([
    { width: 400, height: 300 },
    { width: 300, height: 400 },
    { width: 100, height: 4000 },
    { width: 60, height: 40 },
  ])('keeps the shape of $width by $height, never larger nor too tall', (size) => {
    const box = pictureBox(size);
    expect(box.aspectRatio).toBeCloseTo(size.width / size.height);
    expect(box.maxWidth).toBeLessThanOrEqual(size.width);
    expect(box.maxWidth).toBeGreaterThanOrEqual(1);
    // A point of width, as the width is a whole number of them.
    const tall = (box.maxWidth - 1) / box.aspectRatio;
    expect(tall).toBeLessThanOrEqual(PICTURE_TALLEST);
  });

  it('may stand taller where the player gives it a room’s height, and no wider than it came', () => {
    expect(pictureBox({ width: 400, height: 400 }, 520).maxWidth).toBe(400);
    expect(pictureBox({ width: 1200, height: 1200 }, 520).maxWidth).toBe(520);
    expect(pictureBox({ width: 1200, height: 1200 }).maxWidth).toBe(PICTURE_TALLEST);
  });
});

describe('the ground a picture lies on', () => {
  it.each(LOOK_IDS.flatMap((look) => (['light', 'dark'] as const).map((scheme) => [look, scheme])))(
    'shows a black line drawing in %s, %s',
    (look, scheme) => {
      const paper = paperOf(tokensFor(look as never, scheme as never));
      expect(contrastRatio(toHex([0, 0, 0]), paper)).toBeGreaterThanOrEqual(7);
    },
  );
});
