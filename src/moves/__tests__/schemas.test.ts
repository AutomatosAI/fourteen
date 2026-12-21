// The lookup's answer (schemas.ts): nothing is shown without its whole credit, steps are screened
// before anything holds them, and one unreadable move takes no other with it.

import { describe, expect, it } from 'vitest';

import { LookupSchema, moveHelpOf } from '../schemas';
import { answered, PICTURE, SA3, SA4, SOURCE, STEPS } from './fixtures';

describe('one move', () => {
  it('is its picture and its steps, each with its own credit', () => {
    expect(moveHelpOf(answered())).toEqual({
      name: 'Goblet squat',
      source: SOURCE,
      picture: { ...PICTURE, credit: SA3 },
      steps: { lines: STEPS, credit: SA4 },
      library: null,
    });
  });

  it('carries the moves library’s move it opens, and is kept for that alone', () => {
    expect(moveHelpOf(answered({ library: 3 }))?.library).toBe(3);
    const none = { picture: null, steps: null, source: SOURCE };
    expect(moveHelpOf(answered({ picture: null, steps: null, credit: none, library: 3 }))).toEqual({
      name: 'Goblet squat',
      source: SOURCE,
      picture: null,
      steps: null,
      library: 3,
    });
    for (const library of [0, -1, 1.5, '3', 2_147_483_648]) {
      expect(moveHelpOf(answered({ credit: none, library }))).toBeNull();
    }
  });

  it('may have only one of the two', () => {
    const credit = { picture: SA3, steps: null, source: SOURCE };
    expect(moveHelpOf(answered({ steps: null, credit }))?.steps).toBeNull();
    const only = { picture: null, steps: SA4, source: SOURCE };
    expect(moveHelpOf(answered({ picture: null, credit: only }))?.picture).toBeNull();
  });

  it.each([
    ['none', null],
    ['no author', { ...SA3, author: '' }],
    ['no licence', { ...SA3, licence: '' }],
    ['no licence field', { author: SA3.author, licenceUrl: SA3.licenceUrl }],
    ['no licence address', { author: SA3.author, licence: SA3.licence }],
  ])('leaves a picture out when its credit has %s, and keeps the steps', (_, picture) => {
    const help = moveHelpOf(answered({ credit: { picture, steps: SA4, source: SOURCE } }));
    expect(help?.picture).toBeNull();
    expect(help?.steps?.lines).toEqual(STEPS);
  });

  it('leaves steps out when their credit is not whole, and keeps the picture', () => {
    const steps = { ...SA4, licence: '' };
    const help = moveHelpOf(answered({ credit: { picture: SA3, steps, source: SOURCE } }));
    expect(help?.steps).toBeNull();
    expect(help?.picture?.id).toBe('p-1');
  });

  it('is nothing with neither, no source, or no credit at all', () => {
    const none = { picture: null, steps: null, source: SOURCE };
    expect(moveHelpOf(answered({ credit: none }))).toBeNull();
    expect(moveHelpOf(answered({ credit: { picture: SA3, steps: SA4 } }))).toBeNull();
    expect(moveHelpOf(answered({ credit: undefined }))).toBeNull();
    expect(moveHelpOf('a move')).toBeNull();
  });

  it('drops every step when the safety screen holds one back', () => {
    const help = moveHelpOf(answered({ steps: [STEPS[0], 'Have a beer tonight.'] }));
    expect(help?.steps).toBeNull();
    expect(help?.picture?.id).toBe('p-1');
  });

  it('shows ordinary steps about a dumbbell', () => {
    const steps = [
      'Lower the dumbbells slowly until your arms are straight.',
      'Keep your back flat.',
    ];
    expect(moveHelpOf(answered({ steps }))?.steps?.lines).toEqual(steps);
  });

  it.each([
    { id: 'p-1', width: 0, height: 300 },
    { id: 'p-1', width: 400, height: 9000 },
    { id: 'p-1' },
  ])('leaves out a picture whose shape cannot be kept room for', (picture) => {
    expect(moveHelpOf(answered({ picture }))?.picture).toBeNull();
  });
});

describe('the answer', () => {
  it('drops a move it cannot read and keeps the others', () => {
    const { moves } = LookupSchema.parse({ moves: [{ name: 7 }, answered(), null] });
    expect(moves.map((move) => move.name)).toEqual(['Goblet squat']);
  });

  it('is refused when it is not a list', () => {
    expect(LookupSchema.safeParse({}).success).toBe(false);
    expect(LookupSchema.safeParse({ moves: 'none' }).success).toBe(false);
  });
});
