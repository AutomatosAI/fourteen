// The ground behind the whole app, outside any screen: the root view's colour (seen while the
// router lays a screen out, behind a stack's transition, and under the keyboard's edge), set to the
// look's page whenever the look or the scheme changes, and the launch screen hidden after the first
// time it is set, so the first frame after it is already the chosen look. Pure over its ports
// (theme.tsx hands it expo-system-ui's setter and the launch screen's hide).
//
// Never in the way: the setter is waited on for GROUND_WAIT_MS at most, so a setter that never
// settles still lets the launch screen go; a setter that fails is logged; paints run one at a time
// and a paint that is no longer the latest by its turn is skipped, so an older colour never lands
// after a newer one.

import { logger } from '../../lib/logger';

/** The longest a paint waits on the native setter before it moves on. */
export const GROUND_WAIT_MS = 250;

export type GroundPorts = Readonly<{
  setBackground: (colour: string) => Promise<void>;
  /** Hides the launch screen; handles its own failures (launch-screen.ts). */
  hideSplash: () => void;
}>;

/** Paints the root view; resolves once this paint (or a newer one that replaced it) is done. */
export type GroundPainter = (colour: string) => Promise<void>;

export function createGroundPainter(
  ports: GroundPorts,
  waitMs: number = GROUND_WAIT_MS,
): GroundPainter {
  let latest = 0;
  let turn: Promise<void> = Promise.resolve();
  let hidden = false;

  return (colour) => {
    latest += 1;
    const ticket = latest;
    turn = turn.then(async () => {
      if (ticket !== latest) return;
      await settleWithin(setGround(ports, colour), waitMs);
      if (hidden) return;
      hidden = true;
      hideSafely(ports);
    });
    return turn;
  };
}

async function setGround(ports: GroundPorts, colour: string): Promise<void> {
  try {
    await ports.setBackground(colour);
  } catch (error) {
    logger.warn('[ground] could not set the root ground', error);
  }
}

function hideSafely(ports: GroundPorts): void {
  try {
    ports.hideSplash();
  } catch (error) {
    logger.warn('[ground] could not hide the launch screen', error);
  }
}

/** Resolves when `work` settles or after `ms`, whichever comes first. */
function settleWithin(work: Promise<void>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  return Promise.race([work, wait]).finally(() => clearTimeout(timer));
}
