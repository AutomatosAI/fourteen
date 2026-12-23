// The cases that depend on a day on the device's own clock: when a workout left alone is put away
// (isStale), and which day a moment is on. Each names its time zone, and the answer is worked out in it.

import { localDateOf } from '../../lib/local-day';
import { AWAY_MOST_MS, isStale } from '../../workouts/player';
import { after, begin, HOUR, MIN, S, stateOf, type Played } from './play';

type Local = readonly [month: number, day: number, hour: number, minute?: number];

const ZONES = ['Europe/Lisbon', 'Pacific/Auckland', 'America/St_Johns'] as const;
const LISBON = ZONES[0];

/** Runs `work` as if the device were in `zone`, and puts the zone back whatever happens. */
function inZone<Out>(zone: string, work: () => Out): Out {
  const before = process.env.TZ;
  process.env.TZ = zone;
  try {
    return work();
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
}

const local = ([month, day, hour, minute = 0]: Local) =>
  new Date(2027, month - 1, day, hour, minute).getTime();

const running = (now: number) => begin('mixed', now);
const paused = (now: number) => after(running(now), { type: 'pause', now: now + 10 * MIN });
const finished = (now: number) => after(running(now), { type: 'finish', now: now + 30 * MIN });
const inARest = (now: number) => after(running(now), { type: 'done', now: now + MIN, step: 0 });

type Kept = readonly [name: string, played: () => Played, now: () => number];

const KEPT: readonly Kept[] = [
  [
    'running, three hours on',
    () => running(local([5, 17, 7])),
    () => local([5, 17, 7]) + AWAY_MOST_MS,
  ],
  [
    'running, a moment past three hours',
    () => running(local([5, 17, 7])),
    () => local([5, 17, 7]) + AWAY_MOST_MS + 1,
  ],
  [
    'in a rest, three hours after it began',
    () => inARest(local([5, 17, 7])),
    () => local([5, 17, 7]) + MIN + AWAY_MOST_MS,
  ],
  [
    'timed, carried on by its clock long after the last touch',
    () => {
      const from = begin('longestTimed', local([5, 17, 7]));
      return after(from, { type: 'tick', now: local([5, 17, 7]) + 5 * HOUR });
    },
    () => local([5, 17, 7]) + 5 * HOUR + S,
  ],
  ['running past midnight', () => running(local([5, 17, 23, 50])), () => local([5, 18, 0, 20])],
  ['paused, late the same day', () => paused(local([5, 17, 7])), () => local([5, 17, 23, 59])],
  ['paused, the next day', () => paused(local([5, 17, 7])), () => local([5, 18, 0, 1])],
  ['paused just after midnight', () => paused(local([5, 17, 23, 55])), () => local([5, 18, 9])],
  ['finished, late the next day', () => finished(local([5, 17, 7])), () => local([5, 18, 23, 59])],
  ['finished, two days on', () => finished(local([5, 17, 7])), () => local([5, 19, 0, 1])],
  ['finished, over the end of a month', () => finished(local([5, 31, 7])), () => local([6, 1, 12])],
  [
    'finished, over the end of a year',
    () => finished(local([12, 31, 7])),
    () => local([13, 2, 12]),
  ],
];

/** The clocks go forward on 28 March 2027 in Lisbon and back on 31 October: a short day and a long one. */
const ROUND_A_CLOCK_CHANGE: readonly Kept[] = [
  ['paused on the short day', () => paused(local([3, 28, 0, 30])), () => local([3, 28, 23, 59])],
  ['paused on the long day', () => paused(local([10, 31, 0, 30])), () => local([10, 31, 23, 59])],
  [
    'finished before the short day',
    () => finished(local([3, 27, 7])),
    () => local([3, 28, 23, 59]),
  ],
  ['finished before the long day', () => finished(local([10, 30, 7])), () => local([11, 1, 0, 1])],
];

export function staleCases() {
  const told = [
    ...ZONES.flatMap((zone) => KEPT.map((kept) => ({ zone, kept }))),
    ...ROUND_A_CLOCK_CHANGE.map((kept) => ({ zone: LISBON, kept })),
  ];
  return told.map(({ zone, kept: [name, played, moment] }) =>
    inZone(zone, () => {
      const from = played();
      const now = moment();
      return { name, zone, state: stateOf(from), now, stale: isStale(from.player, now) };
    }),
  );
}

/** The day a moment is on, by the device's own clock: when a note is an old day's. */
export function dayCases() {
  const moments = [
    Date.UTC(2027, 5, 1, 0, 0),
    Date.UTC(2027, 5, 1, 10, 59),
    Date.UTC(2027, 5, 1, 11, 0),
    Date.UTC(2027, 5, 1, 23, 59, 59, 999),
    Date.UTC(2027, 2, 28, 0, 59),
    Date.UTC(2027, 5, 30, 23, 0),
    Date.UTC(2028, 1, 29, 12, 0),
    Date.UTC(2027, 11, 31, 23, 59),
    0,
  ];
  return ZONES.flatMap((zone) =>
    inZone(zone, () => moments.map((at) => ({ zone, at, day: localDateOf(new Date(at)) }))),
  );
}
