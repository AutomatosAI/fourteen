// A surface's depth (depth.ts): in every look's dark scheme a card is raised (a drop shadow under
// it and a 1 pt highlight inside its top edge, in the look's own ink) and sinks when pressed; in
// every light scheme it keeps the design file's hairline exactly, as it did before. Docked surfaces
// lift upwards in the dark and wear nothing in the light. Every layer is a #RRGGBBAA colour,
// frozen.

import { describe, expect, it } from 'vitest';

import { LOOK_IDS, tokensFor } from '..';
import { DEPTH_ALPHA, depthOf, withAlpha } from '../depth';
import { FOURTEEN_SHADOWS, LOOK_COLOURS } from '../fourteen';
import type { DepthLayer } from '../types';

const HEX8 = /^#[0-9A-F]{8}$/;
const DARK = LOOK_IDS.map((look) => tokensFor(look, 'dark'));
const LIGHT = LOOK_IDS.map((look) => tokensFor(look, 'light'));

const outset = (layers: readonly DepthLayer[]) => layers.filter((each) => !each.inset);
const inset = (layers: readonly DepthLayer[]) => layers.filter((each) => each.inset);
/** How far a layer's shade reaches below the surface. */
const reach = (layers: readonly DepthLayer[]) =>
  Math.max(
    0,
    ...outset(layers).map((each) => each.offsetY + each.blurRadius + each.spreadDistance),
  );

describe('a dark look raises its cards', () => {
  it.each(DARK.map((tokens) => [tokens.look, tokens] as const))(
    '%s: a drop under the card and one highlight inside its top edge, in its own ink',
    (_look, tokens) => {
      const { raised } = tokens.depth;
      expect(outset(raised).length).toBeGreaterThan(0);
      expect(outset(raised).every((each) => each.offsetY > 0)).toBe(true);
      const [highlight, ...more] = inset(raised);
      expect(more).toEqual([]);
      expect(highlight).toMatchObject({ offsetX: 0, offsetY: 1, blurRadius: 0, spreadDistance: 0 });
      expect(highlight?.color).toBe(withAlpha(tokens.colours.foreground, DEPTH_ALPHA.highlight));
    },
  );

  it.each(DARK.map((tokens) => [tokens.look, tokens] as const))(
    '%s: a pressed card sinks: its shade reaches less far and its highlight dims',
    (_look, tokens) => {
      const { raised, raisedPressed } = tokens.depth;
      expect(reach(raisedPressed)).toBeLessThan(reach(raised));
      expect(inset(raisedPressed)).toHaveLength(1);
      expect(DEPTH_ALPHA.highlightPressed).toBeLessThan(DEPTH_ALPHA.highlight);
    },
  );

  it.each(DARK.map((tokens) => [tokens.look, tokens] as const))(
    '%s: a docked surface casts its shade upwards, with the same highlight',
    (_look, tokens) => {
      const { docked, raised } = tokens.depth;
      expect(outset(docked).every((each) => each.offsetY < 0)).toBe(true);
      expect(inset(docked)).toEqual(inset(raised));
    },
  );

  it('is subtle: no layer is more than half opaque, and no highlight more than an eighth', () => {
    // the alpha byte: 0x80 is half opaque, 0x20 an eighth
    const alpha = (colour: string) => parseInt(colour.slice(7, 9), 16);
    for (const tokens of DARK) {
      for (const layers of Object.values(tokens.depth)) {
        for (const layer of outset(layers)) expect(alpha(layer.color)).toBeLessThanOrEqual(0x80);
        for (const layer of inset(layers)) expect(alpha(layer.color)).toBeLessThanOrEqual(0x20);
      }
    }
  });
});

describe('a light look keeps what it had', () => {
  const hairline = FOURTEEN_SHADOWS.light.hairline.map((each) => ({
    ...each,
    spreadDistance: 0,
    inset: false,
  }));

  it.each(LIGHT.map((tokens) => [tokens.look, tokens] as const))(
    '%s: a card at rest and pressed wears the file hairline exactly; a docked surface nothing',
    (_look, tokens) => {
      expect(tokens.depth.raised).toEqual(hairline);
      expect(tokens.depth.raisedPressed).toEqual(hairline);
      expect(tokens.depth.docked).toEqual([]);
      expect(inset(tokens.depth.knob)).toEqual([]);
    },
  );
});

describe('every layer', () => {
  it('is a #RRGGBBAA colour, frozen, in every look and scheme', () => {
    for (const tokens of [...DARK, ...LIGHT]) {
      expect(Object.isFrozen(tokens.depth)).toBe(true);
      for (const layers of Object.values(tokens.depth)) {
        expect(Object.isFrozen(layers)).toBe(true);
        for (const layer of layers) {
          expect(layer.color).toMatch(HEX8);
          expect(Object.isFrozen(layer)).toBe(true);
        }
      }
    }
  });

  it('is built once: the same object for the same look and scheme', () => {
    for (const look of LOOK_IDS) {
      expect(tokensFor(look, 'dark').depth).toBe(tokensFor(look, 'dark').depth);
    }
  });

  it("is drawn from the look's colours and leaves them as they were", () => {
    const colours = LOOK_COLOURS['night-match'].dark;
    const before = { ...colours };
    depthOf(colours, 'dark', FOURTEEN_SHADOWS.dark.hairline);
    expect(colours).toEqual(before);
  });
});

describe('withAlpha', () => {
  it('writes a colour at an alpha as #RRGGBBAA, held to 0 to 1', () => {
    expect(withAlpha('#f3f6ff', 0.1)).toBe('#F3F6FF1A');
    expect(withAlpha('#000000', 0.5)).toBe('#00000080');
    expect(withAlpha('#FFFFFF80', 1)).toBe('#FFFFFFFF');
    expect(withAlpha('#000000', 2)).toBe('#000000FF');
    expect(withAlpha('#000000', -1)).toBe('#00000000');
  });
});
