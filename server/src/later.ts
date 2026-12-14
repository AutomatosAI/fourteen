// Work a route starts after it has answered (a push, the room catching up, a report's webhook): it
// never holds up an answer or a stream, and a failure is logged by its kind and dropped. The tests
// wait for it with `idle`.

import { errorKindOf, type Logger } from './logger.js';

export type Later = Readonly<{
  /** Runs `task` after the current one; `call` names it in the log when it fails. */
  run: (call: string, task: () => Promise<void>) => void;
  /** Resolves once nothing started is still running (the tests). */
  idle: () => Promise<void>;
}>;

export function createLater(log: Logger): Later {
  const running = new Set<Promise<void>>(); // owned here
  const run = (call: string, task: () => Promise<void>): void => {
    const done: Promise<void> = Promise.resolve()
      .then(task)
      .catch((error: unknown) => log.error('later.failed', { call, kind: errorKindOf(error) }))
      .finally(() => running.delete(done));
    running.add(done);
  };
  const idle = async (): Promise<void> => {
    while (running.size > 0) await Promise.all([...running]);
  };
  return Object.freeze({ run, idle });
}
