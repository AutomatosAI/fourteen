// "Training now" for the tests: the switch turned on by a person who agreed to the wording that names
// it, a start, and who a reader's Today shows.

import { expect } from 'vitest';

import { putSharing } from './actions.js';
import type { Harness } from './harness.js';
import { agreedToMore, type Someone } from './people.js';
import { call, inGroup } from './several.js';
import { getJson } from './season.js';

export const TELLS = Object.freeze({ checkIns: true, dryDays: true, tellOnCheckIn: true, tellOnStart: true });

/** The person agrees to "2027-05" and turns "Tell the group when I start a workout" on, in `group` when named. */
export async function tellsOnStart(h: Harness, who: Someone, group?: Readonly<{ id: string }>): Promise<void> {
  await agreedToMore(h, who);
  const answer = group === undefined ? await putSharing(h, who, TELLS) : await call(h, who, 'PUT', inGroup('/v1/me/sharing', group), TELLS);
  expect(answer.statusCode).toBe(200);
}

/** The person starts the player: 204, with its pushes sent. */
export async function starts(h: Harness, who: Someone): Promise<void> {
  const answer = await h.request({ method: 'POST', url: '/v1/training-now', headers: who.headers });
  expect([answer.statusCode, answer.payload]).toEqual([204, '']);
  await h.idle();
}

/** The names a reader's Today shows as training now. */
export async function trainingSeenBy(h: Harness, who: Someone, group?: Readonly<{ id: string }>): Promise<string[]> {
  const url = group === undefined ? '/v1/today' : inGroup('/v1/today', group);
  const { trainingNow } = await getJson<{ trainingNow: { displayName: string }[] }>(h, who, url);
  return trainingNow.map((member) => member.displayName);
}
