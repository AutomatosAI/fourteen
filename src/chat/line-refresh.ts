// What a line on the timeline changes elsewhere on the phone (PRD-004): a league line (a team in,
// the week's crown) the League view's table, a goal line the group's goal. The newest line of each kind is its mark, so a line
// that comes while the chat is open has the answer it is about read again, once. The line's words
// are never read for it. Pure; use-line-refresh.ts wires it.

import type { ChatEvent, ChatItem } from './schemas';

export type LineType = ChatEvent['type'];

export const LEAGUE_LINES: readonly LineType[] = ['league', 'league_crown'];
export const GOAL_LINES: readonly LineType[] = ['goal_set', 'goal_reached'];

/** The id of the newest line of these types held; null for none. */
export function newestLine(items: readonly ChatItem[], types: readonly LineType[]): string | null {
  const lines = items.filter((item) => item.kind === 'event' && types.includes(item.type));
  const newest = lines.reduce<ChatItem | null>(
    (latest, item) =>
      latest === null || Date.parse(item.createdAt) > Date.parse(latest.createdAt) ? item : latest,
    null,
  );
  return newest?.id ?? null;
}
