// The erase test: delete all leaves no trace (docs/api.md, "Delete all my data"). A person with
// something in every table the server has deletes all their data; then every table in the database,
// read from the database itself (a table this test does not know fails it), holds no person id,
// Clerk id or memberId of theirs. A report keeps the words it was made about, with no id of theirs.
// The steps run in order (mark, Automatos, Clerk, the server's rows), a failure at each one leaves
// every later one undone, and the same call (or the server's job) carries on from where it stopped.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { json } from '../automatos/__tests__/support/fake-core.js';
import { WORKOUT } from '../book/__tests__/support/fixtures.js';
import type { ClerkUserId } from '../clerk/index.js';
import { ACTIVITY_CONSENT_VERSION, CURRENT_CONSENT_VERSION } from '../consent/store.js';
import { dinnersFor, PROGRAMME } from '../drafts/__tests__/support/ahead.js';
import { clerkHashOf, ERASED_KEPT_MS } from '../people/erased.js';
import { bearer, errorOf, harness, type Harness } from './support/harness.js';
import { block, deleteAll, groupOf, memberIdOf, postMessage, putSharing, putToken, report, timeline, tokenFor } from './support/actions.js';
import { countIn, leagueMade } from './support/leagues.js';
import { agreedToMore, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { answerDry, checkIn, joinsNow, seasonGroup, setClock, setTargets } from './support/season.js';
import { dinnersWritten, roomLineWritten, roomWritten } from './support/shared.js';
import { postPhotoLine, uploaded } from '../photos/__tests__/support/photo-calls.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

/** Every table the migrations make. A new one fails the erase test until it is added here and checked. */
const KNOWN_TABLES = [
  'activity_shares',
  'activity_weeks',
  'big_nights',
  'blocks',
  'book_items',
  'book_library',
  'book_shares',
  'catalogue_foods',
  'challenges',
  'check_ins',
  'cheers',
  'cheers_pushed',
  'chat_events',
  'coach_threads',
  'coach_turns',
  'consents',
  'dinner_weeks',
  'draft_receipts',
  'dry_days',
  'erased_accounts',
  'goal_shares',
  'group_bans',
  'group_dinner_items',
  'group_dinners',
  'group_goals',
  'group_rooms',
  'groups',
  'invites',
  'league_counts',
  'league_crowns',
  'league_teams',
  'leagues',
  'library_moves',
  'library_pictures',
  'library_reads',
  'member_targets',
  'members',
  'move_fetches',
  'move_pictures',
  'move_steps',
  'people',
  'photo_blobs',
  'photo_uploads',
  'photos',
  'pint_presses',
  'programmes',
  'push_days',
  'push_tickets',
  'push_tokens',
  'pushes',
  'report_pictures',
  'reports',
  'request_marks',
  'room_posts',
  'rooms_owed',
  'round_up_asks',
  'seasons',
  'together_people',
  'together_rooms',
  'training_now',
  'turn_leases',
  'usage_marks',
  'usage_totals',
  'week_plans',
  'weight_shares',
];

const ANA_WORDS = 'MARK-ANA-WORDS see you all at the track';

async function tablesInDatabase(): Promise<string[]> {
  const result = await db.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name",
  );
  return result.rows.map((row) => (row as { table_name: string }).table_name);
}

/** Every row of every table as text, by table. */
async function everyRow(): Promise<Map<string, string[]>> {
  const tables = await tablesInDatabase();
  expect(tables.filter((table) => !KNOWN_TABLES.includes(table))).toEqual([]);
  const rows = new Map<string, string[]>();
  for (const table of tables) {
    const result = await db.query(`SELECT row_to_json(t)::text AS row FROM "${table}" t`);
    rows.set(table, result.rows.map((row) => (row as { row: string }).row));
  }
  return rows;
}

type World = Readonly<{ sam: Someone; bob: Someone; ana: Someone; anaMember: string }>;

