// A private thread as rows to draw (C-14 Trainer thread, C-09 Auto private thread): what the phone
// keeps (thread.ts) and what this launch shows and does not keep (turns.ts: a reply held back, the
// safety card), in time order, with a day line wherever the phone's local date changes ("Today",
// else "Friday 15 January"), then the reply streaming now, then the pint button's quick replies
// under its first reply. Every coach row carries only screened words. Pure.

import { clockTime, longDate } from '../lib/calendar';
import { localDateOf } from '../lib/local-day';
import type { SendTopic } from '../safety/gate';
import type { ReplyState, Reply } from './reply';
import { THREAD_COPY } from './strings';
import type { ThreadEntry } from './thread';
import type { Passing } from './turns';

export type ThreadRow =
  | Readonly<{ kind: 'day'; key: string; label: string }>
  | Readonly<{ kind: 'person'; key: string; text: string; time: string }>
  | Readonly<{ kind: 'coach'; key: string; text: string; time: string; end: ReplyState }>
  | Readonly<{ kind: 'tapped'; key: string; time: string }>
  | Readonly<{ kind: 'held'; key: string; time: string }>
  | Readonly<{ kind: 'safety'; key: string; topic: SendTopic }>
  | Readonly<{ kind: 'quick'; key: string }>;

type Timed = Readonly<{ at: string; row: (key: string, time: string) => ThreadRow }>;

function timedEntry(entry: ThreadEntry): Timed {
  switch (entry.kind) {
    case 'person':
      return {
        at: entry.at,
        row: (key, time) => ({ kind: 'person', key, text: entry.text, time }),
      };
    case 'tapped':
      return { at: entry.at, row: (key, time) => ({ kind: 'tapped', key, time }) };
    default:
      return {
        at: entry.at,
        row: (key, time) => ({ kind: 'coach', key, text: entry.text, time, end: entry.end }),
      };
  }
}

function timedPassing(passing: Passing): Timed {
  if (passing.kind === 'held') {
    return { at: passing.at, row: (key, time) => ({ kind: 'held', key, time }) };
  }
  return { at: passing.at, row: (key) => ({ kind: 'safety', key, topic: passing.topic }) };
}

/** "Today", or "Friday 15 January", for the phone's local date of a moment. */
export function dayLabel(at: Date, now: Date): string {
  const date = localDateOf(at);
  return date === localDateOf(now) ? THREAD_COPY.today : longDate(date);
}

function withDays(timed: readonly Timed[], now: Date): readonly ThreadRow[] {
  let lastDay = '';
  return timed.flatMap((each, index) => {
    const at = new Date(each.at);
    const day = localDateOf(at);
    const row = each.row(`row-${index}`, clockTime(at));
    if (day === lastDay) return [row];
    lastDay = day;
    return [{ kind: 'day', key: `day-${day}`, label: dayLabel(at, now) } as const, row];
  });
}

export type ThreadViewInput = Readonly<{
  entries: readonly ThreadEntry[];
  passing: readonly Passing[];
  reply: Reply | null;
  quickReplies: boolean;
  now: Date;
}>;

/** The reply streaming now: its screened words, or the fixed line once any of it tripped. */
export function liveRow(reply: Reply, now: Date): ThreadRow {
  if (reply.screened.held) return { kind: 'held', key: 'live', time: clockTime(now) };
  const time = clockTime(now);
  return { kind: 'coach', key: 'live', text: reply.screened.shown, time, end: 'streaming' };
}

export function threadRows(input: ThreadViewInput): readonly ThreadRow[] {
  const timed = [...input.entries.map(timedEntry), ...input.passing.map(timedPassing)];
  const ordered = [...timed].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const rows = withDays(ordered, input.now);
  const live: readonly ThreadRow[] = input.reply === null ? [] : [liveRow(input.reply, input.now)];
  const quick: readonly ThreadRow[] = input.quickReplies ? [{ kind: 'quick', key: 'quick' }] : [];
  return [...rows, ...live, ...quick];
}
