// The style's control sizes (styles/controls.ts ControlSizes, rule 3.5): Studio's list stays pinned
// to its handoff (controls.ts STUDIO_CONTROLS), and Fourteen, an app for consumers, builds its own
// beside it with buildControlSizes. Larger buttons, icon buttons and fields: the design's touch
// target is 44 and its buttons carry the 17 pt headline (fourteen-tokens.json `type`, `rules`).
// The style resolves with this list (provider/resolve.ts).

import { CONTROL_SPECS, buildControlSizes, type ControlSizes } from '../controls';
import type { StyleId } from './types';

/** Apple's 44 pt: the least a button or chip is tall (the design's touch-target-min). */
export const DRESS_MIN_HEIGHT = 44;

const FOURTEEN_CONTROLS: ControlSizes = buildControlSizes({
  ...CONTROL_SPECS,
  button: {
    sm: { height: 44, paddingX: 'space5', gap: 'space2', level: 3, iconSize: 18 },
    md: { height: 52, paddingX: 'space6', gap: 'space2', level: 1, iconSize: 20 },
  },
  buttonMinHeight: DRESS_MIN_HEIGHT,
  panelButtonMinHeight: DRESS_MIN_HEIGHT,
  commandCentre: { height: DRESS_MIN_HEIGHT, iconSize: 20, level: 3 },
  iconButton: {
    sm: { box: 36, icon: 18 },
    md: { box: 44, icon: 22 },
    lg: { box: 52, icon: 24 },
  },
  field: { height: 52, multilineMinHeight: 104 },
  pillMinHeight: DRESS_MIN_HEIGHT,
  segment: { minHeight: DRESS_MIN_HEIGHT, trackInset: 3, paddingY: 8, gap: 2 },
});

export const STYLE_CONTROLS = Object.freeze({
  fourteen: FOURTEEN_CONTROLS,
}) satisfies Readonly<Record<StyleId, ControlSizes>>;
