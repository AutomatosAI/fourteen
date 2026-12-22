// A fake of the phone's health store, answering as HealthPort (types.ts), as both real ones do: the
// workouts and weights it holds, filtered to the range asked, oldest first. It records each range
// asked for and each prompt.

import type {
  DayFigure,
  HealthAvailability,
  HealthKind,
  HealthPort,
  HealthScope,
  HealthSource,
  MoreKind,
  SleepSpan,
  WeightReading,
  Workout,
} from '../types';
import { localDateOf } from '../../lib/local-day';

/** What the fake store holds for US-210's kinds. */
export type HeldMore = Readonly<{
  steps?: readonly DayFigure[];
  /** A workout's distance in metres, by its id. */
  distances?: Readonly<Record<string, number>>;
  sleep?: readonly SleepSpan[];
  restingHeart?: readonly DayFigure[];
}>;

export type FakePort = HealthPort & {
  readonly prompts: HealthScope[];
  /** Each kind asked for on its own, in order. */
  readonly kindPrompts: MoreKind[];
  readonly ranges: Readonly<{ from: Date; to: Date }>[];
  /** The kinds the store allows; every kind unless a test says otherwise. */
  readonly allowed: Set<HealthKind>;
};

const within = (at: Date, from: Date, to: Date) =>
  at.getTime() >= from.getTime() && at.getTime() <= to.getTime();

export function fakePort(
  held: Readonly<{ workouts?: readonly Workout[]; weights?: readonly WeightReading[] }> &
    HeldMore = {},
  found: HealthAvailability = 'available',
  source: HealthSource = 'apple',
): FakePort {
  const prompts: HealthScope[] = [];
  const kindPrompts: MoreKind[] = [];
  const ranges: Readonly<{ from: Date; to: Date }>[] = [];
  const allowed = new Set<HealthKind>([
    'workouts',
    'weight',
    'steps',
    'distance',
    'sleep',
    'restingHeart',
  ]);
  return {
    source,
    prompts,
    kindPrompts,
    ranges,
    allowed,
    availability: async () => found,
    requestRead: async (scope) => {
      prompts.push(scope);
      if (found !== 'available') return 'failed';
      return allowed.has('workouts') ? 'granted' : 'refused';
    },
    canRead: async (kind) => allowed.has(kind),
    workouts: async (from, to) => {
      ranges.push({ from, to });
      return (held.workouts ?? []).filter((workout) => within(workout.startedAt, from, to));
    },
    weights: async (from, to) =>
      (held.weights ?? []).filter((reading) => within(reading.at, from, to)),
    openSettings: () => undefined,
    requestKind: async (kind) => {
      kindPrompts.push(kind);
      if (found !== 'available') return 'failed';
      return allowed.has(kind) ? 'granted' : 'refused';
    },
    stepsByDay: async (days) => (held.steps ?? []).filter((each) => days.includes(each.day)),
    sessionDistance: async (workout) => held.distances?.[workout.id] ?? null,
    sleepSpans: async (from, to) => (held.sleep ?? []).filter((span) => within(span.to, from, to)),
    restingHeart: async (from, to) =>
      (held.restingHeart ?? []).filter(
        (each) => each.day >= localDateOf(from) && each.day <= localDateOf(to),
      ),
  };
}

/** A workout on the phone's local clock: day of January 2027, hour, minute, minutes long. */
export function workout(
  id: string,
  at: Readonly<{ day: number; hour: number; minute?: number }>,
  minutes: number,
  type: Workout['type'] = 'strength',
): Workout {
  const startedAt = new Date(2027, 0, at.day, at.hour, at.minute ?? 0);
  return { id, startedAt, endedAt: new Date(startedAt.getTime() + minutes * 60_000), type };
}
