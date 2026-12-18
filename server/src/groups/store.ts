// Groups, their members and their seasons (server/migrations). Every row read is checked with zod;
// every statement is parameterised. Dates come back as text (`::text`), never as a JavaScript Date
// made in the server's own time zone.
//
// Starting a group is one transaction: the group, its owner (the person, role 'owner'), its first
// season and its first invite. A group's state carries THE current season (groups/current-season.ts)
// and the rest of its seasons in date order. A person may be in up to 5 groups: a sixth is refused by
// members_person_cap, even when they start two groups at once (groups/refusal.ts). Starting a group
// carries the person's targets into it (groups/carried-targets.ts).

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { banterSchema, type Banter } from '../chat/banter.js';
import { replaceInvite, type OpenInvite } from '../invites/store.js';
import type { InviteCode } from '../invites/codes.js';
import type { Db, Queryable, Row } from '../people/db.js';
import { isPersonId, type PersonId } from '../people/ids.js';
import { localDateOf } from '../scoring/calendar.js';
import { groupTodayOf, seasonsOf, type Season } from './current-season.js';

export type { Season } from './current-season.js';
import { leave, type Leaving, type Left } from './leaving.js';
import { MEMBER_ORDER } from './order.js';
import { carryTargetsIn } from './carried-targets.js';
import { refusalOf } from './refusal.js';
import { marksOf, membershipsOf, type Membership, type Role } from './several.js';
import type { CreateGroup, PatchGroup } from './schemas.js';
import { addSeasonIn, moveSeasonIn, patchTargetOf, type NewSeason, type SeasonChange, type SeasonDates } from './season-changes.js';
import type { Sharing } from './sharing.js';
import { setMuted, setSharing, type SharingChange } from './switches.js';
import { fillGapIn, waitingGroups } from './warm-up.js';

export type { Membership, Role } from './several.js';

/** A member's switches on what the group sees (docs/api.md): groups/sharing.ts reads them. */
export type { Sharing } from './sharing.js';

export type Member = Readonly<{
  memberId: string;
  personId: PersonId;
  displayName: string;
  role: Role;
  joinedAt: Date;
  /** Their switches as they set them: only their own GET and PUT /v1/me/sharing read these. What
   * anyone else sees of them is `sharingOf(member)` (groups/sharing.ts), which also reads Step back. */
  switches: Sharing;
  /** They stepped back in this group (docs/api.md, "Step back"). */
  steppedBack: boolean;
  muted: boolean;
  /** Their delete all has begun: the room in Automatos never holds them again (chat/room-sync.ts). */
  erasing: boolean;
}>;

export type GroupState = Readonly<{
  id: string;
  name: string;
  timeZone: string;
  /** How hard Auto teases the group. */
  banter: Banter;
  /** The group's date on its own clock at the time it was read. */
  today: string;
  /** THE current season on `today` (groups/current-season.ts). */
  season: Season;
  /** Every season of the group, in date order. */
  seasons: readonly Season[];
  members: readonly Member[];
  invite: OpenInvite | null;
}>;

