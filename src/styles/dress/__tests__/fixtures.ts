// Resolved styles for the dress tests: Fourteen light and dark in Classic (the design file's
// colours, which the tests pin), and every look in both schemes (ALL_STYLES), so a check over the
// dress covers each palette a person can pick. The template's fixtures for its other styles, their
// presets and knobs went with those styles.

import { LOOK_IDS } from '../../tokens';
import { resolveStyle, type ResolvedStyle } from '../../provider/resolve';

export const FOURTEEN_LIGHT: ResolvedStyle = resolveStyle({
  look: 'classic',
  scheme: 'light',
  systemScheme: 'light',
  reduceMotion: false,
});

export const FOURTEEN_DARK: ResolvedStyle = resolveStyle({
  look: 'classic',
  scheme: 'dark',
  systemScheme: 'light',
  reduceMotion: false,
});

export const ALL_STYLES: readonly ResolvedStyle[] = Object.freeze(
  LOOK_IDS.flatMap((look) =>
    (['light', 'dark'] as const).map((scheme) =>
      resolveStyle({ look, scheme, systemScheme: 'light', reduceMotion: false }),
    ),
  ),
);