/** Sam, Bob and Ana, with Ana in every table: targets, a shared percent, her week's steps shared, a workout started
 * with the group told, her week's marks, her place in the league's team and in the goal's total, a dry answer, check-ins, a pint, a token, a
 * message, a photo line and an unused photo, a coach thread, a workout drafted, kept and shared
 * (Sam saves a copy), cheers both ways, a plan, blocks both ways, a report made and two about her
 * (one of her photo, which keeps its picture), pushes, a round-up and a shared crown; then her week
 * planned (a day of it later than tomorrow, so it waits) and a big night told to the group; then a room
 * she opened, and the week's dinners she shared. */
async function aWeekOfAna(h: Harness): Promise<World> {
  setClock(h, '2027-01-04T06:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const ana = await joinsNow(h, sam, 'Ana');
  const anaMember = await memberIdOf(h, ana);
  const bobMember = await memberIdOf(h, bob);
  for (const [who, name] of [[sam, 'sam'], [bob, 'bob'], [ana, 'ana']] as const) expect((await putToken(h, who, tokenFor(name))).statusCode).toBe(204);
  await setTargets(h, ana, { sessionsAWeek: 3, dry: true });
  expect((await h.request({ method: 'PUT', url: '/v1/me/weight-share', headers: ana.headers, payload: { percent: -1.2, start: true } })).statusCode).toBe(200);
  expect((await h.request({ method: 'POST', url: '/v1/consent', headers: ana.headers, payload: { version: ACTIVITY_CONSENT_VERSION } })).statusCode).toBe(200);
  const steps = { week: '2027-01-04', total: 8100, start: true };
  expect((await h.request({ method: 'PUT', url: '/v1/me/activity-share/steps', headers: ana.headers, payload: steps })).statusCode).toBe(200);
  await agreedToMore(h, ana);
  expect((await putSharing(h, ana, { checkIns: true, dryDays: true, tellOnCheckIn: true, tellOnStart: true })).statusCode).toBe(200);
  await inLeagueAndGoal(h, sam, ana);
  setClock(h, '2027-01-04T20:00:00Z');
  expect((await h.request({ method: 'POST', url: '/v1/training-now', headers: ana.headers })).statusCode).toBe(204);
  await answerDry(h, ana, '2027-01-04');
  for (const who of [sam, ana]) await checkIn(h, who, { startedAt: '2027-01-04T18:00:00Z', minutes: 30, type: 'yoga', source: 'manual' });
  await h.request({ method: 'POST', url: '/v1/pint', headers: ana.headers, payload: { tell: 'group' } });
  await h.request({ method: 'POST', url: '/v1/coaches/trainer/turns', headers: ana.headers, payload: { text: 'Knees?' } });
  await everyDayOfAna(h, sam, ana);
  await keptOfAna(h, ana);
  const anaPost = (await postMessage(h, ana, { text: ANA_WORDS })).json<{ item: { id: string } }>().item;
  const samPost = (await postMessage(h, sam, { text: 'Good effort all.', replyTo: anaPost.id })).json<{ item: { id: string } }>().item;
  expect((await block(h, ana, bobMember)).statusCode).toBe(204);
  expect((await block(h, sam, anaMember)).statusCode).toBe(204);
  expect((await report(h, bob, { itemId: anaPost.id, reason: 'offensive' })).statusCode).toBe(201);
  expect((await report(h, ana, { itemId: samPost.id, reason: 'other', note: 'MARK-ANA-NOTE' })).statusCode).toBe(201);
  const photo = await uploaded(h, ana);
  const photoLine = await postPhotoLine(h, ana, { photoId: photo.id, caption: 'MARK-ANA-CAPTION', alt: 'MARK-ANA-ALT' });
  expect(photoLine.statusCode).toBe(201);
  const photoLineId = photoLine.json<{ item: { id: string } }>().item.id;
  expect((await report(h, bob, { itemId: photoLineId, reason: 'privacy' })).statusCode).toBe(201);
  await uploaded(h, ana);
  setClock(h, '2027-01-05T20:00:00Z');
  for (const who of [sam, bob, ana]) await checkIn(h, who, { startedAt: '2027-01-05T07:00:00Z', minutes: 45, type: 'run', source: 'health' });
  setClock(h, '2027-01-10T19:00:00Z');
  await h.roundUps();
  setClock(h, '2027-01-11T12:00:00Z');
  await h.roundUps();
  await theWeekAheadOfAna(h, ana);
  await sharedOfAna(h, sam, anaMember);
  await h.idle();
  return { sam, bob, ana, anaMember };
}

/** What Ana's coaches drafted and she kept: the week's dinners and a programme. */
async function keptOfAna(h: Harness, ana: Someone): Promise<void> {
  await agreedToMore(h, ana);
  const dinners = { method: 'PUT', url: '/v1/dinners/2027-01-04', payload: { content: dinnersFor('mon', 'tue'), by: null } } as const;
  expect((await h.request({ ...dinners, headers: ana.headers })).statusCode).toBe(200);
  const programme = { method: 'POST', url: '/v1/programmes', payload: { content: PROGRAMME, by: null } } as const;
  expect((await h.request({ ...programme, headers: ana.headers })).statusCode).toBe(201);
}

/** Ana's week ahead: a day still waiting, and a big night told. */
async function theWeekAheadOfAna(h: Harness, ana: Someone): Promise<void> {
  await agreedToMore(h, ana);
  const week = { week: '2027-01-11', days: [{ date: '2027-01-15', part: 'evening', type: 'run' }] };
  expect((await h.request({ method: 'PUT', url: '/v1/week-plan', headers: ana.headers, payload: week })).statusCode).toBe(200);
  expect((await h.request({ method: 'PUT', url: '/v1/big-nights/2027-01-16', headers: ana.headers, payload: { kind: 'wedding' } })).statusCode).toBe(204);
}

/** A room Ana opened and its line, a week of dinners she shared with a thing she added and ticked, and
 * the same on Sam's list for the week after. Written straight in SQL until the routes are built (PRD-009). */
async function sharedOfAna(h: Harness, sam: Someone, anaMember: string): Promise<void> {
  const [groupId, samMember] = [(await groupOf(h, sam)).id, await memberIdOf(h, sam)];
  await roomWritten(db, groupId, anaMember, [anaMember, samMember]);
  await roomLineWritten(db, groupId, [anaMember, samMember]);
  const hers = { item: 'MARK-ANA-ITEM', addedBy: anaMember, tickedBy: anaMember };
  await dinnersWritten(db, groupId, anaMember, '2027-01-11', [hers]);
  await dinnersWritten(db, groupId, samMember, '2027-01-18', [{ item: 'eggs', tickedBy: anaMember }, hers]);
}

/** The group's league, in which Ana counts, and its goal, to which she adds (PRD-004). */
async function inLeagueAndGoal(h: Harness, sam: Someone, ana: Someone): Promise<void> {
  await agreedToMore(h, ana);
  await leagueMade(h, sam);
  await countIn(h, ana);
  const goal = { title: 'Porto trip', currency: '€', target: 40 };
  expect((await h.request({ method: 'PUT', url: '/v1/groups/current/goal', headers: sam.headers, payload: goal })).statusCode).toBe(200);
  const share = { amount: 54, currency: '€', start: true };
  expect((await h.request({ method: 'PUT', url: '/v1/me/goal-share', headers: ana.headers, payload: share })).statusCode).toBe(200);
}

/** Ana's part B: a draft (its conversation never kept here, erased in Automatos by her id), a
 * workout kept and shared and saved by Sam, a cheer each way and a plan for tomorrow. */
async function everyDayOfAna(h: Harness, sam: Someone, ana: Someone): Promise<void> {
  const chat = h.core.world.chatLines;
  h.core.world.chatLines = () => ['d:{"type":"chat-id","chatId":"chat-draft-ana"}', `0:${JSON.stringify(JSON.stringify(WORKOUT))}`];
  const drafted = await h.request({ method: 'POST', url: '/v1/workouts/drafts', headers: ana.headers, payload: { text: 'Legs, please.' } });
  h.core.world.chatLines = chat;
  expect(drafted.statusCode).toBe(200);
  const kept = await h.request({ method: 'POST', url: '/v1/book', headers: ana.headers, payload: { content: WORKOUT, by: 'trainer' } });
  const itemId = kept.json<{ item: { id: string } }>().item.id;
  expect((await h.request({ method: 'PUT', url: `/v1/book/${itemId}/share`, headers: ana.headers })).statusCode).toBe(204);
  expect((await h.request({ method: 'POST', url: `/v1/book/${itemId}/copy`, headers: sam.headers })).statusCode).toBe(201);
  const checkIns = (await timeline(h, sam)).items.filter((item) => item.type === 'check_in');
  for (const line of checkIns) {
    const by = (line.data?.member as { you: boolean }).you ? ana : sam;
    expect((await h.request({ method: 'PUT', url: `/v1/groups/current/chat/events/${line.id}/cheer`, headers: by.headers })).statusCode).toBe(204);
  }
  expect((await h.request({ method: 'PUT', url: '/v1/plans/2027-01-05', headers: ana.headers, payload: { part: 'morning', type: 'run' } })).statusCode).toBe(204);
}

const ofAna = (world: World): string[] => [world.ana.id, world.ana.clerkUserId, world.anaMember];

describe('the erase test: delete all leaves no trace', () => {
  it("knows every table in the database, and Ana is in every one a person's week reaches before she deletes", async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const world = await aWeekOfAna(h);
    const rows = await everyRow();
    const holding = [...rows].filter(([, table]) => table.some((row) => ofAna(world).some((id) => row.includes(id)))).map(([name]) => name);
    const neverHers = [
      'book_library', // the recipes and workouts library: about no person (PRD-007)
      'catalogue_foods', // the foods' values for a recipe's figure: about no person (PRD-005 US-506)
      'challenges',
      'erased_accounts',
      'group_bans',
      'group_goals',
      'groups',
      'invites',
      'move_fetches', // pictures of the moves: about no person (PRD-004 US-414)
      'move_pictures',
      'move_steps',
      'league_crowns',
      'league_teams',
      'leagues',
      'library_moves', // the moves library: about no person (PRD-006)
      'library_pictures',
      'library_reads',
      'photo_blobs',
      'push_days',
      'report_pictures',
      'request_marks',
      'rooms_owed',
      'round_up_asks',
      'seasons',
      'turn_leases',
      'usage_totals',
    ];
    expect(holding.sort()).toEqual(KNOWN_TABLES.filter((table) => !neverHers.includes(table)).sort());
  });

  it("leaves no person id, Clerk id or memberId of hers in any table, and a report's words without her", async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const world = await aWeekOfAna(h);
    const answer = await deleteAll(h, world.ana);
    expect(answer.statusCode).toBe(204);
    await h.idle();
    const rows = await everyRow();
    for (const [table, held] of rows) {
      for (const row of held) for (const id of ofAna(world)) expect(`${table}: ${row}`).not.toContain(id);
      if (table !== 'reports') for (const row of held) expect(`${table}: ${row}`).not.toContain('MARK-ANA');
    }
    const reports = rows.get('reports') ?? [];
    expect(reports.filter((row) => row.includes(ANA_WORDS))).toHaveLength(1);
    expect(reports.filter((row) => row.includes('MARK-ANA-NOTE'))).toHaveLength(1);
    expect(rows.get('photos')).toEqual([]);
    expect(rows.get('photo_uploads')).toEqual([]);
    expect(rows.get('report_pictures')).toHaveLength(1);
    expect(rows.get('photo_blobs')).toHaveLength(1);
    expect(h.core.world.erased).toEqual([world.ana.id]);
    expect(h.clerkUsers.deleted).toEqual([world.ana.clerkUserId]);
    const kept = (rows.get('erased_accounts') ?? []).map((row) => JSON.parse(row) as { clerk_hash: string });
    expect(kept.map((row) => row.clerk_hash)).toEqual([clerkHashOf(world.ana.clerkUserId as ClerkUserId)]);
    const lines = await timeline(h, world.sam);
    expect(JSON.stringify(lines)).not.toContain(world.anaMember);
    expect(JSON.stringify(lines)).not.toContain(ANA_WORDS);
    const book = await h.request({ method: 'GET', url: '/v1/book', headers: world.sam.headers });
    expect(book.json()).toEqual({ mine: [expect.objectContaining({ content: WORKOUT, by: 'trainer', addedBy: null, shared: false })], group: [] });
  });

  it('runs the steps in order: the mark, Automatos, Clerk, then the rows', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const world = await aWeekOfAna(h);
    const before = h.logs.length;
    expect((await deleteAll(h, world.ana)).statusCode).toBe(204);
    const steps = h.logs
      .slice(before)
      .map((line) => JSON.parse(line) as { event: string; call?: string })
      .filter((line) => line.event.startsWith('erase.'))
      .map((line) => line.call ?? line.event);
    expect(steps).toEqual(['begun', 'automatos', 'clerk', 'erase.done']);
  });
});

