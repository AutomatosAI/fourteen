// The style's type (scale.ts, fourteen-style-type.ts): every slot, role and size Fourteen's one
// layout can hand a screen. Nothing below 11 pt (D38), only bundled faces, Dynamic Type on, frozen
// and stable; titles are the scale's roles, each display slot the role nearest it, body and mono
// in the design's faces, and a button's label the design's headline. The template's other
// layouts' type went with them.

import { describe, expect, it } from 'vitest';

import { BUTTON_LABEL_WEIGHT, textRole } from '../../../ui/variants';
import { FONT_FACES } from '../../fonts';
import { FOURTEEN_STYLES, FOURTEEN_TYPE } from '../../fourteen-type';
import { STYLE_CONTROLS } from '../../tokens/controls';
import { MIN_TEXT_SIZE, TEXT_SCALING, type TypeStyle } from '../../type';
import { FOURTEEN_SLOT_ROLES, LOST_NUMBER } from '../fourteen-style-type';
import { DISPLAY_SLOTS, TITLE_ROLES, styleType, type StyleType } from '../scale';

const type = styleType({ layout: 'fourteen' });
const ASKED_SIZES = [8, 10, 10.5, 11, 12, 13, 15, 16, 19];
const WEIGHTS = [400, 500, 600, 700, 800] as const;

/** Every text style the style can hand a layout. */
function everyStyle(scale: StyleType): [string, TypeStyle][] {
  const sized = ASKED_SIZES.flatMap((size) =>
    WEIGHTS.flatMap((weight) => [
      [`body ${size} ${weight}`, scale.body(size, weight)] as [string, TypeStyle],
      [`mono ${size} ${weight}`, scale.mono(size, weight)] as [string, TypeStyle],
    ]),
  );
  return [
    ...DISPLAY_SLOTS.map((slot) => [`display ${slot}`, scale.display(slot)] as [string, TypeStyle]),
    ...TITLE_ROLES.map((role) => [`title ${role}`, scale.title(role)] as [string, TypeStyle]),
    ['label', scale.label],
    ['eyebrow', scale.eyebrow],
    ['button', scale.button],
    ...sized,
  ];
}

describe('every slot, role and size', () => {
  it('is never below 11 pt (D38), even when a layout asks for less', () => {
    for (const [what, style] of everyStyle(type)) {
      expect({ at: what, ok: style.fontSize >= MIN_TEXT_SIZE }).toEqual({ at: what, ok: true });
    }
  });

  it('only names bundled faces', () => {
    const names = new Set([...FONT_FACES.values()].map((face) => face.postscriptName));
    for (const [what, style] of everyStyle(type))
      expect(names.has(style.fontFamily), what).toBe(true);
  });

  it('leaves Dynamic Type on: plain text styles, the Text primitive scales them uncapped', () => {
    expect(TEXT_SCALING).toEqual({ allowFontScaling: true });
    const allowed = [
      'fontFamily',
      'fontSize',
      'lineHeight',
      'letterSpacing',
      'textTransform',
      'fontVariant',
    ];
    for (const [, style] of everyStyle(type)) {
      expect(Object.keys(style).every((key) => allowed.includes(key))).toBe(true);
    }
  });

  it('is built once, frozen', () => {
    expect(styleType({ layout: 'fourteen' })).toBe(type);
    expect(Object.isFrozen(type)).toBe(true);
  });

  it('hands out the same frozen text style for a slot or a role each time (stable for memo)', () => {
    for (const slot of DISPLAY_SLOTS) {
      expect(type.display(slot)).toBe(type.display(slot));
      expect(Object.isFrozen(type.display(slot))).toBe(true);
    }
    for (const role of TITLE_ROLES) expect(type.title(role)).toBe(type.title(role));
  });
});

describe('Fourteen', () => {
  it('titles are the scale’s own roles', () => {
    for (const role of TITLE_ROLES) expect(type.title(role)).toBe(FOURTEEN_TYPE[role]);
  });

  it('answers each display slot with a role of its scale', () => {
    for (const [slot, role] of Object.entries(FOURTEEN_SLOT_ROLES)) {
      expect(type.display(slot as keyof typeof FOURTEEN_SLOT_ROLES)).toBe(FOURTEEN_TYPE[role]);
    }
  });

  it("draws Lost's decorative 404 large in Inter Tight 800", () => {
    expect(type.display('lostNumber')).toMatchObject({
      fontFamily: 'InterTight-ExtraBold',
      fontSize: LOST_NUMBER.size,
      lineHeight: LOST_NUMBER.size * LOST_NUMBER.leading,
    });
  });

  it("labels buttons in the design's headline, Inter 600 17", () => {
    expect(type.button).toBe(FOURTEEN_STYLES.headline);
    expect(type.button).toMatchObject({ fontFamily: 'Inter-SemiBold', fontSize: 17 });
    expect(BUTTON_LABEL_WEIGHT).toBe(500);
    for (const metrics of Object.values(STYLE_CONTROLS.fourteen.button)) {
      expect(FOURTEEN_TYPE[textRole('body', metrics.level)].fontSize).toBeGreaterThanOrEqual(13);
    }
  });

  it('sets body in Inter and mono in JetBrains Mono, at the nearest bundled weight', () => {
    expect(type.body(17).fontFamily).toBe('Inter-Regular');
    expect(type.body(15, 500).fontFamily).toBe('Inter-Medium');
    expect(type.body(15, 800).fontFamily).toBe('Inter-SemiBold');
    expect(type.mono(13).fontFamily).toBe('JetBrainsMono-SemiBold');
    expect(type.mono(13, 400).fontFamily).toBe('JetBrainsMono-SemiBold');
  });

  it("puts labels and eyebrows in the design's mono label: 13 pt capitals", () => {
    expect(type.label).toBe(FOURTEEN_TYPE.label);
    expect(type.eyebrow).toBe(FOURTEEN_TYPE.eyebrow);
    expect(type.label).toMatchObject({ fontSize: 13, textTransform: 'uppercase' });
  });
});
