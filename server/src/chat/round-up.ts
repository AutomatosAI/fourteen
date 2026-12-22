// The Sunday round-up and the crown lines: a job the server runs every minute (jobs.ts), with the
// clock as an argument, so a test runs it at any instant with no timer.
//
// For each group with a season on around now, for each of its seasons begun no more than two days
// before today ended (so a season's last week still gets its crown at noon the day after, when the
// next season may already have begun):
// 1. Every final week's crown gets its `crown` line, once (the line's unique index is the claim).
// 2. A week whose round-up is due (from 19:00 on its last day until it is final, Monday at noon)
//    gets its `round_up` line, once: the week's table as it stands, among the current members who
//    have agreed to a wording the gate takes. Writing the line is the claim, so however many servers
//    run, a week has one round-up. The ask to Auto is opened with it.
// Auto is given nothing that rests on what was read from Health Connect (facts.ts, audience.ts): the
// table's words are held against the same week worked out without it when the ask is sent, the league's
// standing goes only when it is the same without it, and a crown line that needs it is marked, so no
// coach is given it later. The round_up line is marked too when it was worked out with any: a check-in
// taken back before the second try is still in the line's table, and no longer in the group's records.
//
// Then every ask that is due is claimed (one statement: the try counted, the next one 30 minutes
// on) and sent: Auto posts in the room, with the facts in words and no figure (the week's table, and
// the week ahead as it stands at that moment: ahead-facts.ts), under a key made of
// the group and the week, so Automatos posts it once. A week is keyed by its first day in its
// season (round_up_asks.week_monday, chat_events.week_monday): two seasons can share a calendar
// week, never a first day. On every send, the first and the second, the
// table is cut to the people the group's audience allows now (the rule the line was built with):
// a member who has stopped sharing, has left or has not agreed since is not named, and the rest
// are ranked again among themselves. A failed ask is tried once more; a week that
// is final by then gets no words. One group's failure never stops the others. Once Auto's words
// are posted, the group's members are pushed (push/send.ts, kind round_up). While Auto writes them,
// the group's open chats show "Auto is answering…" (live/announce.ts).

import type { AppDeps } from '../deps.js';
import type { GroupState, Season } from '../groups/store.js';
import { errorKindOf } from '../logger.js';
import { standingWords } from '../leagues/words.js';
import { addDays } from '../scoring/calendar.js';
import { inputForCoach, localNowOf, type GroupInput, type LocalNow } from '../scoring/index.js';
import { finalCrownsOf, roundUpDue, weekTableOf, type FinalCrown } from '../scoring/week-table.js';
import { inSeason, isFinal, weeksOf, type Week } from '../scoring/weeks.js';
import { groupInputOf } from '../routes/today.js';
import { aheadFactsOf } from './ahead-facts.js';
import { audienceOf, inTableFor, type Audience } from './audience.js';
import { roundUpDataOf, type RoundUpData } from './event-data.js';
import { roundUpContextOf, type FactTable, type Without } from './facts.js';
import { rosterFor } from './items.js';
import { madeRoomFor, type SyncDeps } from './room-sync.js';
import type { Ask } from './round-up-store.js';
import { ROUND_UP_INSTRUCTION } from './words.js';
import { pushLater } from '../push/send.js';
import { whileAnswering } from '../live/announce.js';

export type RoundUpDeps = Pick<AppDeps, 'automatos' | 'chat' | 'coaches' | 'groups' | 'days' | 'log' | 'push' | 'later' | 'safety' | 'leagues'> &
  Readonly<{ now: () => Date }>;

const sameHolders = (one: FinalCrown, other: FinalCrown | undefined): boolean =>
  other !== undefined && one.holders.length === other.holders.length && one.holders.every((holder) => other.holders.includes(holder));

async function writeCrowns(deps: RoundUpDeps, groupId: string, input: GroupInput, now: Date): Promise<void> {
  const crowns = finalCrownsOf(input);
  const forCoach = inputForCoach(input);
  const without = forCoach === input ? crowns : finalCrownsOf(forCoach);
  for (const crown of crowns) {
    const same = sameHolders(crown, without.find((one) => one.startsOn === crown.startsOn));
    const data = { week: crown.week, holders: [...crown.holders], ...(same ? {} : { healthConnect: true as const }) };
    const written = await deps.chat.events.crownLine(groupId, crown.startsOn, data, now);
    if (written) deps.log.info('crown.written', { group: groupId, count: crown.week });
  }
}

async function writeRoundUp(deps: RoundUpDeps, state: GroupState, input: GroupInput, local: LocalNow, now: Date): Promise<void> {
  const week = weeksOf(input.season).find((one) => roundUpDue(one, local));
  if (week === undefined) return;
  const table = weekTableOf(input, inTableFor(await audienceOf(deps, state)), week.startsOn);
  if (table === null) return;
  const data = roundUpDataOf(table, inputForCoach(input) !== input);
  const written = await deps.chat.events.roundUpLine(state.id, week.startsOn, data, now);
  // The line is the claim; the ask is opened on every run until the week is final, and opening it
  // twice changes nothing, so a server stopped between the two still leaves the week its ask.
  await deps.chat.roundUps.openAsk(state.id, week.startsOn, now);
  if (written) deps.log.info('round_up.written', { group: state.id, count: table.people.length });
}

/** The seasons whose weeks may want a line now: begun, and ended no more than two days ago. */
export function seasonsWithLines(state: GroupState): Season[] {
  const since = addDays(state.today, -2);
  return state.seasons.filter((season) => season.startsOn <= state.today && season.endsOn >= since);
}

