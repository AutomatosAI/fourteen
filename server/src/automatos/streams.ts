// A core stream as the server reads it: the answer's lines (lines.ts) read into the frames the
// server relays (relay.ts). A failure while reading is an AutomatosError, thrown by the iterator.

import { linesOf, type StreamLimits, type Timers } from './lines.js';
import { framesOf, type RelayFrame } from './relay.js';
import { openStream, type Call, type Sent, type TransportOptions } from './transport.js';

export type StreamOptions = TransportOptions &
  Readonly<{ streamLimits: StreamLimits; timers: Timers }>;

export type OpenedStream = Readonly<{ sent: Sent; frames: AsyncIterable<RelayFrame> }>;

/** The frames of a stream already opened. */
export function framesFrom(options: StreamOptions, sent: Sent): AsyncIterable<RelayFrame> {
  const body = sent.response.body;
  if (body === null) return framesOf((async function* none() {})());
  return framesOf(
    linesOf(body, {
      limits: options.streamLimits,
      timers: options.timers,
      now: options.now ?? Date.now,
      status: sent.response.status,
    }),
  );
}

/** Opens a stream call and reads it as frames. */
export async function streamCall(options: StreamOptions, call: Call): Promise<OpenedStream> {
  const sent = await openStream(options, call);
  return { sent, frames: framesFrom(options, sent) };
}
