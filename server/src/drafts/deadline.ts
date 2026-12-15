// One deadline for a whole draft, both asks (routes/drafts.ts). A draft holds the person's
// one-at-a-time lease (chat/turn-guard.ts TURN_LEASE_MS, five minutes) and two streams of up to three
// minutes each could outlast it: a second draft or turn could then start beside it and pass the day's
// limit. So the draft ends by DRAFT_DEADLINE_MS, well inside the lease, and the ask again is made only
// while ASK_AGAIN_MIN_MS is left. A stream still running at the deadline is cut, as Automatos's own
// stream limits cut one: an AutomatosError of kind timeout.

import { AutomatosError } from '../automatos/index.js';
import { TURN_LEASE_MS } from '../chat/turn-guard.js';

/** The whole draft ends by then: a minute inside the turn's lease. */
export const DRAFT_DEADLINE_MS = TURN_LEASE_MS - 60_000;
/** The ask again is made only with this long left: Automatos's wait for a first frame, and more. */
export const ASK_AGAIN_MIN_MS = 60_000;

const EXPIRED = Symbol('expired');

/** The source's items until `ms` from now; past it, the reading stops and a timeout is thrown. The
 * source is told to stop (its `return`), never waited on: a stream stuck in a read would hold it. */
export async function* within<T>(source: AsyncIterable<T>, ms: number): AsyncGenerator<T> {
  const iterator = source[Symbol.asyncIterator]();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<typeof EXPIRED>((resolve) => {
    timer = setTimeout(() => resolve(EXPIRED), Math.max(0, ms));
  });
  let finished = false;
  try {
    for (;;) {
      const next = await Promise.race([iterator.next(), expired]);
      if (next === EXPIRED) throw new AutomatosError('timeout', null, ms);
      if (next.done === true) {
        finished = true;
        return;
      }
      yield next.value;
    }
  } finally {
    clearTimeout(timer);
    if (!finished) void Promise.resolve(iterator.return?.()).catch(() => undefined);
  }
}
