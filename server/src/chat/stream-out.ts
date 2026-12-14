// A coach's words to the app: 200, text/plain, one frame a line, in the line format the app already
// reads for Automatos chat (`0:` text, `d:` data, `e:` error). Only what a route hands this writer is
// written, so a frame Automatos sends and the route does not list never reaches the app.
//
// An error line always carries the one fixed sentence, whatever went wrong: what went wrong goes to
// the server's log by its kind only. `end` is always the last line. A phone that goes away stops
// nothing: the writes are dropped and the route keeps reading Automatos to the end.

import type { Response } from 'express';

import type { StreamCode } from '../automatos/index.js';

/** The one sentence every error line says. */
export const STREAM_SENTENCE = 'The coach could not reply this time.';

export type StreamOut = Readonly<{
  text: (text: string) => void;
  data: (type: string, data: Readonly<Record<string, unknown>>) => void;
  error: (code: StreamCode) => void;
  end: (data: Readonly<Record<string, unknown>>) => void;
}>;

/** The stream's status and headers, set with its first line: until then a failure is an ordinary error answer. */
function start(res: Response): void {
  if (res.headersSent) return;
  res.status(200);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Accel-Buffering', 'no');
}

export function streamOut(res: Response): StreamOut {
  const write = (line: string): void => {
    if (res.writableEnded || res.destroyed) return;
    start(res);
    res.write(`${line}\n`);
  };
  const data = (type: string, value: Readonly<Record<string, unknown>>): void => {
    write(`d:${JSON.stringify({ type, data: value })}`);
  };
  return Object.freeze({
    text: (text: string) => write(`0:${JSON.stringify(text)}`),
    data,
    error: (code: StreamCode) => write(`e:${JSON.stringify({ message: STREAM_SENTENCE, code })}`),
    end: (value: Readonly<Record<string, unknown>>) => {
      data('end', value);
      if (!res.writableEnded) res.end();
    },
  });
}
