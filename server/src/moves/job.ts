// The pictures' job, last of the minute's jobs (jobs.ts): one exercise a run, so wger is asked three
// things a minute at most and the other jobs never wait long. Each exercise of the list is asked for
// once a week, whether the last try worked or not. Two servers never ask at once (moves/store.ts,
// `claim`), and with an empty list nothing is asked at all.
//
// A fetch that fails leaves the copy kept and is logged by its kind: the steps are kept from the
// answer before the picture is read, so a picture that fails leaves the old picture and new steps. One wger turned away (401, 403,
// 429 or a 5xx) also holds every other for a day. A fetch that works and finds nothing Fourteen may use
// (not the picture the list names, one made by a model, another licence, steps the book's rules
// refuse) takes the copy away, so a picture wger withdraws or changes is not shown on.

import type { AppDeps } from '../deps.js';
import { exercisesOf, reviewedPictureOf } from './list.js';
import { WgerError } from './transport.js';

const DAY_MS = 86_400_000;
/** Each exercise is asked for again after this. A little under a week, so it stays on its day. */
export const ASK_EVERY_MS = 7 * DAY_MS - 3_600_000;
/** A claim holds this long: over the three calls' own time limits, under the minute between runs. */
export const CLAIM_MS = 50_000;
/** How long nothing is asked for once wger has turned a call away. */
export const TURNED_AWAY_MS = DAY_MS;

/** wger said no (401, 403, 429 or a 5xx): ask nothing more for a while. The library's job reads it too. */
export const turnedAway = (error: WgerError): boolean =>
  error.kind === 'refused' && error.status !== null && (error.status === 401 || error.status === 403 || error.status === 429 || error.status >= 500);

type Deps = Pick<AppDeps, 'moves' | 'log'>;

async function fetchOne(deps: Deps, exercise: number, at: Date): Promise<void> {
  const { store, wger, list } = deps.moves;
  const reviewed = reviewedPictureOf(list, exercise);
  if (reviewed === null) return;
  const found = await wger.exercise(exercise, reviewed);
  await store.keepSteps({ exercise, source: found.source, at, what: found.steps });
  const picture = await found.picture();
  await store.keepPicture({ exercise, source: found.source, at, what: picture });
  deps.log.info('move.fetched', { count: exercise, kind: picture === null ? 'no_picture' : 'picture' });
}

export async function refreshMoves(deps: Deps, now: Date): Promise<void> {
  const { store, list } = deps.moves;
  const exercises = exercisesOf(list);
  await store.prune(exercises);
  if (exercises.length === 0) return;
  const exercise = await store.claim({
    exercises,
    now,
    askedBefore: new Date(now.getTime() - ASK_EVERY_MS),
    holdUntil: new Date(now.getTime() + CLAIM_MS),
  });
  if (exercise === null) return;
  try {
    await fetchOne(deps, exercise, now);
  } catch (error) {
    if (!(error instanceof WgerError)) throw error;
    if (turnedAway(error)) await store.holdUntil(exercise, new Date(now.getTime() + TURNED_AWAY_MS));
    deps.log.warn('move.fetch_failed', { count: exercise, kind: error.kind, ...(error.status === null ? {} : { status: error.status }) });
  }
}
