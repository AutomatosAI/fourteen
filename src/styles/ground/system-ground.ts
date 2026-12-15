// The ground behind the whole app, outside any screen: the root view's colour (seen while the
// router lays a screen out, behind a stack's transition, and under the keyboard's edge), set to the
// look's page whenever the look or the scheme changes, and the launch screen held until the first
// time it is set, so the first frame after it is already the chosen look. Pure over its ports
// (theme.tsx hands it expo-system-ui's setter and expo-splash-screen's hide); a port that fails is
// logged and never stops the app: the splash is hidden even when the colour could not be set.

import { logger } from '../../lib/logger';

export type GroundPorts = Readonly<{
  setBackground: (colour: string) => Promise<void>;
  hideSplash: () => Promise<void>;
}>;

/** Paints the root view in `colour`; on the first paint, then hides the launch screen. */
export async function paintSystemGround(
  ports: GroundPorts,
  colour: string,
  first: boolean,
): Promise<void> {
  try {
    await ports.setBackground(colour);
  } catch (error) {
    logger.warn('[ground] could not set the root ground', error);
  }
  if (!first) return;
  try {
    await ports.hideSplash();
  } catch (error) {
    logger.warn('[ground] could not hide the launch screen', error);
  }
}
