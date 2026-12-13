// A stream's body read as lines, with three limits: the first line within `firstMs`, each line after
// within `idleMs` of the one before, and the whole stream within `totalMs`. Past any of them the
// body is cancelled and the reader throws a timeout. A line far longer than any frame is
// unreadable. The waits come from `Timers`, so a test drives them without a real timer.

import { AutomatosError } from './errors.js';

export type StreamLimits = Readonly<{ firstMs: number; idleMs: number; totalMs: number }>;

export const DEFAULT_STREAM_LIMITS: StreamLimits = Object.freeze({
  firstMs: 30_000,
  idleMs: 60_000,
  totalMs: 3 * 60_000,
});

/** A wait that can be called off. */
export type Wait = Readonly<{ done: Promise<void>; cancel: () => void }>;

export type Timers = Readonly<{ wait: (ms: number) => Wait }>;

export const REAL_TIMERS: Timers = Object.freeze({
  wait: (ms: number): Wait => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, ms);
    });
    return { done, cancel: () => clearTimeout(timer) };
  },
});

/** No frame is ever this long: a text piece is a few words, a withdraw a few sentences. */
const LINE_MAX_CHARS = 256 * 1024;
const TIMED_OUT = Symbol('timed out');
const BROKEN = Symbol('broken');

type Chunk = Awaited<ReturnType<ReadableStreamDefaultReader<Uint8Array>['read']>>;

async function readWithin(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  timers: Timers,
  ms: number,
): Promise<Chunk | typeof TIMED_OUT | typeof BROKEN> {
  const wait = timers.wait(Math.max(0, ms));
  try {
    return await Promise.race([reader.read(), wait.done.then((): typeof TIMED_OUT => TIMED_OUT)]);
  } catch {
    return BROKEN;
  } finally {
    wait.cancel();
  }
}

async function cancelQuietly(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<void> {
  try {
    await reader.cancel();
  } catch {
    // the stream is being given up; a failure to cancel it changes nothing
  }
}

export type LineReader = Readonly<{ limits: StreamLimits; timers: Timers; now: () => number; status: number }>;

/** The body's lines, without their line ends, until it ends; throws an AutomatosError on a limit. */
export async function* linesOf(body: ReadableStream<Uint8Array>, reading: LineReader): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const startedAt = reading.now();
  let pending = '';
  let first = true;
  try {
    for (;;) {
      const left = reading.limits.totalMs - (reading.now() - startedAt);
      const chunk = await readWithin(reader, reading.timers, Math.min(first ? reading.limits.firstMs : reading.limits.idleMs, left));
      if (chunk === TIMED_OUT) throw new AutomatosError('timeout', reading.status, reading.now() - startedAt);
      if (chunk === BROKEN) throw new AutomatosError('network', reading.status, reading.now() - startedAt);
      if (chunk.done) break;
      first = false;
      const parts = (pending + decoder.decode(chunk.value, { stream: true })).split('\n');
      pending = parts.pop() ?? '';
      if (pending.length > LINE_MAX_CHARS) throw new AutomatosError('unreadable', reading.status, reading.now() - startedAt);
      yield* parts;
    }
    const rest = pending + decoder.decode();
    if (rest !== '') yield rest;
  } finally {
    await cancelQuietly(reader);
  }
}
