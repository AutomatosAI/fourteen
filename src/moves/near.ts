// Which pictures are near enough the screen to ask for (PRD-009). The screens scroll as one page, so
// a picture still waiting measures where it is, a few times a second, and is asked for once it is
// within half a screen of being seen. One clock serves every picture that waits, and it stops when
// none does. Pure over the clock it is handed.

/** How far past each edge of the screen is still near, in screens. */
export const NEAR_SCREENS = 0.5;
/** How often the waiting pictures look. */
export const LOOK_MS = 250;

export type Place = Readonly<{ y: number; width: number; height: number }>;

/** A thing with no size is not on a screen (a hidden page measures as nothing). */
export function isNear({ y, width, height }: Place, screenHeight: number): boolean {
  if (!(width > 0 && height > 0)) return false;
  const margin = screenHeight * NEAR_SCREENS;
  return y + height >= -margin && y <= screenHeight + margin;
}

export type Look = () => void;
export type Clock = Readonly<{ every: (tick: Look, ms: number) => () => void }>;

const realClock: Clock = {
  every: (tick, ms) => {
    const timer = setInterval(tick, ms);
    return () => clearInterval(timer);
  },
};

/** `wait` looks now and then on each tick, until the returned call. */
export function createNearWatch(clock: Clock = realClock) {
  let waiting: readonly Look[] = [];
  let stop: Look | null = null;
  const wait = (look: Look): Look => {
    waiting = [...waiting, look];
    stop ??= clock.every(() => waiting.forEach((each) => each()), LOOK_MS);
    look();
    return () => {
      waiting = waiting.filter((each) => each !== look);
      if (waiting.length === 0 && stop !== null) {
        stop();
        stop = null;
      }
    };
  };
  return Object.freeze({ wait });
}
