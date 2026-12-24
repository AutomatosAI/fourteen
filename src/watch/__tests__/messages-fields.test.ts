// Every field that may cross between the iPhone and the watch (PRD-009 US-909, watch standard W7.5),
// listed here so a new one fails until somebody has looked at it: who could read it on a wrist or on a
// lost watch, and whether it is the person's own. The schemas themselves are walked, not an example,
// so a field nobody wrote an example for is found too. Never: kilos, drinks, money, messages,
// memories, sleep, heart rate, a dry answer given on another day, or another member's anything but
// the table's and the room's.

import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { BODIES, KINDS } from '../messages';

const WORKOUT = [
  'workout.kind',
  'workout.title',
  'workout.minutes',
  'workout.kit[]',
  'workout.parts[].part',
  'workout.parts[].rounds',
  'workout.parts[].moves[].name',
  'workout.parts[].moves[].reps',
  'workout.parts[].moves[].seconds',
  'workout.parts[].moves[].rest',
  'workout.parts[].moves[].note',
];
const PROGRAMME = ['programme.id', 'programme.session', 'programme.weeks'];
const PLAYER = [
  'itemId',
  'type',
  ...WORKOUT,
  'startedAt',
  'touchedAt',
  'index',
  'clock',
  'pausedAt',
  'pausedMs',
  'finishedAt',
  'skipped[]',
  ...PROGRAMME,
].map((field) => `player.${field}`);

/** What is asked of another member, and nothing more. */
const OF_OTHERS = {
  note: ['table[].place', 'table[].initial', 'table[].score', 'table[].you', 'table[].crown'],
  room: ['people[].initial', 'people[].state', 'people[].step', 'people[].steps'],
};

const MAY_CROSS: Readonly<Record<string, readonly string[]>> = {
  note: [
    'day',
    'look',
    'group.id',
    'group.name',
    'week.score',
    'week.outOf',
    'sessions.done',
    'sessions.target',
    'trainedToday',
    'askDry',
    'voice',
    ...OF_OTHERS.note,
    'workouts[].id',
    'workouts[].as',
    'handled[]',
  ],
  clear: [],
  workout: ['itemId', 'type', 'writer', ...PROGRAMME, ...WORKOUT],
  state: ['run', 'turn', 'rev', 'writer', ...PLAYER],
  room: ['run', 'live', ...OF_OTHERS.room],
  held: ['workouts[]'],
  act: ['run', 'action', 'step'],
  pint: ['group'],
  dry: ['day', 'answer'],
  finished: ['run', 'turn', 'saved', ...PLAYER],
  answer: ['result'],
};

const NEVER = [
  /kilo|weight|lift/i,
  /drink|pint|money|spent|streak|missed/i,
  /message|words|memor|chat/i,
  /sleep|heart|pulse|bpm|calori|energy|distance|photo/i,
  /displayName|memberId|email|token|address/i,
];

/** A leaf holds no field of its own: anything that might is not a leaf, and is refused below. */
const LEAVES = [z.ZodString, z.ZodNumber, z.ZodBoolean, z.ZodEnum, z.ZodLiteral];

function fieldsOf(schema: z.ZodTypeAny, at = ''): readonly string[] {
  if (schema instanceof z.ZodEffects) return fieldsOf(schema.innerType(), at);
  if (schema instanceof z.ZodNullable) return fieldsOf(schema.unwrap(), at);
  if (schema instanceof z.ZodArray) return fieldsOf(schema.element, `${at}[]`);
  if (schema instanceof z.ZodObject) {
    const shape = schema.shape as Record<string, z.ZodTypeAny>;
    return Object.entries(shape).flatMap(([key, value]) =>
      fieldsOf(value, at === '' ? key : `${at}.${key}`),
    );
  }
  if (LEAVES.some((leaf) => schema instanceof leaf)) return [at];
  throw new Error(`${at}: a field of a kind this test cannot see into`);
}

describe('the fields that may cross', () => {
  it('are every kind’s', () => {
    expect(Object.keys(MAY_CROSS)).toEqual([...KINDS]);
  });

  it.each(KINDS)('%s: these, and only these', (kind) => {
    expect([...fieldsOf(BODIES[kind])].sort()).toEqual([...MAY_CROSS[kind]].sort());
  });

  it('hold none of what never crosses', () => {
    const all = KINDS.flatMap((kind) => fieldsOf(BODIES[kind]));
    for (const never of NEVER) expect(all.filter((field) => never.test(field))).toEqual([]);
  });

  // The question's day crosses to the watch, and the answer just tapped comes back: no other.
  it('hold a dry answer only in the one the watch sends', () => {
    const answers = KINDS.filter((kind) => fieldsOf(BODIES[kind]).includes('answer'));
    expect(answers).toEqual(['dry']);
    expect(fieldsOf(BODIES.note).filter((field) => /dry/i.test(field))).toEqual(['askDry']);
  });

  it('are found however a schema wraps them, and a schema nobody can see into is refused', () => {
    const wrapped = z.object({ a: z.array(z.object({ kilos: z.number() })).nullable() });
    expect(fieldsOf(wrapped.refine(() => true))).toEqual(['a[].kilos']);
    expect(() => fieldsOf(z.object({ a: z.unknown() }))).toThrow('cannot see into');
    expect(() => fieldsOf(z.object({ a: z.record(z.number()) }))).toThrow('cannot see into');
  });
});
