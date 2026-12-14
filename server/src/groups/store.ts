// Groups, their members and their season (server/migrations). Every row read is checked with zod;
// every statement is parameterised. Dates come back as text (`::text`), never as a JavaScript Date
// made in the server's own time zone.
//
// Starting a group is one transaction: the group, its owner (the person, role 'owner'), its season
// and its first invite. A person already in a group is refused by members_one_current_group, even
// when they start two groups at once (groups/refusal.ts).

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { banterSchema, type Banter } from '../chat/banter.js';
import { replaceInvite, type OpenInvite } from '../invites/store.js';
import type { InviteCode } from '../invites/codes.js';
import type { Db, Queryable, Row } from '../people/db.js';
import { isPersonId, type PersonId } from '../people/ids.js';
import { leave, type Leaving, type Left } from './leaving.js';
import { MEMBER_ORDER } from './order.js';
import { refusalOf } from './refusal.js';
import type { CreateGroup, PatchGroup } from './schemas.js';
import { setMuted, setSharing } from './switches.js';

export type Role = 'owner' | 'member';

export type Membership = Readonly<{ groupId: string; name: string; role: Role }>;

/** A member's switches on what the group sees, and their mute of the group (docs/api.md). */
export type Sharing = Readonly<{ checkIns: boolean; dryDays: boolean; tellOnCheckIn: boolean }>;

export type Member = Readonly<{
  memberId: string;
  personId: PersonId;
  displayName: string;
  role: Role;
  joinedAt: Date;
  sharing: Sharing;
  muted: boolean;
  /** Their delete all has begun: the room in Automatos never holds them again (chat/room-sync.ts). */
  erasing: boolean;
}>;

export type Season = Readonly<{
  startsOn: string;
  endsOn: string;
  sessionsTarget: number | null;
  dryDaysTarget: number | null;
  forfeit: string | null;
}>;

export type GroupState = Readonly<{
  id: string;
  name: string;
  timeZone: string;
  /** How hard Auto teases the group. */
  banter: Banter;
  season: Season;
  members: readonly Member[];
  invite: OpenInvite | null;
}>;

export interface GroupStore {
  /** The person's current group and role, or null when they are in none. */
  membershipOf(personId: PersonId): Promise<Membership | null>;
  /** The group as it stands at `at` (its open invite is one that has not expired by then). */
  stateOf(groupId: string, at: Date): Promise<GroupState>;
  /** Starts a group with the person as its owner, and its first invite; the group's id. */
  create(ownerId: PersonId, group: CreateGroup, at: Date): Promise<string>;
  /** Changes what the patch names: absent is unchanged, a null target goes back to proposed. */
  update(groupId: string, patch: PatchGroup): Promise<void>;
  /** Ends a membership (groups/leaving.ts). */
  leave(leaving: Leaving): Promise<Left>;
  setSharing(memberId: string, sharing: Sharing): Promise<void>;
  setMuted(memberId: string, muted: boolean): Promise<void>;
}

const role = z.enum(['owner', 'member']);
const MembershipRow = z.object({ group_id: z.string(), name: z.string(), role });
const GroupRow = z.object({
  id: z.string(),
  name: z.string(),
  time_zone: z.string(),
  banter: banterSchema,
  starts_on: z.string(),
  ends_on: z.string(),
  sessions_target: z.number().int().nullable(),
  dry_days_target: z.number().int().nullable(),
  forfeit: z.string().nullable(),
});
const MemberRow = z.object({
  id: z.string(),
  person_id: z.string().refine(isPersonId),
  display_name: z.string(),
  role,
  joined_at: z.date(),
  shares_check_ins: z.boolean(),
  shares_dry_days: z.boolean(),
  tell_on_check_in: z.boolean(),
  muted: z.boolean(),
  erasing: z.boolean(),
});
const InviteRow = z.object({ code: z.string(), expires_at: z.date() });

/** A member as memberOf reads it; takes `m` as the members table's alias and `p` as people's. */
export const MEMBER_COLUMNS =
  'm.id, m.person_id, p.display_name, m.role, m.joined_at, m.shares_check_ins, m.shares_dry_days, m.tell_on_check_in, m.muted, ' +
  '(p.erasing_at IS NOT NULL) AS erasing';

export class GroupNotFound extends Error {
  constructor() {
    super('The group could not be read.');
    this.name = 'GroupNotFound';
  }
}

async function membershipOf(db: Db, personId: PersonId): Promise<Membership | null> {
  const result = await db.query(
    `SELECT m.group_id, g.name, m.role FROM members m JOIN groups g ON g.id = m.group_id
      WHERE m.person_id = $1 AND m.left_at IS NULL`,
    [personId],
  );
  const [row] = result.rows;
  if (row === undefined) return null;
  const parsed = MembershipRow.parse(row);
  return { groupId: parsed.group_id, name: parsed.name, role: parsed.role };
}

