// The group and invite calls (docs/api.md, Groups and Invites), each through the one client with
// its answer parsed by zod. Plain functions over an ApiClient, so the tests run them over a fake
// transport; the screens call them through TanStack Query (use-group.ts).

import type { ApiClient } from '../api/client';
import { groupRoutes } from './routes';
import {
  type Banter,
  GroupAnswerSchema,
  InvitePreviewSchema,
  InviteSchema,
  type Group,
  type Invite,
  type InvitePreview,
} from './schemas';
import type { SeasonDates } from './season';

export type NewGroup = Readonly<{
  name: string;
  timeZone: string;
  season: SeasonDates;
  forfeit: string | null;
}>;

/** Starts a group; both targets are left to the server to propose (null). */
export async function startGroup(client: ApiClient, group: NewGroup): Promise<Group> {
  const body = { ...group, targets: { sessions: null, dryDays: null } };
  const answer = await client.request(groupRoutes.create, { body, schema: GroupAnswerSchema });
  return answer.group;
}

export async function currentGroup(client: ApiClient): Promise<Group> {
  const answer = await client.request(groupRoutes.current, { schema: GroupAnswerSchema });
  return answer.group;
}

/** A number is the owner's own and stays; null goes back to the proposed one. */
export type GroupChange = Readonly<{
  /** The season the targets and forfeit change: the current one when left out. */
  seasonId?: string;
  targets?: Readonly<{ sessions?: number | null; dryDays?: number | null }>;
  forfeit?: string | null;
  banter?: Banter;
}>;

export async function changeGroup(client: ApiClient, change: GroupChange): Promise<Group> {
  const answer = await client.request(groupRoutes.change, {
    body: change,
    schema: GroupAnswerSchema,
  });
  return answer.group;
}

/** Adds a season (the warm-up, or the next one): targets proposed, no forfeit (PRD-002 D3). */
export async function addSeason(client: ApiClient, dates: SeasonDates): Promise<Group> {
  const body = {
    startsOn: dates.startsOn,
    endsOn: dates.endsOn,
    targets: { sessions: null, dryDays: null },
    forfeit: null,
  };
  const answer = await client.request(groupRoutes.addSeason, { body, schema: GroupAnswerSchema });
  return answer.group;
}

/** Moves a season that has not started to new dates. */
export async function moveSeason(
  client: ApiClient,
  seasonId: string,
  dates: SeasonDates,
): Promise<Group> {
  const answer = await client.request(groupRoutes.moveSeason, {
    params: { id: seasonId },
    body: { startsOn: dates.startsOn, endsOn: dates.endsOn },
    schema: GroupAnswerSchema,
  });
  return answer.group;
}

export function newInvite(client: ApiClient): Promise<Invite> {
  return client.request(groupRoutes.newInvite, { schema: InviteSchema });
}

export function cancelInvite(client: ApiClient): Promise<void> {
  return client.request(groupRoutes.cancelInvite);
}

export function previewInvite(client: ApiClient, code: string): Promise<InvitePreview> {
  return client.request(groupRoutes.preview, { params: { code }, schema: InvitePreviewSchema });
}

export async function joinGroup(client: ApiClient, code: string): Promise<Group> {
  const answer = await client.request(groupRoutes.join, {
    params: { code },
    schema: GroupAnswerSchema,
  });
  return answer.group;
}
