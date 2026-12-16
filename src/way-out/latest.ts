// What the way-out card is drawn under (PRD-003 US-306): Auto's latest finished reply in the kept
// thread, when it is the thread's last entry, and what the person wrote to it (null when it
// answered the pint button). Whether a safety card shows in the thread this launch. Pure.

import type { ThreadEntry } from '../coaches/thread';
import type { Passing } from '../coaches/turns';
import type { LatestReply } from './decide';

export function latestReply(entries: readonly ThreadEntry[]): LatestReply | null {
  const last = entries.at(-1);
  if (last?.kind !== 'coach' || last.end !== 'done') return null;
  const before = entries.at(-2);
  return { at: last.at, written: before?.kind === 'person' ? before.text : null };
}

export function showsSafety(passing: readonly Passing[]): boolean {
  return passing.some((each) => each.kind === 'safety');
}
