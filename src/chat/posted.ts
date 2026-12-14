// Whether the person has posted in the group chat in this launch, for the one ask for
// notifications in the chat (src/reminders/schedule.ts offerChatAsk): before the season there is
// no dry question and no check-in, so a group already chatting is asked here. The session's: a new
// person (src/session/generation.ts) has not posted. Pure state of one launch.

import { currentGeneration } from '../session/generation';

let postedIn: number | null = null;

/** A post of the person's reached the server. */
export function markPosted(): void {
  postedIn = currentGeneration();
}

export function hasPosted(): boolean {
  return postedIn === currentGeneration();
}