function memberOf(row: Row): Member {
  const parsed = MemberRow.parse(row);
  return {
    memberId: parsed.id,
    personId: parsed.person_id,
    displayName: parsed.display_name,
    role: parsed.role,
    joinedAt: parsed.joined_at,
    sharing: { checkIns: parsed.shares_check_ins, dryDays: parsed.shares_dry_days, tellOnCheckIn: parsed.tell_on_check_in },
    muted: parsed.muted,
    erasing: parsed.erasing,
  };
}

function seasonOf(row: z.infer<typeof GroupRow>): Season {
  return {
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    sessionsTarget: row.sessions_target,
    dryDaysTarget: row.dry_days_target,
    forfeit: row.forfeit,
  };
}

async function openInviteOf(db: Db, groupId: string, at: Date): Promise<OpenInvite | null> {
  const result = await db.query(
    'SELECT code, expires_at FROM invites WHERE group_id = $1 AND cancelled_at IS NULL AND expires_at > $2',
    [groupId, at],
  );
  const [row] = result.rows;
  if (row === undefined) return null;
  const parsed = InviteRow.parse(row);
  return { code: parsed.code as InviteCode, expiresAt: parsed.expires_at };
}

async function stateOf(db: Db, groupId: string, at: Date): Promise<GroupState> {
  const groups = await db.query(
    `SELECT g.id, g.name, g.time_zone, g.banter, s.starts_on::text AS starts_on, s.ends_on::text AS ends_on,
            s.sessions_target, s.dry_days_target, s.forfeit
       FROM groups g JOIN seasons s ON s.group_id = g.id
      WHERE g.id = $1`,
    [groupId],
  );
  const [row] = groups.rows;
  if (row === undefined) throw new GroupNotFound();
  const group = GroupRow.parse(row);
  const members = await db.query(
    `SELECT ${MEMBER_COLUMNS}
       FROM members m JOIN people p ON p.id = m.person_id
      WHERE m.group_id = $1 AND m.left_at IS NULL
      ORDER BY ${MEMBER_ORDER}`,
    [groupId],
  );
  return {
    id: group.id,
    name: group.name,
    timeZone: group.time_zone,
    banter: group.banter,
    season: seasonOf(group),
    members: members.rows.map(memberOf),
    invite: await openInviteOf(db, groupId, at),
  };
}

async function createIn(tx: Queryable, ownerId: PersonId, group: CreateGroup, at: Date): Promise<string> {
  const groupId = randomUUID();
  await tx.query('INSERT INTO groups (id, name, time_zone, created_at) VALUES ($1, $2, $3, $4)', [
    groupId,
    group.name,
    group.timeZone,
    at,
  ]);
  await tx.query(
    `INSERT INTO members (id, group_id, person_id, role, joined_at) VALUES ($1, $2, $3, 'owner', $4)`,
    [randomUUID(), groupId, ownerId, at],
  );
  await tx.query(
    `INSERT INTO seasons (id, group_id, starts_on, ends_on, sessions_target, dry_days_target, forfeit)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      randomUUID(),
      groupId,
      group.season.startsOn,
      group.season.endsOn,
      group.targets.sessions,
      group.targets.dryDays,
      group.forfeit,
    ],
  );
  await replaceInvite(tx, groupId, at);
  return groupId;
}

/** A patch's field as two parameters: whether it was sent, and its value (null included). */
function sent<T>(value: T | undefined): readonly [boolean, T | null] {
  return value === undefined ? [false, null] : [true, value];
}

async function update(db: Db, groupId: string, patch: PatchGroup): Promise<void> {
  await db.transaction(async (tx) => {
    if (patch.name !== undefined) {
      await tx.query('UPDATE groups SET name = $2 WHERE id = $1', [groupId, patch.name]);
    }
    if (patch.banter !== undefined) {
      await tx.query('UPDATE groups SET banter = $2 WHERE id = $1', [groupId, patch.banter]);
    }
    await tx.query(
      `UPDATE seasons
          SET sessions_target = CASE WHEN $2::boolean THEN $3::integer ELSE sessions_target END,
              dry_days_target = CASE WHEN $4::boolean THEN $5::integer ELSE dry_days_target END,
              forfeit = CASE WHEN $6::boolean THEN $7::text ELSE forfeit END
        WHERE group_id = $1`,
      [groupId, ...sent(patch.targets?.sessions), ...sent(patch.targets?.dryDays), ...sent(patch.forfeit)],
    );
  });
}

export function createGroupStore(db: Db): GroupStore {
  return Object.freeze({
    membershipOf: (personId: PersonId) => membershipOf(db, personId),
    stateOf: (groupId: string, at: Date) => stateOf(db, groupId, at),
    create: async (ownerId: PersonId, group: CreateGroup, at: Date): Promise<string> => {
      try {
        return await db.transaction((tx) => createIn(tx, ownerId, group, at));
      } catch (error) {
        throw refusalOf(error);
      }
    },
    update: (groupId: string, patch: PatchGroup) => update(db, groupId, patch),
    leave: (leaving: Leaving) => leave(db, leaving),
    setSharing: (memberId: string, sharing: Sharing) => setSharing(db, memberId, sharing),
    setMuted: (memberId: string, muted: boolean) => setMuted(db, memberId, muted),
  });
}
