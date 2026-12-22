// The season's-days calls (docs/api.md): Today, the dry answer, a check-in and taking it back, each
// through the one client with its answer parsed by zod. Plain functions over an ApiClient, so the
// tests run them over a fake transport; the screens call them through TanStack Query
// (use-today.ts). No body carries a weight, a place, a route or a heart rate (US-109, 6.12).

import type { ApiClient } from '../api/client';
import type { HealthSource } from '../health/types';
import { todayRoutes } from './routes';
import {
  CheckInAnswerSchema,
  DryDayAnswerSchema,
  TodaySchema,
  type CheckIn,
  type CheckInType,
  type DryAnswer,
  type DryDayAnswer,
  type Today,
} from './schemas';

export function readToday(client: ApiClient): Promise<Today> {
  return client.request(todayRoutes.today, { schema: TodaySchema });
}

export function answerDry(
  client: ApiClient,
  date: string,
  answer: DryAnswer,
): Promise<DryDayAnswer> {
  return client.request(todayRoutes.dryDay, {
    params: { date },
    body: { answer },
    schema: DryDayAnswerSchema,
  });
}

/** A check-in typed by hand: the server works out its day from startedAt. */
export type ManualCheckIn = Readonly<{ startedAt: string; minutes: number; type: CheckInType }>;

/** Where a check-in came from: typed by hand, or a workout read from Health (docs/api.md). */
export type CheckInSource = 'manual' | 'health';

async function sendCheckIn(
  client: ApiClient,
  session: ManualCheckIn,
  from: Readonly<{ source: CheckInSource; origin?: 'health_connect' }>,
): Promise<CheckIn> {
  const body = {
    startedAt: session.startedAt,
    minutes: session.minutes,
    type: session.type,
    ...from,
  };
  const answer = await client.request(todayRoutes.checkIn, { body, schema: CheckInAnswerSchema });
  return answer.checkIn;
}

export function checkInByHand(client: ApiClient, session: ManualCheckIn): Promise<CheckIn> {
  return sendCheckIn(client, session, { source: 'manual' });
}

/**
 * A finished workout found in Health, sent once (src/health/sync.ts). One read from Health Connect
 * names it as its origin: the server gives the coaches nothing that came from there. One from Apple
 * Health is sent as it always was.
 */
export function checkInFromHealth(
  client: ApiClient,
  session: ManualCheckIn,
  store: HealthSource,
): Promise<CheckIn> {
  return sendCheckIn(client, session, {
    source: 'health',
    ...(store === 'health-connect' ? { origin: 'health_connect' as const } : {}),
  });
}

export function takeBackCheckIn(client: ApiClient, date: string): Promise<void> {
  return client.request(todayRoutes.takeBack, { params: { date } });
}
