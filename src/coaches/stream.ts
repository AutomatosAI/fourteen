// A coach's words as they arrive (docs/api.md, Streams): one frame a line, split and read with the
// reader the app already has (src/core/ai-sdk-stream.ts pushChunk for the lines, parseLine for
// `0:` text and `e:` errors). The `d:` frames are this contract's own (withdraw, end, saved, turn,
// turn-end), so they are read here with zod; any other data frame is passed over. `end` is read
// tolerantly: its data may carry `replyId` (a private reply's id, for slice D's "Report this") or
// `itemId` (the group's), and any other field is dropped. A stream that stops without `end`, or
// fails while it is read, ends with a `cut` frame: the app shows the fixed sentence. Nothing here
// is logged: a coach's words never reach a log line. Pure over the response.

import { z } from 'zod';

import { parseLine, pushChunk } from '../core/ai-sdk-stream';
import { CoachSchema, type Coach } from './coaches';

const DATA_PREFIX = 'd:';
const PREFIX_LENGTH = 2;
const ID_MOST = 200;
const TEXT_MOST = 20_000;

const IdSchema = z.string().min(1).max(ID_MOST);
const OptionalId = IdSchema.nullable().optional().catch(null);
const CoachOrNull = CoachSchema.nullable().catch(null);

const DataFrameSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('withdraw'),
    data: z.object({ text: z.string().max(TEXT_MOST), coach: CoachOrNull.optional() }),
  }),
  z.object({
    type: z.literal('end'),
    data: z.object({ replyId: OptionalId, itemId: OptionalId }).optional().catch(undefined),
  }),
  z.object({ type: z.literal('saved'), data: z.object({ item: z.unknown() }) }),
  z.object({ type: z.literal('turn'), data: z.object({ coach: CoachOrNull }) }),
  z.object({
    type: z.literal('turn-end'),
    data: z.object({ coach: CoachOrNull, itemId: IdSchema.nullable().catch(null) }),
  }),
]);

/** What a coach stream says, in the app's words. */
export type CoachFrame =
  | Readonly<{ kind: 'text'; text: string }>
  | Readonly<{ kind: 'withdraw'; text: string; coach: Coach | null }>
  | Readonly<{ kind: 'error'; code: string | null }>
  | Readonly<{ kind: 'end'; replyId: string | null; itemId: string | null }>
  | Readonly<{ kind: 'saved'; item: unknown }>
  | Readonly<{ kind: 'turn'; coach: Coach | null }>
  | Readonly<{ kind: 'turn-end'; coach: Coach | null; itemId: string | null }>
  /** The stream stopped without `end`, or could not be read to its end. */
  | Readonly<{ kind: 'cut' }>;

function json(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

type DataFrame = z.infer<typeof DataFrameSchema>;

function endFrame(frame: Extract<DataFrame, { type: 'end' }>): CoachFrame {
  return { kind: 'end', replyId: frame.data?.replyId ?? null, itemId: frame.data?.itemId ?? null };
}

function frameOfData(frame: DataFrame): CoachFrame {
  switch (frame.type) {
    case 'withdraw':
      return { kind: 'withdraw', text: frame.data.text, coach: frame.data.coach ?? null };
    case 'end':
      return endFrame(frame);
    case 'saved':
      return { kind: 'saved', item: frame.data.item };
    case 'turn':
      return { kind: 'turn', coach: frame.data.coach };
    default:
      return { kind: 'turn-end', coach: frame.data.coach, itemId: frame.data.itemId };
  }
}

function dataFrame(body: string): CoachFrame | null {
  const read = DataFrameSchema.safeParse(json(body));
  return read.success ? frameOfData(read.data) : null;
}

/** One line as a frame; null for a line this contract does not send to the app. */
export function frameOf(line: string): CoachFrame | null {
  if (line.startsWith(DATA_PREFIX)) return dataFrame(line.slice(PREFIX_LENGTH));
  const frame = parseLine(line);
  if (frame.kind === 'text') return { kind: 'text', text: frame.text };
  if (frame.kind === 'error') return { kind: 'error', code: frame.code };
  return null;
}

export type StreamSource = Readonly<{ chunks: () => AsyncIterable<string> }>;

/**
 * Reads the stream to its end, handing each frame on as it comes; the last frame is always `end`
 * or `cut`. Nothing after `end` is read. Never throws.
 */
export async function readCoachStream(
  source: StreamSource,
  onFrame: (frame: CoachFrame) => void,
): Promise<void> {
  let buffer = '';
  try {
    for await (const chunk of source.chunks()) {
      const split = pushChunk(buffer, chunk);
      buffer = split.rest;
      for (const line of split.lines) {
        const frame = frameOf(line);
        if (frame === null) continue;
        onFrame(frame);
        if (frame.kind === 'end') return;
      }
    }
    const last = buffer.trim() === '' ? null : frameOf(buffer);
    if (last !== null) onFrame(last);
    if (last?.kind === 'end') return;
  } catch {
    // a stream that fails while it is read was cut off: the fixed sentence, never the error
  }
  onFrame({ kind: 'cut' });
}
