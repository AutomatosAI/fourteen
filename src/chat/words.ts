// An event line's words (C-10, Components 2; docs/api.md: the app owns every event line's words,
// the server sends data only): a check-in ("Bob checked in: gym, 52 min.", and " Self-reported."
// for one typed by hand), the pint button's line, a join, a member no longer in the group (left or
// removed: the same line, naming nobody who removed anyone), a crown, a new season begun (its
// dates, PRD-002 US-201). The round-up is a card
// (RoundUpCard.tsx), not a line. Pure.

import { seasonLabel } from '../group/season';
import { listInWords } from '../lib/words';
import { CHECK_IN_COPY } from '../today/strings';
import type { ChatEvent } from './schemas';
import { EVENT_COPY } from './strings';

/** "Gym" → "gym", as a line runs on; a word in capitals ("HIIT") stays as it is. */
export function inLine(word: string): string {
  return /^[A-Z][a-z]/.test(word) ? word.charAt(0).toLocaleLowerCase() + word.slice(1) : word;
}

const names = (list: readonly Readonly<{ displayName: string }>[]) =>
  listInWords(list.map((member) => member.displayName));

/** The line for an event; null for the round-up, which is drawn as its card. */
export function eventWords(event: ChatEvent): string | null {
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
    case 'season':
      return EVENT_COPY.season(seasonLabel(event.data));
    default:
      return null;
  }
}
