// Your targets (C-07): the stepper's rules, the dry switch's title, and the call's body and answer.

import { describe, expect, it } from 'vitest';

import { fakeServer } from '../../onboarding/__tests__/fake-server';
import {
  DEFAULT_TARGETS,
  TargetsSchema,
  canFewer,
  canMore,
  dryTitle,
  fewer,
  more,
  saveTargets,
  startingTargets,
} from '../targets';

describe('the stepper', () => {
  it('starts at the server’s default until the person has their own', () => {
    expect(startingTargets(null)).toEqual({ sessionsAWeek: 3, dry: true });
    expect(startingTargets(undefined)).toBe(DEFAULT_TARGETS);
    expect(startingTargets({ sessionsAWeek: 5, dry: false })).toEqual({
      sessionsAWeek: 5,
      dry: false,
    });
  });

  it('moves one at a time, never under 1 or over 7, leaving the old value as it was', () => {
    const three = { sessionsAWeek: 3, dry: true };
    expect(more(three)).toEqual({ sessionsAWeek: 4, dry: true });
    expect(fewer(three)).toEqual({ sessionsAWeek: 2, dry: true });
    expect(three.sessionsAWeek).toBe(3);
    const one = { sessionsAWeek: 1, dry: false };
    const seven = { sessionsAWeek: 7, dry: false };
    expect([canFewer(one), canMore(one), canFewer(seven), canMore(seven)]).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(fewer(one)).toBe(one);
    expect(more(seven)).toBe(seven);
  });

  it('names the dry switch for a one-month season, else plainly', () => {
    expect(dryTitle({ startsOn: '2027-01-01', endsOn: '2027-01-31' })).toBe('Dry January');
    expect(dryTitle({ startsOn: '2027-01-04', endsOn: '2027-02-14' })).toBe('Dry days');
    expect(dryTitle(null)).toBe('Dry days');
  });
});

describe('PUT /v1/me/targets', () => {
  it('sends the two targets and nothing else, and reads them back', async () => {
    const server = fakeServer({
      'PUT /v1/me/targets': { status: 200, body: { sessionsAWeek: 4, dry: false } },
    });
    const kept = await saveTargets(server.client, { sessionsAWeek: 4, dry: false });
    expect(kept).toEqual({ sessionsAWeek: 4, dry: false });
    expect(server.bodies()).toEqual([{ sessionsAWeek: 4, dry: false }]);
  });

  it('refuses a number of sessions outside 1 to 7, or a missing switch', () => {
    const odd = [
      { sessionsAWeek: 0, dry: true },
      { sessionsAWeek: 8, dry: true },
      { sessionsAWeek: 2.5, dry: true },
      { sessionsAWeek: 3 },
    ];
    for (const body of odd) expect(TargetsSchema.safeParse(body).success).toBe(false);
  });
});
