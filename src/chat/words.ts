// An event line's words (C-10, Components 2; docs/api.md: the app owns every event line's words,
// the server sends data only): a check-in ("Bob checked in: gym, 52 min.", and " Self-reported."
// for one typed by hand), the pint button's line, a join, a member no longer in the group (left or
// removed: the same line, naming nobody who removed anyone), a crown, a new season begun (its
// dates, PRD-002 US-201), the week's challenge set and done, a plan ("Bob is in for a run tomorrow
// morning.", said against the phone's date today) and a workout or recipe added to the group's
// book; a week planned or a big night told to the group; a team in the league, a week's league crown
// and the goal's (PRD-004); a workout finished together, and a week's dinners shared (PRD-009). The round-up is a card (RoundUpCard.tsx), not a line. Pure.

import { bigNightLine } from '../big-nights/words';
import { BOOK_LINE_COPY } from '../book/strings';
import { CHALLENGE_LINE_COPY, CHALLENGE_NAME } from '../challenge/strings';
import { GOAL_LINE_COPY } from '../goal/strings';
import { GROUP_DINNERS_LINE_COPY } from '../group-dinners/strings';
import { seasonLabel } from '../group/season';
import { LEAGUE_LINE_COPY } from '../league/strings';
import { dayAndMonth } from '../lib/calendar';
import { localDateOf } from '../lib/local-day';
import { listInWords } from '../lib/words';
import { planLine } from '../plans/words';
import { CHECK_IN_COPY } from '../today/strings';
import { TOGETHER_LINE_COPY } from '../together/strings';
import { WEEK_LINE_COPY } from '../week-plan/strings';
import type { ChatEvent } from './schemas';
import { EVENT_COPY } from './strings';

/** "Gym" → "gym", as a line runs on; a word in capitals ("HIIT") stays as it is. */
export function inLine(word: string): string {
  return /^[A-Z][a-z]/.test(word) ? word.charAt(0).toLocaleLowerCase() + word.slice(1) : word;
}

const names = (list: readonly Readonly<{ displayName: string }>[]) =>
  listInWords(list.map((member) => member.displayName));

/** The every-day lines (PRD-002): a season begun, the challenge, a plan, the group's book. */
function everyDayWords(event: ChatEvent, today: string): string | null {
  switch (event.type) {
    case 'season':
      return EVENT_COPY.season(seasonLabel(event.data));
    case 'challenge_set':
      return CHALLENGE_LINE_COPY.set(CHALLENGE_NAME[event.data.kind]);
    case 'challenge_done': {
      const name = CHALLENGE_NAME[event.data.kind];
      const { member } = event.data;
      return member === null
        ? CHALLENGE_LINE_COPY.groupDone(name)
        : CHALLENGE_LINE_COPY.done(member.displayName, name);
    }
    case 'plan':
      return planLine(event.data.member.displayName, event.data, today);
    case 'book': {
      const { member, title, kind } = event.data;
      return title === null
        ? BOOK_LINE_COPY.addedKind(member.displayName, kind)
        : BOOK_LINE_COPY.added(member.displayName, title);
    }
    case 'week_planned':
      return WEEK_LINE_COPY.planned(event.data.member.displayName);
    case 'big_night':
      return bigNightLine(event.data.member.displayName, event.data, today);
    default:
      return weekAheadWords(event);
  }
}

/** The lines of PRD-004: the league's, whose weeks are named by their Monday, and the goal's. */
function weekAheadWords(event: ChatEvent): string | null {
  switch (event.type) {
    case 'league':
      return LEAGUE_LINE_COPY.joined(event.data.team, event.data.league);
    case 'league_crown': {
      const { teams, week } = event.data;
      const say = teams.length === 1 ? LEAGUE_LINE_COPY.crownOne : LEAGUE_LINE_COPY.crownShared;
      return say(listInWords(teams), dayAndMonth(week));
    }
    case 'goal_set':
      return GOAL_LINE_COPY.set(event.data.title);
    case 'goal_reached':
      return GOAL_LINE_COPY.reached(event.data.title);
    default:
      return sharedWords(event);
  }
}

/** The lines of PRD-009: a workout finished together, and a week's dinners shared. */
function sharedWords(event: ChatEvent): string | null {
  switch (event.type) {
    case 'together': {
      const { people, title } = event.data;
      return title === null
        ? TOGETHER_LINE_COPY.trainedOnly(names(people))
        : TOGETHER_LINE_COPY.trained(names(people), title);
    }
    case 'dinners_shared':
      return GROUP_DINNERS_LINE_COPY.shared(event.data.member.displayName);
    default:
      return null;
  }
}

/**
 * The line for an event; null for the round-up, which is drawn as its card. `today` is the phone's
 * date, which a plan's "today" and "tomorrow" are said against.
 */
export function eventWords(
  event: ChatEvent,
  today: string = localDateOf(new Date()),
): string | null {
  switch (event.type) {
    case 'check_in': {
      const { member, type, minutes, source } = event.data;
      const line = EVENT_COPY.checkedIn(
        member.displayName,
        inLine(CHECK_IN_COPY.types[type]),
        minutes,
      );
      return source === 'manual' ? line + EVENT_COPY.selfReported : line;
    }
    case 'pint':
      return EVENT_COPY.pint(event.data.member.displayName);
    case 'joined':
      return EVENT_COPY.joined(event.data.member.displayName);
    case 'left':
      return EVENT_COPY.left(event.data.member.displayName);
    case 'crown': {
      const { holders, week } = event.data;
      if (holders.length === 0) return EVENT_COPY.crownNone(week);
      if (holders.length === 1) return EVENT_COPY.crownOne(names(holders), week);
      return EVENT_COPY.crownShared(names(holders), week);
    }
    default:
      return everyDayWords(event, today);
  }
}
