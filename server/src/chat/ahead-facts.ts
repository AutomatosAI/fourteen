// The week ahead as the Sunday round-up is given it (docs/api.md, "The Sunday round-up"; PRD-004
// US-406): fixed words with no figure and no date, a day by its name, every member's name as quoted
// data (words.ts nameAsData). Each kind of fact is one function in AHEAD_FACTS.
//
// The week is the calendar week after the one the round-up is for. Every fact names only members who
// have agreed and share check-ins (audience.ts): a night someone who keeps theirs private told the
// group is in the chat, and not in Auto's words. The round-up is one message to the whole room, and a
// plan or a night shows to nobody in a block with the one it is about, so no fact names a member who
// is in a block, either way, with another current member; nothing says so. A night told to another of the person's groups is
// read by no one here: nights are read by the group they were told to.

import type { AppDeps } from '../deps.js';
import type { GroupState } from '../groups/store.js';
import { daysInGroup } from '../plans/week-view.js';
import { addDays, mondayOf } from '../scoring/calendar.js';
import type { Audience } from './audience.js';
import { dayNameOf, EVENT_WORDS, FACT_WORDS, nameAsData, namesInWords } from './words.js';

type Deps = Pick<AppDeps, 'chat' | 'safety'>;

/** What a fact is worked out from: the group, who may be named (by memberId), and the week ahead. */
export type AheadAsk = Readonly<{ state: GroupState; named: ReadonlySet<string>; from: string; to: string }>;

type AheadFact = (deps: Deps, ask: AheadAsk) => Promise<readonly string[]>;

const DAYS_PER_WEEK = 7;

/** The members named, in the group's order, quoted. */
function namesOf(ask: AheadAsk, memberIds: ReadonlySet<string>): string[] {
  return ask.state.members
    .filter((member) => memberIds.has(member.memberId) && ask.named.has(member.memberId))
    .map((member) => nameAsData(member.displayName));
}

/** Who is in together: each day two or more of them plan to train. */
const togetherFacts: AheadFact = async (deps, ask) => {
  const days = await daysInGroup(deps, ask.state.id, ask);
  const dates = [...new Set(days.map((day) => day.data.date))].sort();
  return dates.flatMap((date) => {
    const names = namesOf(ask, new Set(days.filter((day) => day.data.date === date).map((day) => day.memberId)));
    return names.length < 2 ? [] : [FACT_WORDS.inTogether(namesInWords(names), dayNameOf(date))];
  });
};

/** The big nights told to this group. */
const bigNightFacts: AheadFact = async (deps, ask) => {
  const nights = await deps.chat.bigNights.toldIn(ask.state.id, ask.from, ask.to);
  return nights.flatMap((night) => namesOf(ask, new Set([night.memberId])).map((name) => EVENT_WORDS.bigNight(name, night.kind, night.date)));
};

/** Every fact of the week ahead, in the order Auto reads them. The league's standing in words
 * (PRD-004 US-406 and US-409) is one more function at the end of this list. */
const AHEAD_FACTS: readonly AheadFact[] = [togetherFacts, bigNightFacts];

/** The facts for the week after the one `lastDay` is in; none when there is nothing to say. */
export async function aheadFactsOf(deps: Deps, state: GroupState, audience: Audience, lastDay: string): Promise<string[]> {
  const from = addDays(mondayOf(lastDay), DAYS_PER_WEEK);
  const inBlock = await deps.safety.blocks.blockedPairsIn(state.id);
  const named = new Set([...audience.checkIns].filter((memberId) => !inBlock.has(memberId)));
  const ask = { state, named, from, to: addDays(from, DAYS_PER_WEEK - 1) };
  const facts = await Promise.all(AHEAD_FACTS.map((fact) => fact(deps, ask)));
  return facts.flat();
}