const personRow = async (who: Someone) =>
  (
    await db.query('SELECT erasing_at, automatos_erased_at, clerk_deleted_at FROM people WHERE id = $1', [who.id])
  ).rows[0] as { erasing_at: Date | null; automatos_erased_at: Date | null; clerk_deleted_at: Date | null } | undefined;

const stillAMember = async (who: Someone): Promise<boolean> =>
  (await db.query('SELECT 1 FROM members WHERE person_id = $1 AND left_at IS NULL', [who.id])).rows.length > 0;

async function failing(trigger: string, when: string): Promise<void> {
  await db.query(`CREATE FUNCTION ${trigger}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'MARK-FAIL'; END $$`);
  await db.query(`CREATE TRIGGER ${trigger} ${when} ON people FOR EACH ROW EXECUTE FUNCTION ${trigger}()`);
}

async function mended(trigger: string): Promise<void> {
  await db.query(`DROP TRIGGER ${trigger} ON people`);
  await db.query(`DROP FUNCTION ${trigger}()`);
}

describe('a delete all that stops', () => {
  it('does nothing after the mark when the mark fails', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const world = await aWeekOfAna(h);
    await failing('fail_mark', 'BEFORE UPDATE OF erasing_at');
    try {
      expect((await deleteAll(h, world.ana)).statusCode).toBe(500);
    } finally {
      await mended('fail_mark');
    }
    expect(h.core.world.erased).toEqual([]);
    expect(h.clerkUsers.deleted).toEqual([]);
    expect((await personRow(world.ana))?.erasing_at).toBeNull();
    expect(await stillAMember(world.ana)).toBe(true);
  });

  it('stops at each failing step with nothing after it run, and carries on from there', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const world = await aWeekOfAna(h);
    h.core.answerWith(() => Promise.resolve(json(500, { detail: 'MARK-CORE' })));
    expect(errorOf(await deleteAll(h, world.ana)).code).toBe('automatos_unavailable');
    expect(h.clerkUsers.deleted).toEqual([]);
    expect(await stillAMember(world.ana)).toBe(true);
    expect(errorOf(await h.request({ method: 'GET', url: '/v1/today', headers: world.ana.headers })).code).toBe('erase_in_progress');
    h.core.answerAsCore();
    h.clerkUsers.failing = true;
    expect(errorOf(await deleteAll(h, world.ana)).code).toBe('server_error');
    expect(h.core.world.erased).toEqual([world.ana.id]);
    expect(await stillAMember(world.ana)).toBe(true);
    expect((await personRow(world.ana))?.clerk_deleted_at).toBeNull();
    h.clerkUsers.failing = false;
    await failing('fail_rows', 'BEFORE DELETE');
    try {
      expect((await deleteAll(h, world.ana)).statusCode).toBe(500);
    } finally {
      await mended('fail_rows');
    }
    expect(h.clerkUsers.deleted).toEqual([world.ana.clerkUserId]);
    expect(await personRow(world.ana)).toBeDefined();
    await h.jobs();
    expect(await personRow(world.ana)).toBeUndefined();
    expect(h.core.world.erased).toEqual([world.ana.id]);
    expect(h.clerkUsers.deleted).toEqual([world.ana.clerkUserId]);
  });

  it('is finished by the server ten minutes after it began, and refuses a second call while one runs', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const world = await aWeekOfAna(h);
    h.core.answerWith(() => Promise.resolve(json(500, {})));
    expect(errorOf(await deleteAll(h, world.ana)).code).toBe('automatos_unavailable');
    h.core.answerAsCore();
    await h.jobs();
    expect(await personRow(world.ana)).toBeDefined();
    await db.query('UPDATE people SET erase_claimed_at = $2 WHERE id = $1', [world.ana.id, h.clock.now]);
    expect(errorOf(await deleteAll(h, world.ana)).code).toBe('erase_in_progress');
    setClock(h, new Date(h.clock.now.getTime() + 10 * 60_000 + 1000).toISOString());
    await h.jobs();
    expect(await personRow(world.ana)).toBeUndefined();
    expect(h.clerkUsers.deleted).toEqual([world.ana.clerkUserId]);
  });

  it('deletes only the Clerk account of a Clerk user the server never saw, and counts a Clerk 404 as done', async () => {
    const h = await harness(db);
    const stranger = h.clerk.signUp();
    expect((await h.request({ method: 'DELETE', url: '/v1/me', headers: bearer(stranger.token) })).statusCode).toBe(204);
    expect(h.clerkUsers.deleted).toEqual([stranger.clerkUserId]);
    const other = h.clerk.signUp();
    h.clerkUsers.gone.add(other.clerkUserId);
    expect((await h.request({ method: 'DELETE', url: '/v1/me', headers: bearer(other.token) })).statusCode).toBe(204);
    h.clerkUsers.failing = true;
    const third = h.clerk.signUp();
    expect(errorOf(await h.request({ method: 'DELETE', url: '/v1/me', headers: bearer(third.token) })).code).toBe('server_error');
  });
});