export interface GroupStore {
  /** The person's first current group (the one joined first) and role, or null when they are in none. */
  membershipOf(personId: PersonId): Promise<Membership | null>;
  /** Every current group of the person's, the one joined first first (groups/several.ts). */
  membershipsOf(personId: PersonId): Promise<Membership[]>;
  /** Each group's mark for GET /v1/me, by its id: opaque, and changed whenever its timeline is. */
  marksOf(personId: PersonId, groupIds: readonly string[]): Promise<ReadonlyMap<string, string>>;
  /** The group as it stands at `at` (its open invite is one that has not expired by then). */
  stateOf(groupId: string, at: Date): Promise<GroupState>;
  /** Starts a group with the person as its owner, and its first invite; the group's id. */
  create(ownerId: PersonId, group: CreateGroup, at: Date): Promise<string>;
  /** Changes what the patch names: absent is unchanged, a null target goes back to proposed. The
   * targets and the forfeit are the current season's at `at`. */
  update(groupId: string, patch: PatchGroup, at: Date): Promise<void>;
  /** Ends a membership (groups/leaving.ts). */
  leave(leaving: Leaving): Promise<Left>;
  /** The member's switches, and Step back when the change names it (left out: as it was). */
  setSharing(memberId: string, change: SharingChange, at: Date): Promise<void>;
  setMuted(memberId: string, muted: boolean): Promise<void>;
  /** The owner adds a season (groups/season-changes.ts). Throws a SeasonRefusal. */
  addSeason(groupId: string, ownerId: PersonId, season: NewSeason, at: Date): Promise<SeasonChange>;
  /** The owner moves a season that has not started. Throws a SeasonRefusal. */
  moveSeason(groupId: string, ownerId: PersonId, move: Readonly<{ seasonId: string; dates: SeasonDates }>, at: Date): Promise<SeasonChange>;
  /** Groups with a season the owner added, or one after a warm-up, on around `at` (a day either side,
   * in UTC dates) and no `season` line for it yet: the candidates for the season-line job. */
  seasonLineCandidates(at: Date): Promise<string[]>;
  /** The groups that wait for a season with none running (groups/warm-up.ts). */
  waitingGroups(at: Date): Promise<string[]>;
  /** Starts the warm-up of a group that waits; true when one was added. */
  fillGap(groupId: string, at: Date): Promise<boolean>;
}

const role = z.enum(['owner', 'member']);
const GroupRow = z.object({
  id: z.string(),
  name: z.string(),
  time_zone: z.string(),
  banter: banterSchema,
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
  tell_on_start: z.boolean(),
  stepped_back: z.boolean(),
  muted: z.boolean(),
  erasing: z.boolean(),
});
const InviteRow = z.object({ code: z.string(), expires_at: z.date() });

/** A member as memberOf reads it; takes `m` as the members table's alias and `p` as people's. */
export const MEMBER_COLUMNS =
  'm.id, m.person_id, p.display_name, m.role, m.joined_at, m.shares_check_ins, m.shares_dry_days, m.tell_on_check_in, m.tell_on_start, m.muted, ' +
  '(m.stepped_back_at IS NOT NULL) AS stepped_back, ' +
  '(p.erasing_at IS NOT NULL) AS erasing';

export class GroupNotFound extends Error {
  constructor() {
    super('The group could not be read.');
    this.name = 'GroupNotFound';
  }
}

async function membershipOf(db: Db, personId: PersonId): Promise<Membership | null> {
  const [first] = await membershipsOf(db, personId);
  return first ?? null;
}

