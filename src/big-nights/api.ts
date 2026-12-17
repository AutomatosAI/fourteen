// A big night's calls (docs/api.md, Big nights), through the one client: the nights told (told.ts
// alone reads them), telling a group (the client is aimed at it, src/group/scoped-client.ts), and
// taking it back. Only change.ts calls those two, so a night kept to yourself never comes near one.

import type { ApiClient } from '../api/client';
import type { BigNightKind } from './kinds';
import { bigNightRoutes } from './routes';
import { ToldNightsSchema, type ToldNight } from './schemas';

export async function readToldNights(client: ApiClient): Promise<readonly ToldNight[]> {
  return (await client.request(bigNightRoutes.told, { schema: ToldNightsSchema })).nights;
}

export function tellBigNight(client: ApiClient, date: string, kind: BigNightKind): Promise<void> {
  return client.request(bigNightRoutes.tell, { params: { date }, body: { kind } });
}

export function takeBackBigNight(client: ApiClient, date: string): Promise<void> {
  return client.request(bigNightRoutes.takeBack, { params: { date } });
}
