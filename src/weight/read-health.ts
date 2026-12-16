// The season's weights read from Health into the one weight entry (weight.ts withReadings): from
// local midnight two weeks before the season's first day (built from the date's parts on the phone's
// clock) to now. Nothing is read when the store does not allow weight, and nothing is written when
// the person left while the read was going (src/session/generation.ts): the entry would land in
// the next person's cleared store. Nothing is logged but a failure's class. Pure over its ports;
// use-weight.ts wires the app's.

import type { HealthPort } from '../health/types';
import { partsOf } from '../lib/calendar';
import { localMidnightOf } from '../lib/local-day';
import { logger } from '../lib/logger';
import type { Live } from '../session/generation';
import { START_LOOKBACK_DAYS, withReadings, type WeightState } from './weight';

export type ReadWeightInput = Readonly<{
  port: Pick<HealthPort, 'weights' | 'canRead'>;
  entry: Readonly<{ get: () => WeightState; set: (next: WeightState) => void }>;
  seasonStartsOn: string;
  nowMs: number;
  live: Live;
}>;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

/** The season's first moment on the phone's clock. */
export function seasonStartOf(seasonStartsOn: string): Date {
  return new Date(localMidnightOf(seasonStartsOn));
}

export async function readWeightFromHealth(input: ReadWeightInput): Promise<void> {
  const seasonStart = seasonStartOf(input.seasonStartsOn);
  const { year, month, day } = partsOf(input.seasonStartsOn);
  const from = new Date(year, month - 1, day - START_LOOKBACK_DAYS);
  try {
    if (!(await input.port.canRead('weight')) || !input.live()) return;
    const readings = await input.port.weights(from, new Date(input.nowMs));
    if (!input.live()) return;
    const kept = input.entry.get();
    const next = withReadings(kept, readings, { startsOn: input.seasonStartsOn, at: seasonStart });
    if (next !== kept) input.entry.set(next);
  } catch (error) {
    logger.warn('[weight] could not read from Health', classOf(error));
  }
}
