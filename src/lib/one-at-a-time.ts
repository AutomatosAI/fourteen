// One run at a time, decided before the next render: a keyboard's submit and a double press can
// both reach a call before React has drawn the button busy, and a second create or join would come
// back refused (already_in_group) while the first one worked. The guard is a plain flag held for
// the screen's life (useState's initialiser), not state, so it holds at once.

import { useState } from 'react';

export type OneAtATime = (run: (done: () => void) => void) => void;

/** Runs `run` unless one is still running; `run` calls `done` when it has settled. */
export function createOneAtATime(): OneAtATime {
  let running = false;
  return (run) => {
    if (running) return;
    running = true;
    let finished = false;
    run(() => {
      if (finished) return;
      finished = true;
      running = false;
    });
  };
}

/** createOneAtATime for one screen. */
export function useOneAtATime(): OneAtATime {
  const [once] = useState(createOneAtATime);
  return once;
}
