// A fake of the phone's health store, answering as HealthPort (types.ts), as both real ones do: the
// workouts and weights it holds, filtered to the range asked, oldest first. It records each range
// asked for and each prompt.

import type {
  HealthAvailability,
  HealthKind,
  HealthPort,
  HealthScope,
  WeightReading,
  Workout,
} from '../types';

export type FakePort = HealthPort & {
  readonly prompts: HealthScope[];
  readonly ranges: Readonly<{ from: Date; to: Date }>[];
  /** The kinds the store allows; every kind unless a test says otherwise. */
  readonly allowed: Set<HealthKind>;
};

const within = (at: Date, from: Date, to: Date) =>
  at.getTime() >= from.getTime() && at.getTime() <= to.getTime();

export function fakePort(
  held: Readonly<{ workouts?: readonly Workout[]; weights?: readonly WeightReading[] }> = {},
  found: HealthAvailability = 'available',
): FakePort {
  const prompts: HealthScope[] = [];
  const ranges: Readonly<{ from: Date; to: Date }>[] = [];
  const allowed = new Set<HealthKind>(['workouts', 'weight']);
  return {
    source: 'apple',
    prompts,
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
