// Resolved styles for the dress tests: Fourteen light and dark, the one style the app paints. The
// template's fixtures for its other styles, their presets and knobs went with those styles.

import { resolveStyle, type ResolvedStyle } from '../../provider/resolve';

export const FOURTEEN_LIGHT: ResolvedStyle = resolveStyle({
  scheme: 'light',
  systemScheme: 'light',
  reduceMotion: false,
});

export const FOURTEEN_DARK: ResolvedStyle = resolveStyle({
  scheme: 'dark',
  systemScheme: 'light',
  reduceMotion: false,
});

export const ALL_STYLES: readonly ResolvedStyle[] = [FOURTEEN_LIGHT, FOURTEEN_DARK];
