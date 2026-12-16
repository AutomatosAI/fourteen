// The chat, live (US-307; docs/api.md, GET /v1/groups/current/chat/live): the stream's events as
// the app reads them. The body is text/event-stream, split into events by the vendored
// parseSSEFrames (src/core/web/hooks/use-board-event-stream.ts), which drops the `: keep`
// comments. Each event is read with zod: `changed` (something on the timeline changed; the app
// reads the timeline as it always has) and `answering` (a coach's turn in the group started or
// ended). Any other event, or a coach this build does not know, is passed over. An event, whole or
// still held, over the line cap ends the stream (stream-limits.ts checkLines). The stream carries
// no message, name or id, so nothing here can show what a person may not see. Pure over the chunks.

import { z } from 'zod';

import { checkLines } from '../api/stream-limits';
import { CoachSchema, type Coach } from '../coaches/coaches';
import { parseSSEFrames } from '../core/web/hooks/use-board-event-stream';

const EVENT_SEPARATOR = '\n\n';

export type LiveEvent =
  | Readonly<{ kind: 'changed' }>
  | Readonly<{ kind: 'answering'; coach: Coach; on: boolean }>;

const AnsweringSchema = z.object({ coach: CoachSchema, on: z.boolean() });

/** One event of the stream as the app reads it; null for one it does not. */
export function liveEventOf(frame: Readonly<{ event: string; data: unknown }>): LiveEvent | null {
  if (frame.event === 'changed') return { kind: 'changed' };
  if (frame.event !== 'answering') return null;
  const read = AnsweringSchema.safeParse(frame.data);
  return read.success ? { kind: 'answering', coach: read.data.coach, on: read.data.on } : null;
}

/**
 * The stream's events, a chunk at a time: the part of an event still coming is held until it
 * ends. Throws (a 'stream' ApiError) when an event, or the part held, is over the line cap.
 */
export function liveChunks(onEvent: (event: LiveEvent) => void): (chunk: string) => void {
  let held = '';
  return (chunk) => {
    const text = held + chunk;
    checkLines(text.split(EVENT_SEPARATOR));
    const { events, rest } = parseSSEFrames(text);
    held = rest;
    for (const frame of events) {
      const event = liveEventOf(frame);
      if (event !== null) onEvent(event);
    }
  };
}