describe('a token from before delete all', () => {
  const people = async (who: Someone): Promise<number> =>
    (await db.query('SELECT 1 FROM people WHERE clerk_user_id = $1', [who.clerkUserId])).rows.length;

  it('is refused 401 on every route and makes no person, until the hash goes; a new account is unaffected', async () => {
    const h = await harness(db, { tuning: { personBurst: 100 } });
    const world = await aWeekOfAna(h);
    expect((await deleteAll(h, world.ana)).statusCode).toBe(204);
    for (const answer of [
      await h.request({ method: 'GET', url: '/v1/me', headers: world.ana.headers }),
      await putToken(h, world.ana, tokenFor('after')),
      await h.request({ method: 'POST', url: '/v1/consent', headers: world.ana.headers, payload: { version: CURRENT_CONSENT_VERSION } }),
      await deleteAll(h, world.ana),
      await h.request({ method: 'GET', url: '/v1/today', headers: world.ana.headers }),
    ]) {
      expect([answer.statusCode, errorOf(answer).code]).toEqual([401, 'unauthorized']);
    }
    expect(await people(world.ana)).toBe(0);
    expect((await db.query('SELECT 1 FROM push_tokens WHERE token = $1', [tokenFor('after')])).rows).toEqual([]);
    expect(h.clerkUsers.deleted).toEqual([world.ana.clerkUserId]);
    setClock(h, new Date(h.clock.now.getTime() + ERASED_KEPT_MS - 1000).toISOString());
    await h.jobs();
    expect((await db.query('SELECT 1 FROM erased_accounts')).rows).toHaveLength(1);
    setClock(h, new Date(h.clock.now.getTime() + 1000).toISOString());
    await h.jobs();
    expect((await db.query('SELECT 1 FROM erased_accounts')).rows).toEqual([]);
    const fresh = h.clerk.signUp();
    expect((await h.request({ method: 'GET', url: '/v1/me', headers: bearer(fresh.token) })).statusCode).toBe(200);
  });

  it('is refused after a Clerk-only delete too', async () => {
    const h = await harness(db);
    const stranger = h.clerk.signUp();
    expect((await h.request({ method: 'DELETE', url: '/v1/me', headers: bearer(stranger.token) })).statusCode).toBe(204);
    const again = await h.request({ method: 'GET', url: '/v1/me', headers: bearer(stranger.token) });
    expect(again.statusCode).toBe(401);
    expect((await db.query('SELECT 1 FROM people')).rows).toEqual([]);
  });
});
