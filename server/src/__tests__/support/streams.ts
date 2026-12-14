// A coach stream as the app reads it, for the tests: one frame a line, `0:` text, `d:` data, `e:` an
// error. Anything else on a line fails the test that reads it, so a frame the server should not
// send cannot pass unnoticed.

import type { Timers, Wait } from '../../automatos/index.js';

export type Frame =
  | Readonly<{ kind: 'text'; text: string }>
  | Readonly<{ kind: 'data'; type: string; data: Record<string, unknown> }>
  | Readonly<{ kind: 'error'; message: string; code: string }>;

export function framesIn(payload: string): Frame[] {
  return payload
    .split('\n')
    .filter((line) => line !== '')
    .map((line): Frame => {
      const value = JSON.parse(line.slice(2)) as unknown;
      if (line.startsWith('0:')) return { kind: 'text', text: value as string };
      if (line.startsWith('d:')) {
        const { type, data } = value as { type: string; data: Record<string, unknown> };
        return { kind: 'data', type, data };
      }
      if (line.startsWith('e:')) return { kind: 'error', ...(value as { message: string; code: string }) };
      throw new Error(`Not a frame the app reads: ${line.slice(0, 2)}`);
    });
}

export const textOf = (frames: readonly Frame[]): string =>
  frames.flatMap((frame) => (frame.kind === 'text' ? [frame.text] : [])).join('');

export const dataTypes = (frames: readonly Frame[]): string[] =>
  frames.flatMap((frame) => (frame.kind === 'data' ? [frame.type] : []));

export const errorsIn = (frames: readonly Frame[]): Array<Extract<Frame, { kind: 'error' }>> =>
  frames.flatMap((frame) => (frame.kind === 'error' ? [frame] : []));

/** Waits a test ends by hand: every wait made is held until `fireAll`, none ends by itself. */
export type ManualTimers = Timers & Readonly<{ fireAll: () => void; made: () => number }>;

export function manualTimers(): ManualTimers {
  const waiting: Array<() => void> = [];
  let made = 0;
  return {
    wait: (): Wait => {
      made += 1;
      let fire = (): void => undefined;
      const done = new Promise<void>((resolve) => {
        fire = resolve;
      });
      waiting.push(() => fire());
      return { done, cancel: () => undefined };
    },
    fireAll: () => {
      for (const fire of waiting.splice(0)) fire();
    },
    made: () => made,
  };
}

/** A stream body that sends `lines`, then never ends (until the reader gives up). */
export function hangingStream(lines: readonly string[]): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const line of lines) controller.enqueue(encoder.encode(`${line}\n`));
    },
  });
  return new Response(body, { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