function memberOf(row: Row): Member {
  const parsed = MemberRow.parse(row);
  return {
    memberId: parsed.id,
    personId: parsed.person_id,
    displayName: parsed.display_name,
    role: parsed.role,
    joinedAt: parsed.joined_at,
    switches: {
      checkIns: parsed.shares_check_ins,
      dryDays: parsed.shares_dry_days,
      tellOnCheckIn: parsed.tell_on_check_in,
      tellOnStart: parsed.tell_on_start,
    },
    steppedBack: parsed.stepped_back,
    muted: parsed.muted,
    erasing: parsed.erasing,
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
  const groups = await db.query('SELECT id, name, time_zone, banter FROM groups WHERE id = $1', [groupId]);
  const [row] = groups.rows;
  if (row === undefined) throw new GroupNotFound();
  const group = GroupRow.parse(row);
  const seasons = await seasonsOf(db, groupId, localDateOf(at, group.time_zone));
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
    today: seasons.today,
    season: seasons.current,
    seasons: seasons.all,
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
  const memberId = randomUUID();
  await tx.query(
    `INSERT INTO members (id, group_id, person_id, role, joined_at) VALUES ($1, $2, $3, 'owner', $4)`,
    [memberId, groupId, ownerId, at],
  );
  await carryTargetsIn(tx, { memberId, personId: ownerId, zone: group.timeZone, at });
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
  await fillGapIn(tx, groupId, at);
  await replaceInvite(tx, groupId, at);
  return groupId;
}

/** A patch's field as two parameters: whether it was sent, and its value (null included). */
function sent<T>(value: T | undefined): readonly [boolean, T | null] {
  return value === undefined ? [false, null] : [true, value];
}

async function update(db: Db, groupId: string, patch: PatchGroup, at: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const today = await groupTodayOf(tx, groupId, at, true);
    if (today === null) throw new GroupNotFound();
    // The current season (season_on), or the one the owner named: checked before anything is written.
    const season = patchTargetOf(await seasonsOf(tx, groupId, today), patch.seasonId);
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
        WHERE id = $1`,
      [season.id, ...sent(patch.targets?.sessions), ...sent(patch.targets?.dryDays), ...sent(patch.forfeit)],
    );
  });
}

const DAY_MS = 86_400_000;
const ISO_DATE = 10;
const utcDateOf = (at: Date, days: number): string => new Date(at.getTime() + days * DAY_MS).toISOString().slice(0, ISO_DATE);
const IdRow = z.object({ group_id: z.string() });

async function seasonLineCandidates(db: Db, at: Date): Promise<string[]> {
  const result = await db.query(
    `SELECT DISTINCT s.group_id FROM seasons s
      WHERE NOT s.warm_up
        AND (s.added_at IS NOT NULL
          OR EXISTS (SELECT 1 FROM seasons w WHERE w.group_id = s.group_id AND w.warm_up AND w.starts_on < s.starts_on))
        AND s.starts_on <= $1::date AND s.ends_on >= $2::date
        AND NOT EXISTS (SELECT 1 FROM chat_events e WHERE e.group_id = s.group_id AND e.type = 'season' AND e.day = s.starts_on)
      ORDER BY s.group_id`,
    [utcDateOf(at, 1), utcDateOf(at, -1)],
  );
  return result.rows.map((row) => IdRow.parse(row).group_id);
}

export function createGroupStore(db: Db): GroupStore {
  return Object.freeze({
    membershipOf: (personId: PersonId) => membershipOf(db, personId),
    membershipsOf: (personId: PersonId) => membershipsOf(db, personId),
    marksOf: (personId: PersonId, groupIds: readonly string[]) => marksOf(db, personId, groupIds),
    stateOf: (groupId: string, at: Date) => stateOf(db, groupId, at),
    create: async (ownerId: PersonId, group: CreateGroup, at: Date): Promise<string> => {
      try {
        return await db.transaction((tx) => createIn(tx, ownerId, group, at));
      } catch (error) {
        throw refusalOf(error);
      }
    },
    update: (groupId: string, patch: PatchGroup, at: Date) => update(db, groupId, patch, at),
    leave: (leaving: Leaving) => leave(db, leaving),
    setSharing: (memberId: string, change: SharingChange, at: Date) => setSharing(db, memberId, change, at),
    setMuted: (memberId: string, muted: boolean) => setMuted(db, memberId, muted),
    addSeason: (groupId: string, ownerId: PersonId, season: NewSeason, at: Date) =>
      db.transaction(async (tx) => {
        const change = await addSeasonIn(tx, groupId, ownerId, season, at);
        await fillGapIn(tx, groupId, at);
        return change;
      }),
    moveSeason: (groupId: string, ownerId: PersonId, move: Readonly<{ seasonId: string; dates: SeasonDates }>, at: Date) =>
      db.transaction(async (tx) => {
        const change = await moveSeasonIn(tx, groupId, ownerId, move, at);
        await fillGapIn(tx, groupId, at);
        return change;
      }),
    seasonLineCandidates: (at: Date) => seasonLineCandidates(db, at),
    waitingGroups: (at: Date) => waitingGroups(db, at),
    fillGap: (groupId: string, at: Date) => db.transaction((tx) => fillGapIn(tx, groupId, at)),
  });
}
