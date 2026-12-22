// The widgets' colours (paint.ts, US-308): from the tokens, solid, and readable. Words at AA (4.5
// to 1) on the widget's card, the marks (a session, a dry day, the crown) at 3 to 1, in every look
// and scheme; and the track (the unlit dot) as the app holds it.

import { describe, expect, it } from 'vitest';

import { contrastRatio } from '../../core/web/lib/look-kit/contrast';
import { AA_TEXT } from '../../styles/contrast';
import { LOOK_IDS } from '../../styles/tokens/looks';
import { FILE_COLOURS } from '../../styles/tokens/fourteen';
import { UNLIT_DOT as UNLIT_DOT_AT_LEAST } from '../../release/__tests__/settings/contrast';
import { MARK_CONTRAST } from '../../ui/accent';
import { WIDGET_PAINT, widgetPaint, type WidgetPaintName } from '../paint';

const SCHEMES = ['light', 'dark'] as const;
const EVERY = LOOK_IDS.flatMap((look) => SCHEMES.map((scheme) => [look, scheme] as const));
const SOLID = /^#[0-9A-Fa-f]{6}$/;

describe('the widgets’ colours', () => {
  it.each(EVERY)('%s %s: every colour solid', (look, scheme) => {
    const paint = widgetPaint(look, scheme);
    expect(Object.keys(paint).sort()).toEqual(
      ['crown', 'dry', 'ground', 'muted', 'session', 'text', 'track'].sort(),
    );
    for (const colour of Object.values(paint)) expect(colour).toMatch(SOLID);
  });

  it.each(EVERY)('%s %s: words at AA on the card', (look, scheme) => {
    const paint = widgetPaint(look, scheme);
    for (const name of ['text', 'muted'] as const satisfies readonly WidgetPaintName[]) {
      expect(contrastRatio(paint[name], paint.ground), name).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it.each(EVERY)('%s %s: the marks at 3 to 1 on the card', (look, scheme) => {
    const paint = widgetPaint(look, scheme);
    for (const name of ['session', 'dry', 'crown'] as const satisfies readonly WidgetPaintName[]) {
      expect(contrastRatio(paint[name], paint.ground), name).toBeGreaterThanOrEqual(MARK_CONTRAST);
    }
  });

  it('is the look’s own card, never a colour of its own', () => {
    for (const [look, scheme] of EVERY) {
      expect(WIDGET_PAINT[look][scheme].ground.toLowerCase()).toBe(
        FILE_COLOURS[look][scheme].card.slice(0, 7).toLowerCase(),
      );
    }
  });
});

// The app's own rule for the unlit dot (src/styles/__tests__/role-contrast.test.ts): the coloured
// looks at 1.3 to 1 on a card; Classic is the design file's own colours and is not held to it.
// The bars' figures are always written beside them, so no bar is read by its track alone.
const COLOURED = EVERY.filter(([look]) => look !== 'classic');

describe('the bars’ track', () => {
  it.each(COLOURED)('%s %s: the unlit dot, seen apart from the card', (look, scheme) => {
    const paint = widgetPaint(look, scheme);
    expect(contrastRatio(paint.track, paint.ground)).toBeGreaterThanOrEqual(UNLIT_DOT_AT_LEAST);
  });
});
