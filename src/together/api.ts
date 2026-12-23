// Training together's calls (docs/api.md, "Train together"), through the one client, each answer
// parsed by zod (schemas.ts). Only which workout, and how far the person is by its number, ever leave
// the phone: never the workout itself, a kilo or a move skipped. The live stream is opened by whoever
// draws the room (routes.ts `live`).

import type { ApiClient } from '../api/client';
import { isApiError } from '../api/errors';
import { togetherRoutes } from './routes';
import {
  RoomAnswerSchema,
  RoomNowSchema,
  type Progress,
  type Room,
  type WorkoutSource,
} from './schemas';

/** Opens a room in the group the client is aimed at, with the person in it. */
export async function openRoom(client: ApiClient, workout: WorkoutSource): Promise<Room> {
  const answer = await client.request(togetherRoutes.open, {
    body: { workout },
    schema: RoomAnswerSchema,
  });
  return answer.together;
}

/** The group's room now, as the cache keeps it (query-keys.ts `together`). */
export function readRoom(client: ApiClient): Promise<Readonly<{ together: Room | null }>> {
  return client.request(togetherRoutes.current, { schema: RoomNowSchema });
}

export async function joinRoom(client: ApiClient, id: string): Promise<Room> {
  const answer = await client.request(togetherRoutes.join, {
    params: { id },
    schema: RoomAnswerSchema,
  });
  return answer.together;
}

export function startRoom(client: ApiClient, id: string): Promise<void> {
  return client.request(togetherRoutes.start, { params: { id } });
}

export function sendProgress(client: ApiClient, id: string, progress: Progress): Promise<void> {
  const { state, step } = progress;
  return client.request(togetherRoutes.progress, { params: { id }, body: { state, step } });
}

/** Out of the room. One that is not there is over (docs/api.md), so the person is out of it. */
export async function leaveRoom(client: ApiClient, id: string): Promise<void> {
  try {
    await client.request(togetherRoutes.leave, { params: { id } });
  } catch (error) {
    if (!isApiError(error) || error.code !== 'not_found') throw error;
  }
}
