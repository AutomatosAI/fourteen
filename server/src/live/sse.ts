// A response as an event stream (docs/api.md, the two `/live` routes): its headers, and the sink a hub
// writes to, which passes over a phone that has gone.

import type { Response } from 'express';

import type { Sink } from './hub.js';

/** Answers 200 with an event stream's headers, at once, so the phone knows it is open. */
export function streamStarted(res: Response): void {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
}

export function sinkOf(res: Response): Sink {
  return Object.freeze({
    write: (text: string) => {
      if (!res.writableEnded && !res.destroyed) res.write(text);
    },
    end: () => {
      if (!res.writableEnded) res.end();
    },
  });
}
