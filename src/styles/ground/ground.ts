// The ground behind a screen and what follows from its tone, pure: the status bar's style and the
// keyboard's appearance. Fourteen's ground is the plain background (the dress's 'plain'); the
// template's other grounds (Play's glow, HUD's grid, Arcade's and Candy's pages) went with them.

import type { ResolvedStyle } from '../provider/resolve';
import type { ColourScheme } from '../tokens/types';

/** expo-status-bar's style: light content on a dark ground, dark on a light one. */
export type StatusBarStyle = 'light' | 'dark';

export function statusBarStyle(tone: ColourScheme): StatusBarStyle {
  return tone === 'dark' ? 'light' : 'dark';
}

/** TextInput's keyboardAppearance; 'default' follows the window (Light / Dark / System). */
export type KeyboardAppearance = 'default' | 'light' | 'dark';

/** The keyboard under the style: the window's own, which follows the app's scheme. */
export function keyboardAppearanceFor(_style: ResolvedStyle): KeyboardAppearance {
  return 'default';
}

/** A navigator's own ground (behind a screen while it lays out, and in a transition): the page. */
export type GroundStyle = Readonly<{ backgroundColor: string }>;

/** A stack's screen options with its content on the look's page (native-stack's contentStyle). */
export function stackOptions<T extends object>(
  base: T,
  page: string,
): T & Readonly<{ contentStyle: GroundStyle }> {
  return Object.freeze({ ...base, contentStyle: Object.freeze({ backgroundColor: page }) });
}

/** The tabs' screen options with each scene on the look's page (bottom-tabs' sceneStyle). */
export function tabOptions<T extends object>(
  base: T,
  page: string,
): T & Readonly<{ sceneStyle: GroundStyle }> {
  return Object.freeze({ ...base, sceneStyle: Object.freeze({ backgroundColor: page }) });
}