async function writeLines(deps: RoundUpDeps, groupId: string, now: Date): Promise<void> {
  const state = await deps.groups.stateOf(groupId, now);
  for (const season of seasonsWithLines(state)) {
    const input = await groupInputOf(deps, state, now, season);
    await writeCrowns(deps, groupId, input, now);
    await writeRoundUp(deps, state, input, localNowOf(now, state.timeZone), now);
  }
}

/** The round-up line's rows the audience allows now, ranked among themselves as the table was
 * (equal scores share a rank; the next rank skips). */
export function rowsAllowed(rows: RoundUpData['people'], allowed: (memberId: string) => boolean): RoundUpData['people'] {
  const kept = rows.filter((row) => allowed(row.memberId));
  return kept.map((row) => ({ ...row, rank: 1 + kept.filter((other) => other.score > row.score).length }));
}

/** The round-up line's table, cut to the people the group's audience allows now, with each one's
 * name now, as the facts read it. */
async function factTableOf(deps: RoundUpDeps, state: GroupState, audience: Audience, data: RoundUpData): Promise<FactTable> {
  const roster = rosterFor(await deps.chat.rooms.rosterOf(state.id), null, deps.coaches);
  const allowed = inTableFor(audience);
  return {
    people: rowsAllowed(data.people, allowed).map((row) => ({ ...row, displayName: roster.member(row.memberId).displayName })),
    bars: data.bars,
  };
}

async function roundUpDataFor(deps: RoundUpDeps, ask: Ask): Promise<RoundUpData | null> {
  const [line] = await deps.chat.events.eventLinesOf(ask.groupId, { kind: 'week', type: 'round_up', weekMonday: ask.weekMonday, limit: 1 });
  return line?.type === 'round_up' ? line.data : null;
}

type LeaguePart = Readonly<{ lines: readonly string[]; leftOut: boolean }>;

/** Where the group stands in its league now, in words, on a line of its own: none in no league, and
 * none when it stands there only by what Health Connect gave (any team's). */
async function leaguePartOf(deps: RoundUpDeps, groupId: string, now: Date): Promise<LeaguePart> {
  const held = await deps.leagues.heldBy(groupId);
  if (held === null) return { lines: [], leftOut: false };
  const { table, forCoach } = await deps.leagues.tablesOf(held.league, held.teams, now);
  const words = standingWords(table, held.teamId);
  if (words === null) return { lines: [], leftOut: false };
  return standingWords(forCoach, held.teamId) === words ? { lines: [words], leftOut: false } : { lines: [], leftOut: true };
}

type AskedWeek = Readonly<{ season: Season; week: Week; data: RoundUpData }>;

/** The week's table worked out without what Health Connect gave; nothing when it gave none of it, to
 * the line when it was written or to the group's records now. */
async function tableWithout(deps: RoundUpDeps, state: GroupState, audience: Audience, asked: AskedWeek, now: Date): Promise<Without> {
  const input = await groupInputOf(deps, state, now, asked.season);
  const forCoach = inputForCoach(input);
  if (forCoach === input && asked.data.healthConnect !== true) return {};
  return { table: weekTableOf(forCoach, inTableFor(audience), asked.week.startsOn) };
}

async function sendAsk(deps: RoundUpDeps, ask: Ask, now: Date): Promise<void> {
  const state = await deps.groups.stateOf(ask.groupId, now);
  const season = state.seasons.find((one) => inSeason(one, ask.weekMonday));
  const week = season === undefined ? undefined : weeksOf(season).find((one) => one.startsOn === ask.weekMonday);
  const data = await roundUpDataFor(deps, ask);
  if (season === undefined || week === undefined || data === null || isFinal(week, localNowOf(now, state.timeZone))) {
    deps.log.info('round_up.failed', { group: ask.groupId, kind: 'too-late' });
    return;
  }
  const syncDeps: SyncDeps = { ...deps, now: () => now };
  const roomId = await madeRoomFor(syncDeps, { groupId: ask.groupId, members: state.members, make: true });
  const audience = await audienceOf(deps, state);
  const ahead = await aheadFactsOf(deps, state, audience, week.endsOn);
  const league = await leaguePartOf(deps, ask.groupId, now);
  const without: Without = { ...(await tableWithout(deps, state, audience, { season, week, data }, now)), more: league.leftOut };
  const appContext = roundUpContextOf(state.banter, await factTableOf(deps, state, audience, data), ahead, without);
  const message = await whileAnswering(deps, ask.groupId, 'auto', () =>
    deps.automatos.agentPost({
      roomId,
      agentId: deps.coaches.auto,
      instruction: ROUND_UP_INSTRUCTION,
      appContext: [appContext, ...league.lines].join('\n'),
      key: `round-up-${ask.groupId}-${ask.weekMonday}`,
    }),
  );
  await deps.chat.roundUps.askDone(ask.groupId, ask.weekMonday, message.id, now);
  await deps.chat.rooms.changed(ask.groupId);
  deps.log.info('round_up.posted', { group: ask.groupId, count: ask.attempt });
  pushLater(deps, { kind: 'round_up', groupId: ask.groupId });
}

async function safely(deps: RoundUpDeps, event: 'job.failed' | 'round_up.failed', groupId: string, work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    deps.log.warn(event, { group: groupId, kind: errorKindOf(error) });
  }
}

/** One run of the job at `now`. */
export async function runRoundUps(deps: RoundUpDeps, now: Date): Promise<void> {
  for (const groupId of await deps.chat.roundUps.groupsAround(now)) {
    await safely(deps, 'job.failed', groupId, () => writeLines(deps, groupId, now));
  }
  for (const ask of await deps.chat.roundUps.claimAsks(now)) {
    await safely(deps, 'round_up.failed', ask.groupId, () => sendAsk(deps, ask, now));
  }
}
