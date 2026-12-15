// The launch screen's one owner. The root layout holds it at module scope (expo-router's own hide
// is off once the app holds it), and from then on every path hides it: the root ground after the
// first paint (system-ground.ts), the root error screen (app-state/RootError.tsx), and a fallback
// timer started by hold() itself, outside every provider, that hides it after LAUNCH_FALLBACK_MS
// whatever happened in between (a provider that throws, a keychain call that never answers, a
// native setter that never settles). Pure over its ports (launch-screen-native.ts hands it
// expo-splash-screen); a port that fails is logged and never stops the app.

import { logger } from '../../lib/logger';

/** The longest the launch screen may stay up, whatever happens behind it. */
export const LAUNCH_FALLBACK_MS = 3000;

export type LaunchScreenPorts = Readonly<{
  /** Keeps the launch screen up until hide(). */
  hold: () => Promise<unknown>;
  hide: () => Promise<unknown>;
}>;

export type LaunchScreen = Readonly<{
  /** Holds the launch screen and starts the fallback timer. Call once, at module scope. */
  hold: () => void;
  /** Hides the launch screen; a second call does nothing once one has worked. */
  hide: () => void;
}>;

export function createLaunchScreen(
  ports: LaunchScreenPorts,
  fallbackMs: number = LAUNCH_FALLBACK_MS,
): LaunchScreen {
  let hidden = false;
  let fallback: ReturnType<typeof setTimeout> | null = null;

  const hide = () => {
    if (hidden) return;
    hidden = true;
    if (fallback !== null) clearTimeout(fallback);
    fallback = null;
    run(ports.hide).catch((error: unknown) => {
      hidden = false;
      logger.warn('[ground] could not hide the launch screen', error);
    });
  };

  const hold = () => {
    run(ports.hold).catch((error: unknown) => {
      logger.warn('[ground] could not hold the launch screen', error);
    });
    if (fallback === null && !hidden) fallback = setTimeout(hide, fallbackMs);
  };

  return Object.freeze({ hold, hide });
}

/** Calls a port, turning a synchronous throw into a rejection. */
function run(port: () => Promise<unknown>): Promise<unknown> {
  try {
    return Promise.resolve(port());
  } catch (error) {
    return Promise.reject(error);
  }
}
