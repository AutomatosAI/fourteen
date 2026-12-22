// Who the group's facts sent to Automatos may name (docs/api.md, "What a mentioned coach is given"
// and "What the group sees"). Every read of the group's facts for Automatos goes through here: the
// context of a turn a member starts in the room, and the Sunday round-up.
//
// - A member is named only while they are a current member who has agreed to a wording the gate takes.
// - Their check-in, plan and challenge-done lines only while they share check-ins (a book line names
//   no title: chat/words.ts).
// - A line the timeline hides between two people when one blocked the other (chat/visible.ts
//   EVERY_DAY_LINES) never for a member in a block with another current member: a coach answers in
//   the room, so everyone reads what it was given. The round-up's week ahead has the same rule
//   (chat/ahead-facts.ts).
// - Nothing that rests on what was read from Health Connect (docs/api.md, "What a mentioned coach is
//   given"): a line marked with it is left out, and a check-in that took a typed one's place is the
//   typed one. The week's lines are held against the table without it in facts.ts.
// - The week's table (and a crown's holders) only those on the score board: sharing both check-ins
//   and dry days.

import type { AppDeps } from '../deps.js';
import { onScoreBoardOf, sharingOf } from '../groups/sharing.js';
import type { GroupState } from '../groups/store.js';
import type { EventLine } from './events-store.js';
import { isSharedLine } from './shared-data.js';
import { EVERY_DAY_LINES } from './visible.js';

export type Audience = Readonly<{
  /** Current members who have agreed to a wording the gate takes. */
  agreed: ReadonlySet<string>;
  /** Of those, the ones who share check-ins. */
  checkIns: ReadonlySet<string>;
  /** Of those, the ones on the score board: sharing both. */
  scored: ReadonlySet<string>;
}>;

/** The group's audience now, by memberId. */
export async function audienceOf(deps: Pick<AppDeps, 'chat'>, state: GroupState): Promise<Audience> {
  const consented = await deps.chat.roundUps.agreedIn(state.id);
  const agreed = state.members.filter((member) => consented.has(member.personId));
  const ids = (pick: (member: GroupState['members'][number]) => boolean): ReadonlySet<string> =>
    new Set(agreed.filter(pick).map((member) => member.memberId));
  return {
    agreed: ids(() => true),
    checkIns: ids((member) => sharingOf(member).checkIns),
    scored: ids(onScoreBoardOf),
  };
}

/** Whether a line says something that rests on what was read from Health Connect. A round_up line's
 * mark is for its own ask (round-up.ts): as a line it says only that there was one (facts.ts). */
const restsOnHealthConnect = (line: EventLine): boolean =>
  line.type !== 'round_up' && 'healthConnect' in line.data && line.data.healthConnect === true;

/** The line without what Health Connect gave: itself, the typed check-in under it, or null. */
function withoutHealthConnect(line: EventLine): EventLine | null {
  if (!restsOnHealthConnect(line)) return line;
  if (line.type !== 'check_in' || line.data.typed === undefined) return null;
  // the minutes are the read session's; no minutes ever go to a coach (facts.ts), and none do here
  return { ...line, data: { type: line.data.typed, minutes: 0, source: 'manual' } };
}

/** One line as Automatos may see it: unchanged, a crown cut to the holders it may name, or null. */
function lineFor(held: EventLine, audience: Audience): EventLine | null {
  const line = withoutHealthConnect(held);
  if (line === null) return null;
  if (line.type === 'round_up' || line.type === 'season') return line;
  // a photo is the server's own line: no coach sees it (PRD-002 US-209)
  if (line.type === 'photo') return null;
  // nor anything of the group's goal: it never goes to Automatos (PRD-004 US-410)
  if (line.type === 'goal_set' || line.type === 'goal_reached') return null;
  // nor who trained together or shared the week's dinners: the wording says the group sees it (2027-06)
  if (isSharedLine(line)) return null;
  if (line.type === 'crown') {
    const holders = line.data.holders.filter((holder) => audience.scored.has(holder));
    return holders.length === 0 ? null : { ...line, data: { ...line.data, holders } };
  }
  return memberLineFor(line, audience);
}

/** Lines about a member's training: only of those who share check-ins. */
const TRAINING: ReadonlySet<string> = new Set(['check_in', 'plan', 'challenge_done', 'week_planned']);
/** Lines with no member Automatos may be given. */
const GROUP_LINES: ReadonlySet<string> = new Set(['challenge_set', 'challenge_done', 'league', 'league_crown']);

function memberLineFor(line: EventLine, audience: Audience): EventLine | null {
  if (line.memberId === null) return GROUP_LINES.has(line.type) ? line : null;
  const named = TRAINING.has(line.type) ? audience.checkIns : audience.agreed;
  return named.has(line.memberId) ? line : null;
}

/** The lines Automatos may be given, in the order they came. `inBlock` are the members in a block
 * with another current member (safety/blocks-store.ts blockedPairsIn). */
export function linesForAutomatos(lines: readonly EventLine[], audience: Audience, inBlock: ReadonlySet<string>): EventLine[] {
  return lines.flatMap((line) => {
    if (line.memberId !== null && EVERY_DAY_LINES.has(line.type) && inBlock.has(line.memberId)) return [];
    const kept = lineFor(line, audience);
    return kept === null ? [] : [kept];
  });
}

/** Whether the week's table sent to Automatos may hold a member. */
export const inTableFor =
  (audience: Audience) =>
  (memberId: string): boolean =>
    audience.scored.has(memberId);
