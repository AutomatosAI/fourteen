// A group's dinners' calls (docs/api.md, "A group's dinners"), through the one client, each answer
// parsed by zod (schemas.ts). `week` is its Monday. Sharing sends no dinners: the server reads the
// person's own. What a tick sends is that it was made and when.

import type { ApiClient } from '../api/client';
import { isApiError } from '../api/errors';
import { groupDinnerRoutes } from './routes';
import {
  GroupDinnersSchema,
  ListItemAnswerSchema,
  NO_GROUP_DINNERS,
  type AddBody,
  type GroupDinners,
  type ListItem,
  type TickBody,
} from './schemas';

/** Shares the person's own kept week; `replace` takes the place of what the group has. */
export function shareDinners(
  client: ApiClient,
  week: string,
  replace: boolean,
): Promise<GroupDinners> {
  return client.request(groupDinnerRoutes.share, {
    params: { week },
    body: { replace },
    schema: GroupDinnersSchema,
  });
}

/** The group's dinners for the week; `none` when it has none, or none for this person. */
export async function readGroupDinners(client: ApiClient, week: string): Promise<GroupDinners> {
  try {
    return await client.request(groupDinnerRoutes.read, {
      params: { week },
      schema: GroupDinnersSchema,
    });
  } catch (error) {
    if (isApiError(error) && error.code === 'not_found') return NO_GROUP_DINNERS;
    throw error;
  }
}

export function stopSharingDinners(client: ApiClient, week: string): Promise<void> {
  return client.request(groupDinnerRoutes.stop, { params: { week } });
}

export function addToList(client: ApiClient, week: string, added: AddBody): Promise<ListItem> {
  const { aisle, item, amount } = added;
  return client.request(groupDinnerRoutes.add, {
    params: { week },
    body: { aisle, item, amount },
    schema: ListItemAnswerSchema,
  });
}

export function tickOnList(
  client: ApiClient,
  week: string,
  itemId: string,
  tick: TickBody,
): Promise<ListItem> {
  const { ticked, at } = tick;
  return client.request(groupDinnerRoutes.tick, {
    params: { week, itemId },
    body: { ticked, at },
    schema: ListItemAnswerSchema,
  });
}

export function takeOffList(client: ApiClient, week: string, itemId: string): Promise<void> {
  return client.request(groupDinnerRoutes.takeOff, { params: { week, itemId } });
}
